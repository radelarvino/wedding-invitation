import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import nodemailer from "nodemailer";
import QRCode from "qrcode";
import { z } from "zod";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "../..");

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const TOTP_STEP_SECONDS = 30;
const TOTP_DIGITS = 6;
const EMAIL_OTP_TTL_MS = 5 * 60 * 1000;
const EMAIL_RESEND_COOLDOWN_MS = 60 * 1000;
const BACKUP_CODE_COUNT = 8;
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 10 * 60 * 1000;
const CHALLENGE_TTL_MS = 5 * 60 * 1000;
const SESSION_TTL_MS = 6 * 60 * 60 * 1000;

function deriveKey(envValue, label) {
  if (envValue && envValue.trim().length > 0) {
    return crypto.createHash("sha256").update(envValue.trim()).digest();
  }
  const fallback = crypto.randomBytes(32);
  console.warn(`[MFA] ${label} not set — using ephemeral in-memory key for this process.`);
  return fallback;
}

const ENCRYPTION_KEY = deriveKey(process.env.MFA_ENCRYPTION_KEY, "MFA_ENCRYPTION_KEY");
const SESSION_SECRET = deriveKey(process.env.MFA_SESSION_SECRET || process.env.MFA_ENCRYPTION_KEY, "MFA_SESSION_SECRET");

// In-memory store (ephemeral container/serverless runtime; connect Firestore/PostgreSQL for cross-restart persistence)
const mfaStore = new Map();
const rateLimitStore = new Map();

const ALLOWED_SCRIPT_HOST = "script.google.com";
const SCRIPT_URL_PATTERN = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/;

function readConfiguredScriptUrl() {
  const fromEnv = (process.env.SCRIPT_URL || "").trim();
  if (SCRIPT_URL_PATTERN.test(fromEnv)) return fromEnv;
  try {
    const configPath = path.join(ROOT_DIR, "config.js");
    const content = fs.readFileSync(configPath, "utf8");
    const match = content.match(/SCRIPT_URL\s*:\s*["'](https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec)["']/);
    if (match && SCRIPT_URL_PATTERN.test(match[1])) return match[1];
  } catch (_) {}
  return "";
}

function readGmailConfig() {
  const user = String(process.env.GMAIL_USER || "").trim();
  // Strip whitespace so pasted 16-char Google App Passwords ("abcd efgh ijkl mnop") work cleanly
  const pass = String(process.env.GMAIL_APP_PASSWORD || "").replace(/\s+/g, "");
  return { user, pass, configured: Boolean(user && pass) };
}

function escapeHtml(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, ch => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[ch]));
}

export function normalizeEmail(raw) {
  return String(raw || "").trim().toLowerCase().slice(0, 120);
}

export function maskEmailAddress(email) {
  const clean = normalizeEmail(email);
  const atIdx = clean.indexOf("@");
  if (atIdx <= 0) return "";
  const local = clean.slice(0, atIdx);
  const domain = clean.slice(atIdx);
  if (local.length <= 2) return `${local[0]}***${domain}`;
  return `${local.slice(0, 2)}***${local.slice(-1)}${domain}`;
}

function normalizeUserKey(username) {
  return String(username || "").trim().toLowerCase().slice(0, 48);
}

/* ---------- AES-256-GCM Secret Encryption ---------- */
export function encryptSecret(plaintext) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", ENCRYPTION_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(String(plaintext), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptSecret(payload) {
  const parts = String(payload || "").split(".");
  if (parts.length !== 3) throw new Error("Invalid encrypted MFA secret payload.");
  const [ivB64, tagB64, dataB64] = parts;
  const iv = Buffer.from(ivB64, "base64url");
  const tag = Buffer.from(tagB64, "base64url");
  const data = Buffer.from(dataB64, "base64url");
  const decipher = crypto.createDecipheriv("aes-256-gcm", ENCRYPTION_KEY, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

/* ---------- Base32 + RFC 6238 TOTP (optional fallback) ---------- */
function base32Encode(buf) {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return out;
}

function base32Decode(str) {
  const clean = String(str || "").toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const out = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function generateBase32Secret(byteLen = 20) {
  return base32Encode(crypto.randomBytes(byteLen));
}

export function generateTotpCode(secretBase32, counter) {
  const key = base32Decode(secretBase32);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(counter), 0);
  const digest = crypto.createHmac("sha1", key).update(counterBuf).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binCode =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);
  return String(binCode % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, "0");
}

function timingSafeEqualStr(a, b) {
  const bufA = Buffer.from(String(a), "utf8");
  const bufB = Buffer.from(String(b), "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifyTotpToken(secretBase32, rawToken, { window = 1, lastCounter = -1, nowMs = Date.now() } = {}) {
  const token = String(rawToken || "").replace(/\s+/g, "");
  if (!/^\d{6}$/.test(token)) return { valid: false, counter: -1 };
  const currentCounter = Math.floor(nowMs / 1000 / TOTP_STEP_SECONDS);
  for (let delta = -window; delta <= window; delta++) {
    const c = currentCounter + delta;
    if (c < 0 || c <= lastCounter) continue;
    const expected = generateTotpCode(secretBase32, c);
    if (timingSafeEqualStr(expected, token)) {
      return { valid: true, counter: c };
    }
  }
  return { valid: false, counter: -1 };
}

/* ---------- Scrypt-hashed One-Time Backup Codes ---------- */
function normalizeBackupCode(code) {
  return String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function hashBackupCode(normalized) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(normalized, salt, 32).toString("hex");
  return `${salt}:${hash}`;
}

function verifyBackupCodeHash(normalized, stored) {
  const [salt, expectedHex] = String(stored || "").split(":");
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(normalized, salt, 32);
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function generateBackupCodes(count = BACKUP_CODE_COUNT) {
  const plainCodes = [];
  const hashedCodes = [];
  for (let i = 0; i < count; i++) {
    const raw = crypto.randomBytes(4).toString("hex").toUpperCase();
    plainCodes.push(`${raw.slice(0, 4)}-${raw.slice(4, 8)}`);
    hashedCodes.push(hashBackupCode(raw));
  }
  return { plainCodes, hashedCodes };
}

/* ---------- Gmail SMTP OTP (CSPRNG + Salted Scrypt Hash) ---------- */
export function generateOtpCode() {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashOtp(code) {
  const normalized = String(code || "").replace(/\D/g, "");
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(normalized, salt, 32).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyOtpHash(code, stored) {
  const normalized = String(code || "").replace(/\D/g, "");
  if (!/^\d{6}$/.test(normalized)) return false;
  const [salt, expectedHex] = String(stored || "").split(":");
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(normalized, salt, 32);
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

async function sendOtpViaGmail(toEmail, otpCode, username) {
  const gmail = readGmailConfig();
  if (!gmail.configured) {
    return {
      ok: false,
      status: 503,
      error: "Server belum memiliki GMAIL_USER & GMAIL_APP_PASSWORD. Tambahkan kedua variabel tersebut di Environment Variables server/Vercel agar kode OTP bisa dikirim ke Gmail."
    };
  }

  const safeUser = escapeHtml(username);
  const safeOtp = escapeHtml(otpCode);

  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: gmail.user,
      pass: gmail.pass
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 10000
  });

  try {
    await transporter.sendMail({
      from: `"Dashboard Denayu & Ramiz" <${gmail.user}>`,
      to: toEmail,
      subject: `${otpCode} — Kode OTP Dashboard Undangan Denayu & Ramiz`,
      text:
        `Kode OTP Dashboard Undangan Denayu & Ramiz\n\n` +
        `Akun: ${username}\n` +
        `Kode OTP: ${otpCode}\n\n` +
        `Berlaku selama 5 menit dan hanya dapat digunakan sekali. Jangan bagikan kode ini kepada siapa pun.`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:460px;margin:0 auto;padding:24px;border:1px solid #eadfcd;border-radius:14px;background:#fffdf8;color:#17234a">
          <p style="margin:0 0 6px;font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:#c85a82">Verifikasi 2 Langkah</p>
          <h2 style="margin:0 0 12px;font-size:22px;font-weight:600;color:#17234a">Kode OTP Dashboard</h2>
          <p style="margin:0 0 16px;font-size:14px;line-height:1.55;color:#3d4869">
            Gunakan kode verifikasi berikut untuk masuk ke akun <b>${safeUser}</b> pada Dashboard Undangan Denayu &amp; Ramiz:
          </p>
          <div style="margin:18px 0;padding:16px;border-radius:12px;background:#101d3f;color:#f6ecd7;font-size:30px;font-weight:700;letter-spacing:0.28em;text-align:center">
            ${safeOtp}
          </div>
          <p style="margin:14px 0 0;font-size:12px;line-height:1.5;color:#687394">
            Kode ini berlaku selama <b>5 menit</b> dan hanya untuk sekali pakai. Jangan bagikan kode ini kepada siapa pun.
          </p>
        </div>`
    });
    return { ok: true };
  } catch (err) {
    const code = err && err.code ? ` (${err.code})` : "";
    return {
      ok: false,
      status: 502,
      error: `Gagal mengirim email OTP melalui Gmail${code}. Periksa kembali GMAIL_USER dan App Password 16 digit.`
    };
  }
}

async function issueAndSendEmailOtp(record, targetEmail, { usePendingEmail = false } = {}) {
  const now = Date.now();
  const lastSent = Number(record.lastOtpSentAt || 0);
  const elapsed = now - lastSent;
  if (lastSent > 0 && elapsed < EMAIL_RESEND_COOLDOWN_MS) {
    const retryAfterSec = Math.ceil((EMAIL_RESEND_COOLDOWN_MS - elapsed) / 1000);
    return {
      ok: false,
      status: 429,
      retryAfterSec,
      error: `Tunggu ${retryAfterSec} detik sebelum meminta kode OTP baru.`
    };
  }

  const otpCode = generateOtpCode();
  const sendRes = await sendOtpViaGmail(targetEmail, otpCode, record.username);
  if (!sendRes.ok) {
    return { ...sendRes, retryAfterSec: 0 };
  }

  record.pendingOtpHash = hashOtp(otpCode);
  record.pendingOtpExpiresAt = now + EMAIL_OTP_TTL_MS;
  record.lastOtpSentAt = now;
  if (usePendingEmail) {
    record.pendingEmailEncrypted = encryptSecret(targetEmail);
  }
  record.updatedAt = new Date().toISOString();
  return {
    ok: true,
    expiresAt: record.pendingOtpExpiresAt,
    retryAfterSec: Math.ceil(EMAIL_RESEND_COOLDOWN_MS / 1000),
    maskedEmail: maskEmailAddress(targetEmail)
  };
}

function getRecordMethod(record) {
  if (!record || !record.mfaEnabled) return null;
  if (record.mfaMethod === "email" && record.emailEncrypted) return "email";
  if (record.secretEncrypted) return "totp";
  return null;
}

/* ---------- Rate Limiting ---------- */
function checkRateLimit(rateKey) {
  const now = Date.now();
  const entry = rateLimitStore.get(rateKey);
  if (!entry) return { allowed: true, retryAfterSec: 0 };
  if (entry.lockedUntil && entry.lockedUntil > now) {
    return { allowed: false, retryAfterSec: Math.ceil((entry.lockedUntil - now) / 1000) };
  }
  if (entry.lockedUntil && entry.lockedUntil <= now) {
    rateLimitStore.delete(rateKey);
  }
  return { allowed: true, retryAfterSec: 0 };
}

function recordAuthFailure(rateKey) {
  const now = Date.now();
  const entry = rateLimitStore.get(rateKey) || { failures: 0, lockedUntil: 0 };
  entry.failures += 1;
  if (entry.failures >= MAX_FAILED_ATTEMPTS) {
    entry.lockedUntil = now + LOCKOUT_MS;
    entry.failures = 0;
  }
  rateLimitStore.set(rateKey, entry);
}

function clearAuthFailures(rateKey) {
  rateLimitStore.delete(rateKey);
}

/* ---------- Signed Server-Side Bearer Tokens ---------- */
function signToken(payloadObj) {
  const body = Buffer.from(JSON.stringify(payloadObj), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", SESSION_SECRET).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifySignedToken(token, allowedKinds = ["session"]) {
  const parts = String(token || "").split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto.createHmac("sha256", SESSION_SECRET).update(body).digest("base64url");
  if (!timingSafeEqualStr(sig, expectedSig)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (!payload || !allowedKinds.includes(payload.kind)) return null;
    if (typeof payload.exp !== "number" || payload.exp < Date.now()) return null;
    if (!payload.username || !payload.role) return null;
    return payload;
  } catch (_) {
    return null;
  }
}

function extractBearerToken(req) {
  const auth = String(req.headers.authorization || "");
  if (auth.startsWith("Bearer ")) return auth.slice(7).trim();
  return "";
}

/* ---------- Server-side Apps Script Session Verification (SSRF-safe) ---------- */
async function verifyAppsScriptSession(scriptToken) {
  const baseUrl = readConfiguredScriptUrl();
  if (!baseUrl) {
    return { ok: false, error: "SCRIPT_URL belum dikonfigurasi pada server." };
  }
  const parsed = new URL(baseUrl);
  if (parsed.protocol !== "https:" || parsed.hostname !== ALLOWED_SCRIPT_HOST) {
    return { ok: false, error: "Host API tidak valid." };
  }

  const checkEndpoint = async type => {
    const u = new URL(baseUrl);
    u.search = new URLSearchParams({ action: "admin", token: scriptToken, type }).toString();
    const res = await fetch(u.toString(), { method: "GET", redirect: "follow" });
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch (_) {
      return null;
    }
  };

  const statsJson = await checkEndpoint("stats");
  if (!statsJson || statsJson.ok === false) {
    return { ok: false, error: "Sesi Apps Script tidak valid atau sudah berakhir." };
  }

  const accountsJson = await checkEndpoint("accounts");
  const isAdminVerified = Boolean(accountsJson && accountsJson.ok !== false && Array.isArray(accountsJson.data));
  return {
    ok: true,
    role: isAdminVerified ? "administrator" : "moderator"
  };
}

/* ---------- RBAC + MFA Express Middleware ---------- */
export function requireMfaRole(allowedRoles = ["administrator", "moderator"]) {
  return (req, res, next) => {
    const token = extractBearerToken(req);
    const payload = verifySignedToken(token, ["session"]);
    if (!payload) {
      return res.status(401).json({ ok: false, error: "Sesi terverifikasi tidak ditemukan. Silakan masuk kembali." });
    }
    if (!allowedRoles.includes(payload.role)) {
      return res.status(403).json({ ok: false, error: "Forbidden: role tidak memiliki izin untuk aksi ini." });
    }
    const record = mfaStore.get(normalizeUserKey(payload.username));
    const mfaRequired = Boolean(getRecordMethod(record));
    if (mfaRequired && payload.mfaVerified !== true) {
      return res.status(401).json({ ok: false, error: "Verifikasi MFA diperlukan untuk mengakses resource ini." });
    }
    req.mfaUser = {
      username: payload.username,
      role: payload.role,
      mfaVerified: payload.mfaVerified === true
    };
    return next();
  };
}

function getAuthContext(req) {
  const token = extractBearerToken(req);
  return verifySignedToken(token, ["challenge", "session"]);
}

/* ---------- Zod Request Schemas ---------- */
const challengeSchema = z.object({
  username: z.string().trim().min(1).max(48),
  scriptToken: z.string().max(256).optional().default(""),
  demoMode: z.boolean().optional().default(false)
});

const tokenVerifySchema = z.object({
  code: z.string().trim().min(6).max(16)
});

const emailSetupSchema = z.object({
  email: z.string().trim().email().max(120)
});

const disableSchema = z.object({
  targetUsername: z.string().trim().min(1).max(48).optional(),
  code: z.string().trim().min(6).max(16).optional()
});

/* ---------- Register Express Routes ---------- */
export function registerMfaRoutes(app) {
  app.post("/api/mfa/challenge", async (req, res) => {
    const parsed = challengeSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ ok: false, error: "Data permintaan challenge tidak valid." });
    }
    const { username, scriptToken, demoMode } = parsed.data;
    const userKey = normalizeUserKey(username);
    const rateKey = `challenge:${userKey}:${req.ip}`;
    const rl = checkRateLimit(rateKey);
    if (!rl.allowed) {
      return res.status(429).json({ ok: false, error: `Terlalu banyak percobaan. Coba lagi dalam ${rl.retryAfterSec} detik.` });
    }

    let verifiedRole = "moderator";
    const configuredUrl = readConfiguredScriptUrl();

    if (scriptToken) {
      try {
        const check = await verifyAppsScriptSession(scriptToken);
        if (!check.ok) {
          recordAuthFailure(rateKey);
          return res.status(401).json({ ok: false, error: check.error || "Sesi login tidak valid." });
        }
        verifiedRole = check.role;
      } catch (_) {
        return res.status(502).json({ ok: false, error: "Gagal memverifikasi sesi ke server Apps Script." });
      }
    } else if (demoMode && !configuredUrl) {
      verifiedRole = userKey === "admin" || userKey === "demo-admin" ? "administrator" : "moderator";
    } else {
      recordAuthFailure(rateKey);
      return res.status(401).json({ ok: false, error: "Token sesi login diperlukan untuk verifikasi keamanan." });
    }

    clearAuthFailures(rateKey);
    const record = mfaStore.get(userKey);
    const activeMethod = getRecordMethod(record);
    const mfaEnabled = Boolean(activeMethod);
    const emailConfigured = readGmailConfig().configured;
    const now = Date.now();

    if (mfaEnabled) {
      let otpSent = false;
      let otpError = "";
      let retryAfterSec = 0;
      let maskedEmail = "";

      if (activeMethod === "email") {
        try {
          const email = decryptSecret(record.emailEncrypted);
          maskedEmail = maskEmailAddress(email);
          const sent = await issueAndSendEmailOtp(record, email, { usePendingEmail: false });
          if (sent.ok) {
            otpSent = true;
            retryAfterSec = sent.retryAfterSec;
            mfaStore.set(userKey, record);
          } else {
            otpError = sent.error || "";
            retryAfterSec = sent.retryAfterSec || 0;
          }
        } catch (_) {
          otpError = "Gagal membaca alamat email terenkripsi.";
        }
      }

      const challengeToken = signToken({
        kind: "challenge",
        username: userKey,
        role: verifiedRole,
        mfaVerified: false,
        exp: now + CHALLENGE_TTL_MS
      });
      return res.json({
        ok: true,
        data: {
          username: userKey,
          role: verifiedRole,
          mfaEnabled: true,
          mfaMethod: activeMethod,
          requiresMfa: true,
          maskedEmail,
          otpSent,
          otpError,
          retryAfterSec,
          emailConfigured,
          challengeToken
        }
      });
    }

    const sessionToken = signToken({
      kind: "session",
      username: userKey,
      role: verifiedRole,
      mfaVerified: false,
      exp: now + SESSION_TTL_MS
    });
    return res.json({
      ok: true,
      data: {
        username: userKey,
        role: verifiedRole,
        mfaEnabled: false,
        mfaMethod: null,
        requiresMfa: false,
        emailConfigured,
        sessionToken,
        backupCodesRemaining: 0
      }
    });
  });

  app.get("/api/mfa/status", (req, res) => {
    const auth = getAuthContext(req);
    if (!auth) {
      return res.status(401).json({ ok: false, error: "Sesi keamanan tidak valid." });
    }
    const record = mfaStore.get(normalizeUserKey(auth.username));
    const activeMethod = getRecordMethod(record);
    let maskedEmail = "";
    if (record && record.emailEncrypted) {
      try { maskedEmail = maskEmailAddress(decryptSecret(record.emailEncrypted)); } catch (_) {}
    }
    return res.json({
      ok: true,
      data: {
        username: auth.username,
        role: auth.role,
        mfaEnabled: Boolean(activeMethod),
        mfaMethod: activeMethod,
        maskedEmail,
        emailConfigured: readGmailConfig().configured,
        mfaVerified: auth.mfaVerified === true,
        pendingSetup: Boolean(record && (record.pendingSecretEncrypted || record.pendingEmailEncrypted)),
        backupCodesRemaining: record && Array.isArray(record.backupCodeHashes) ? record.backupCodeHashes.length : 0,
        persistence: "in-memory"
      }
    });
  });

  /* ---------- Gmail OTP Setup, Confirm & Resend ---------- */
  app.post("/api/mfa/email/setup", async (req, res) => {
    const auth = getAuthContext(req);
    if (!auth) {
      return res.status(401).json({ ok: false, error: "Masuk terlebih dahulu untuk mengatur OTP Gmail." });
    }
    const parsed = emailSetupSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ ok: false, error: "Masukkan alamat email yang valid (contoh: nama@gmail.com)." });
    }
    const targetEmail = normalizeEmail(parsed.data.email);
    const userKey = normalizeUserKey(auth.username);
    const existing = mfaStore.get(userKey);
    if (existing && getRecordMethod(existing) && auth.mfaVerified !== true) {
      return res.status(403).json({ ok: false, error: "Verifikasi kode MFA saat ini sebelum mengubah metode." });
    }

    const record = {
      ...(existing || {}),
      username: auth.username,
      role: auth.role,
      mfaEnabled: Boolean(existing && existing.mfaEnabled),
      backupCodeHashes: existing ? existing.backupCodeHashes : [],
      lastCounter: existing ? existing.lastCounter : -1,
      updatedAt: new Date().toISOString()
    };

    const sent = await issueAndSendEmailOtp(record, targetEmail, { usePendingEmail: true });
    if (!sent.ok) {
      return res.status(sent.status || 502).json({
        ok: false,
        error: sent.error,
        retryAfterSec: sent.retryAfterSec || 0
      });
    }

    mfaStore.set(userKey, record);
    return res.json({
      ok: true,
      data: {
        maskedEmail: sent.maskedEmail,
        expiresAt: sent.expiresAt,
        retryAfterSec: sent.retryAfterSec
      }
    });
  });

  app.post("/api/mfa/email/confirm", (req, res) => {
    const auth = getAuthContext(req);
    if (!auth) {
      return res.status(401).json({ ok: false, error: "Sesi keamanan tidak valid." });
    }
    const parsed = tokenVerifySchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ ok: false, error: "Masukkan kode OTP 6 digit dari Gmail." });
    }
    const userKey = normalizeUserKey(auth.username);
    const rateKey = `otp:${userKey}:${req.ip}`;
    const rl = checkRateLimit(rateKey);
    if (!rl.allowed) {
      return res.status(429).json({ ok: false, error: `Terlalu banyak percobaan OTP. Coba lagi dalam ${rl.retryAfterSec} detik.` });
    }

    const record = mfaStore.get(userKey);
    if (!record || !record.pendingEmailEncrypted || !record.pendingOtpHash) {
      return res.status(400).json({ ok: false, error: "Belum ada permintaan OTP Gmail. Kirim kode OTP terlebih dahulu." });
    }
    if (!record.pendingOtpExpiresAt || Date.now() > record.pendingOtpExpiresAt) {
      return res.status(400).json({ ok: false, error: "Kode OTP sudah kedaluwarsa. Silakan kirim ulang kode baru." });
    }
    if (!verifyOtpHash(parsed.data.code, record.pendingOtpHash)) {
      recordAuthFailure(rateKey);
      return res.status(400).json({ ok: false, error: "Kode OTP Gmail tidak cocok." });
    }

    clearAuthFailures(rateKey);
    const { plainCodes, hashedCodes } = generateBackupCodes(BACKUP_CODE_COUNT);
    let maskedEmail = "";
    try { maskedEmail = maskEmailAddress(decryptSecret(record.pendingEmailEncrypted)); } catch (_) {}

    mfaStore.set(userKey, {
      ...record,
      mfaEnabled: true,
      mfaMethod: "email",
      emailEncrypted: record.pendingEmailEncrypted,
      pendingEmailEncrypted: null,
      pendingOtpHash: null,
      pendingOtpExpiresAt: 0,
      secretEncrypted: null,
      pendingSecretEncrypted: null,
      backupCodeHashes: hashedCodes,
      updatedAt: new Date().toISOString()
    });

    const sessionToken = signToken({
      kind: "session",
      username: auth.username,
      role: auth.role,
      mfaVerified: true,
      exp: Date.now() + SESSION_TTL_MS
    });

    return res.json({
      ok: true,
      data: {
        mfaEnabled: true,
        mfaMethod: "email",
        mfaVerified: true,
        maskedEmail,
        sessionToken,
        backupCodes: plainCodes,
        backupCodesRemaining: hashedCodes.length
      }
    });
  });

  app.post("/api/mfa/email/send", async (req, res) => {
    const auth = getAuthContext(req);
    if (!auth) {
      return res.status(401).json({ ok: false, error: "Sesi verifikasi tidak valid. Silakan login ulang." });
    }
    const userKey = normalizeUserKey(auth.username);
    const record = mfaStore.get(userKey);
    const targetEncrypted = (record && record.emailEncrypted) || (record && record.pendingEmailEncrypted);
    if (!record || !targetEncrypted) {
      return res.status(400).json({ ok: false, error: "Alamat Gmail OTP belum terdaftar untuk akun ini." });
    }

    let targetEmail;
    try {
      targetEmail = decryptSecret(targetEncrypted);
    } catch (_) {
      return res.status(500).json({ ok: false, error: "Gagal membaca alamat email terenkripsi." });
    }

    const usePendingEmail = !record.emailEncrypted && Boolean(record.pendingEmailEncrypted);
    const sent = await issueAndSendEmailOtp(record, targetEmail, { usePendingEmail });
    if (!sent.ok) {
      return res.status(sent.status || 502).json({
        ok: false,
        error: sent.error,
        retryAfterSec: sent.retryAfterSec || 0
      });
    }

    mfaStore.set(userKey, record);
    return res.json({
      ok: true,
      data: {
        otpSent: true,
        maskedEmail: sent.maskedEmail,
        expiresAt: sent.expiresAt,
        retryAfterSec: sent.retryAfterSec
      }
    });
  });

  /* ---------- Optional Authenticator (TOTP QR) ---------- */
  app.post("/api/mfa/setup", async (req, res) => {
    const auth = getAuthContext(req);
    if (!auth) {
      return res.status(401).json({ ok: false, error: "Masuk terlebih dahulu untuk mengatur MFA." });
    }
    const userKey = normalizeUserKey(auth.username);
    const existing = mfaStore.get(userKey);
    if (existing && getRecordMethod(existing) && auth.mfaVerified !== true) {
      return res.status(403).json({ ok: false, error: "Verifikasi kode MFA saat ini sebelum mengatur ulang." });
    }

    const base32Secret = generateBase32Secret(20);
    const issuer = "WeddingInvite";
    const label = `${issuer}:${auth.role === "administrator" ? "Admin" : "Moderator"}-${auth.username}`;
    const otpauthUrl = `otpauth://totp/${encodeURIComponent(label)}?secret=${base32Secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
    const qrDataUrl = await QRCode.toDataURL(otpauthUrl, { width: 220, margin: 1 });

    mfaStore.set(userKey, {
      ...(existing || {}),
      username: auth.username,
      role: auth.role,
      mfaEnabled: Boolean(existing && existing.mfaEnabled),
      secretEncrypted: existing ? existing.secretEncrypted : null,
      pendingSecretEncrypted: encryptSecret(base32Secret),
      backupCodeHashes: existing ? existing.backupCodeHashes : [],
      lastCounter: existing ? existing.lastCounter : -1,
      updatedAt: new Date().toISOString()
    });

    return res.json({
      ok: true,
      data: {
        label,
        manualKey: base32Secret,
        otpauthUrl,
        qrDataUrl
      }
    });
  });

  app.post("/api/mfa/confirm", (req, res) => {
    const auth = getAuthContext(req);
    if (!auth) {
      return res.status(401).json({ ok: false, error: "Sesi keamanan tidak valid." });
    }
    const parsed = tokenVerifySchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ ok: false, error: "Masukkan kode OTP 6 digit." });
    }
    const userKey = normalizeUserKey(auth.username);
    const rateKey = `otp:${userKey}:${req.ip}`;
    const rl = checkRateLimit(rateKey);
    if (!rl.allowed) {
      return res.status(429).json({ ok: false, error: `Terlalu banyak percobaan OTP. Coba lagi dalam ${rl.retryAfterSec} detik.` });
    }

    const record = mfaStore.get(userKey);
    if (!record || !record.pendingSecretEncrypted) {
      return res.status(400).json({ ok: false, error: "Belum ada proses aktivasi MFA. Mulai setup QR terlebih dahulu." });
    }

    let secret;
    try {
      secret = decryptSecret(record.pendingSecretEncrypted);
    } catch (_) {
      return res.status(500).json({ ok: false, error: "Gagal membaca secret terenkripsi." });
    }

    const check = verifyTotpToken(secret, parsed.data.code, { window: 1, lastCounter: -1 });
    if (!check.valid) {
      recordAuthFailure(rateKey);
      return res.status(400).json({ ok: false, error: "Kode OTP tidak cocok. Pastikan jam perangkat akurat." });
    }

    clearAuthFailures(rateKey);
    const { plainCodes, hashedCodes } = generateBackupCodes(BACKUP_CODE_COUNT);
    mfaStore.set(userKey, {
      ...record,
      mfaEnabled: true,
      mfaMethod: "totp",
      secretEncrypted: record.pendingSecretEncrypted,
      pendingSecretEncrypted: null,
      emailEncrypted: null,
      pendingEmailEncrypted: null,
      pendingOtpHash: null,
      pendingOtpExpiresAt: 0,
      backupCodeHashes: hashedCodes,
      lastCounter: check.counter,
      updatedAt: new Date().toISOString()
    });

    const sessionToken = signToken({
      kind: "session",
      username: auth.username,
      role: auth.role,
      mfaVerified: true,
      exp: Date.now() + SESSION_TTL_MS
    });

    return res.json({
      ok: true,
      data: {
        mfaEnabled: true,
        mfaMethod: "totp",
        mfaVerified: true,
        sessionToken,
        backupCodes: plainCodes,
        backupCodesRemaining: hashedCodes.length
      }
    });
  });

  app.post("/api/mfa/verify", (req, res) => {
    const auth = getAuthContext(req);
    if (!auth) {
      return res.status(401).json({ ok: false, error: "Sesi verifikasi MFA berakhir. Silakan login ulang." });
    }
    const parsed = tokenVerifySchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ ok: false, error: "Masukkan kode OTP 6 digit atau kode cadangan." });
    }

    const userKey = normalizeUserKey(auth.username);
    const rateKey = `otp:${userKey}:${req.ip}`;
    const rl = checkRateLimit(rateKey);
    if (!rl.allowed) {
      return res.status(429).json({ ok: false, error: `Akun dikunci sementara. Coba lagi dalam ${rl.retryAfterSec} detik.` });
    }

    const record = mfaStore.get(userKey);
    const activeMethod = getRecordMethod(record);
    if (!record || !activeMethod) {
      return res.status(400).json({ ok: false, error: "MFA belum aktif untuk akun ini." });
    }

    const inputCode = parsed.data.code;
    let verifiedMethod = null;

    if (activeMethod === "email" && record.pendingOtpHash) {
      if (record.pendingOtpExpiresAt && Date.now() <= record.pendingOtpExpiresAt) {
        if (verifyOtpHash(inputCode, record.pendingOtpHash)) {
          record.pendingOtpHash = null;
          record.pendingOtpExpiresAt = 0;
          verifiedMethod = "email_otp";
        }
      }
    }

    if (!verifiedMethod && activeMethod === "totp" && record.secretEncrypted) {
      let secret;
      try {
        secret = decryptSecret(record.secretEncrypted);
      } catch (_) {
        return res.status(500).json({ ok: false, error: "Gagal mendekripsi konfigurasi MFA." });
      }
      const totpCheck = verifyTotpToken(secret, inputCode, { window: 1, lastCounter: record.lastCounter ?? -1 });
      if (totpCheck.valid) {
        record.lastCounter = totpCheck.counter;
        verifiedMethod = "totp";
      }
    }

    if (!verifiedMethod) {
      const normalizedBackup = normalizeBackupCode(inputCode);
      if (normalizedBackup.length >= 8 && Array.isArray(record.backupCodeHashes)) {
        const hitIdx = record.backupCodeHashes.findIndex(h => verifyBackupCodeHash(normalizedBackup, h));
        if (hitIdx !== -1) {
          record.backupCodeHashes.splice(hitIdx, 1);
          verifiedMethod = "backup_code";
        }
      }
    }

    if (!verifiedMethod) {
      recordAuthFailure(rateKey);
      return res.status(401).json({ ok: false, error: "Kode OTP atau kode cadangan tidak valid / sudah kedaluwarsa." });
    }

    clearAuthFailures(rateKey);
    record.updatedAt = new Date().toISOString();
    mfaStore.set(userKey, record);

    const sessionToken = signToken({
      kind: "session",
      username: auth.username,
      role: auth.role,
      mfaVerified: true,
      exp: Date.now() + SESSION_TTL_MS
    });

    return res.json({
      ok: true,
      data: {
        mfaVerified: true,
        method: verifiedMethod,
        sessionToken,
        backupCodesRemaining: record.backupCodeHashes.length
      }
    });
  });

  app.post("/api/mfa/disable", (req, res) => {
    const auth = getAuthContext(req);
    if (!auth) {
      return res.status(401).json({ ok: false, error: "Sesi keamanan tidak valid." });
    }
    const parsed = disableSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ ok: false, error: "Permintaan reset MFA tidak valid." });
    }

    const targetKey = normalizeUserKey(parsed.data.targetUsername || auth.username);
    const isSelf = targetKey === normalizeUserKey(auth.username);
    const record = mfaStore.get(targetKey);
    const activeMethod = getRecordMethod(record);
    if (!record || !activeMethod) {
      return res.json({ ok: true, data: { mfaEnabled: false } });
    }

    if (!isSelf) {
      if (auth.role !== "administrator") {
        return res.status(403).json({ ok: false, error: "Hanya administrator yang dapat mereset MFA pengguna lain." });
      }
    } else if (parsed.data.code) {
      const rateKey = `otp:${targetKey}:${req.ip}`;
      const rl = checkRateLimit(rateKey);
      if (!rl.allowed) {
        return res.status(429).json({ ok: false, error: `Terlalu banyak percobaan. Coba lagi dalam ${rl.retryAfterSec} detik.` });
      }

      let okCode = false;
      if (activeMethod === "email" && record.pendingOtpHash && record.pendingOtpExpiresAt && Date.now() <= record.pendingOtpExpiresAt) {
        if (verifyOtpHash(parsed.data.code, record.pendingOtpHash)) okCode = true;
      }
      if (!okCode && activeMethod === "totp" && record.secretEncrypted) {
        const secret = decryptSecret(record.secretEncrypted);
        const totp = verifyTotpToken(secret, parsed.data.code, { window: 1, lastCounter: record.lastCounter ?? -1 });
        if (totp.valid) okCode = true;
      }
      if (!okCode) {
        const backupIdx = (record.backupCodeHashes || []).findIndex(h => verifyBackupCodeHash(normalizeBackupCode(parsed.data.code), h));
        if (backupIdx !== -1) okCode = true;
      }

      if (!okCode) {
        recordAuthFailure(rateKey);
        return res.status(401).json({ ok: false, error: "Kode OTP atau kode cadangan diperlukan untuk menonaktifkan MFA." });
      }
      clearAuthFailures(rateKey);
    } else {
      return res.status(400).json({ ok: false, error: "Masukkan kode OTP atau kode cadangan untuk menonaktifkan MFA." });
    }

    mfaStore.delete(targetKey);
    return res.json({ ok: true, data: { mfaEnabled: false } });
  });

  app.get("/api/admin/security-status", requireMfaRole(["administrator", "moderator"]), (req, res) => {
    const accounts = [];
    for (const r of mfaStore.values()) {
      const method = getRecordMethod(r);
      accounts.push({
        username: r.username,
        role: r.role,
        mfaEnabled: Boolean(method),
        mfaMethod: method,
        backupCodesRemaining: Array.isArray(r.backupCodeHashes) ? r.backupCodeHashes.length : 0,
        updatedAt: r.updatedAt
      });
    }
    return res.json({
      ok: true,
      data: {
        actor: req.mfaUser,
        enrolledCount: accounts.filter(a => a.mfaEnabled).length,
        accounts: req.mfaUser.role === "administrator" ? accounts : accounts.filter(a => a.username === req.mfaUser.username)
      }
    });
  });
}
