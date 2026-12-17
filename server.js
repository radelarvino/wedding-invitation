import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import QRCode from "qrcode";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT) || 3000;

const QR_TTL_MS = 5 * 60 * 1000;
const USERNAME_RE = /^[a-z0-9._-]{3,24}$/;
const QR_TOKEN_RE = /^[A-Za-z0-9_-]{20,128}$/;
const HOST_RE = /^[a-z0-9.-]+(:\d{1,5})?$/i;
const SCRIPT_URL_RE = /SCRIPT_URL\s*:\s*["'](https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec)["']/;

const qrTickets = new Map();
const redeemAttempts = new Map();

app.set("trust proxy", true);
app.use(express.json({ limit: "32kb" }));

function getScriptUrl() {
  try {
    const raw = fs.readFileSync(path.join(__dirname, "config.js"), "utf8");
    const m = raw.match(SCRIPT_URL_RE);
    return m ? m[1] : "";
  } catch (_) {
    return "";
  }
}

function hashToken(token) {
  return crypto.createHash("sha256").update(String(token)).digest("hex");
}

function sweepExpiredTickets() {
  const now = Date.now();
  for (const [key, ticket] of qrTickets.entries()) {
    if (!ticket || ticket.expiresAt <= now) {
      qrTickets.delete(key);
    }
  }
  for (const [ip, entry] of redeemAttempts.entries()) {
    if (!entry || entry.resetAt <= now) {
      redeemAttempts.delete(ip);
    }
  }
}
setInterval(sweepExpiredTickets, 60_000).unref();

function checkRedeemRateLimit(ip) {
  const now = Date.now();
  const key = String(ip || "unknown");
  let entry = redeemAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + 60_000 };
    redeemAttempts.set(key, entry);
  }
  entry.count += 1;
  return entry.count <= 25;
}

function buildPublicOrigin(req) {
  const rawHost = String(req.get("x-forwarded-host") || req.get("host") || `localhost:${PORT}`).split(",")[0].trim();
  const safeHost = HOST_RE.test(rawHost) ? rawHost : `localhost:${PORT}`;
  const rawProto = String(req.get("x-forwarded-proto") || req.protocol || "https").split(",")[0].trim().toLowerCase();
  const isLocal = /^(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/i.test(safeHost);
  const proto = rawProto === "http" || isLocal ? "http" : "https";
  return `${proto}://${safeHost}`;
}

async function readAppsScriptJson(res, label) {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch (_) {
    console.error(`[qr-login] Apps Script (${label}) non-JSON response HTTP ${res.status}:`, text.slice(0, 240));
    throw new Error(`Respons server Spreadsheet tidak valid (HTTP ${res.status}).`);
  }
}

async function verifyAdminAccounts(scriptUrl, adminToken) {
  const url = new URL(scriptUrl);
  url.search = new URLSearchParams({
    action: "admin",
    token: adminToken,
    type: "accounts"
  });
  const res = await fetch(url.toString(), {
    cache: "no-store",
    redirect: "follow",
    signal: AbortSignal.timeout(25_000)
  });
  const json = await readAppsScriptJson(res, "admin:accounts");
  if (!json || json.ok === false || !Array.isArray(json.data)) {
    const err = new Error((json && json.error) || "Sesi admin tidak valid.");
    err.status = 401;
    throw err;
  }
  return json.data;
}

async function postAppsScript(scriptUrl, payload) {
  const res = await fetch(scriptUrl, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(payload),
    redirect: "follow",
    signal: AbortSignal.timeout(25_000)
  });
  const json = await readAppsScriptJson(res, payload.action || "post");
  if (!json || json.ok === false) {
    const err = new Error((json && json.error) || "Permintaan ke Spreadsheet gagal.");
    err.status = 400;
    throw err;
  }
  return json;
}

async function loginModeratorWithRetry(scriptUrl, username, password) {
  try {
    return await postAppsScript(scriptUrl, { action: "login", username, password });
  } catch (err) {
    await new Promise(r => setTimeout(r, 800));
    return await postAppsScript(scriptUrl, { action: "login", username, password });
  }
}

function deleteTicketsForUser(username, mode) {
  const target = String(username || "").toLowerCase();
  for (const [key, ticket] of qrTickets.entries()) {
    if (ticket.username === target && (!mode || ticket.mode === mode)) {
      qrTickets.delete(key);
    }
  }
}

app.get("/vendor/jsqr.js", (_req, res) => {
  res.sendFile(path.join(__dirname, "node_modules/jsqr/dist/jsQR.js"), {
    maxAge: "7d"
  });
});

app.post("/api/qr-login/issue", async (req, res) => {
  try {
    sweepExpiredTickets();
    const body = req.body || {};
    const username = String(body.username || "").trim().toLowerCase();
    const requestedName = String(body.nama || "").trim().slice(0, 60);
    const actionType = body.actionType === "create" ? "create" : "existing";
    const manualPassword = typeof body.password === "string" ? body.password : "";
    const scriptUrl = getScriptUrl();
    const useDemo = !scriptUrl || body.mode === "demo";

    if (!USERNAME_RE.test(username)) {
      return res.status(400).json({ ok: false, error: "Username moderator tidak valid." });
    }
    if (manualPassword && (manualPassword.length < 6 || manualPassword.length > 64)) {
      return res.status(400).json({ ok: false, error: "Password harus 6–64 karakter." });
    }

    let ticketUser;
    let modToken = "";
    let ticketMode = "demo";

    if (useDemo) {
      if (scriptUrl && body.mode === "demo") {
        return res.status(403).json({ ok: false, error: "Mode demo tidak tersedia saat Spreadsheet aktif." });
      }
      ticketMode = "demo";
      ticketUser = {
        username,
        name: requestedName || username,
        role: "moderator"
      };
    } else {
      const adminToken = String(body.adminToken || "").trim();
      if (!adminToken) {
        return res.status(401).json({ ok: false, error: "Sesi admin berakhir. Silakan masuk kembali." });
      }
      const secretForAuth = manualPassword || crypto.randomBytes(12).toString("hex");
      let targetName = requestedName || username;

      if (actionType === "create") {
        if (!requestedName) {
          return res.status(400).json({ ok: false, error: "Nama moderator wajib diisi." });
        }
        await postAppsScript(scriptUrl, {
          action: "useradd",
          token: adminToken,
          username,
          nama: requestedName,
          password: secretForAuth
        });
      } else {
        const accounts = await verifyAdminAccounts(scriptUrl, adminToken);
        const existing = accounts.find(a => String(a.username || "").toLowerCase() === username);
        if (!existing || existing.role === "admin") {
          return res.status(404).json({ ok: false, error: "Akun moderator tidak ditemukan." });
        }
        if (existing.status === "Nonaktif") {
          return res.status(400).json({ ok: false, error: "Akun moderator sedang nonaktif. Aktifkan akun terlebih dahulu." });
        }
        targetName = existing.nama || targetName;
        await postAppsScript(scriptUrl, {
          action: "userreset",
          token: adminToken,
          username,
          nama: targetName,
          password: secretForAuth
        });
      }

      const loginRes = await loginModeratorWithRetry(scriptUrl, username, secretForAuth);
      const loginData = loginRes.data || {};
      const loggedUser = loginData.user || {};
      if (!loginData.token) {
        throw new Error("Akses moderator belum tersedia dari Spreadsheet.");
      }

      modToken = String(loginData.token);
      ticketMode = "live";
      ticketUser = {
        username: String(loggedUser.username || username).toLowerCase(),
        name: String(loggedUser.name || targetName || username),
        role: "moderator"
      };
    }

    deleteTicketsForUser(username, ticketMode);

    const qrToken = crypto.randomBytes(32).toString("base64url");
    const ticketHash = hashToken(qrToken);
    const expiresAt = Date.now() + QR_TTL_MS;

    qrTickets.set(ticketHash, {
      mode: ticketMode,
      username: ticketUser.username,
      name: ticketUser.name,
      modToken,
      user: ticketUser,
      expiresAt,
      issuedAt: Date.now()
    });

    const origin = buildPublicOrigin(req);
    const qrUrl = `${origin}/admin.html?qr=${encodeURIComponent(qrToken)}`;
    const qrImage = await QRCode.toDataURL(qrUrl, {
      width: 340,
      margin: 2,
      errorCorrectionLevel: "M",
      color: {
        dark: "#17234a",
        light: "#fffaf1"
      }
    });

    return res.json({
      ok: true,
      data: {
        qrToken,
        qrUrl,
        qrImage,
        username: ticketUser.username,
        name: ticketUser.name,
        expiresAt,
        ttlSec: Math.round(QR_TTL_MS / 1000)
      }
    });
  } catch (err) {
    console.error("[qr-login/issue]", err && err.stack ? err.stack : err);
    const status = err.status || (err.name === "TimeoutError" ? 504 : 500);
    return res.status(status).json({
      ok: false,
      error: err.name === "TimeoutError"
        ? "Koneksi ke Spreadsheet terlalu lambat. Coba ulangi."
        : (err.message || "Gagal menyiapkan QR Code moderator.")
    });
  }
});

app.post("/api/qr-login/redeem", (req, res) => {
  sweepExpiredTickets();
  if (!checkRedeemRateLimit(req.ip)) {
    return res.status(429).json({ ok: false, error: "Terlalu banyak percobaan pindai. Coba lagi sebentar." });
  }

  const raw = String((req.body && req.body.qrToken) || "").trim();
  if (!QR_TOKEN_RE.test(raw)) {
    return res.status(400).json({ ok: false, error: "Format QR Code tidak valid." });
  }

  const ticketHash = hashToken(raw);
  const ticket = qrTickets.get(ticketHash);
  if (!ticket) {
    return res.status(401).json({ ok: false, error: "QR Code tidak valid atau sudah pernah dipakai." });
  }
  if (ticket.expiresAt <= Date.now()) {
    qrTickets.delete(ticketHash);
    return res.status(401).json({ ok: false, error: "QR Code sudah kedaluwarsa. Minta admin membuat QR baru." });
  }

  qrTickets.delete(ticketHash);

  return res.json({
    ok: true,
    data: {
      mode: ticket.mode,
      token: ticket.modToken,
      user: ticket.user
    }
  });
});

app.post("/api/qr-login/revoke", async (req, res) => {
  try {
    sweepExpiredTickets();
    const body = req.body || {};
    const username = String(body.username || "").trim().toLowerCase();
    const scriptUrl = getScriptUrl();
    if (!USERNAME_RE.test(username)) {
      return res.status(400).json({ ok: false, error: "Username tidak valid." });
    }
    if (scriptUrl) {
      const adminToken = String(body.adminToken || "").trim();
      if (!adminToken) {
        return res.status(401).json({ ok: false, error: "Sesi admin tidak valid." });
      }
      await verifyAdminAccounts(scriptUrl, adminToken);
    }
    deleteTicketsForUser(username);
    return res.json({ ok: true });
  } catch (err) {
    return res.status(err.status || 500).json({ ok: false, error: err.message || "Gagal membatalkan QR." });
  }
});

app.post("/api/qr-login/active", async (req, res) => {
  try {
    sweepExpiredTickets();
    const body = req.body || {};
    const scriptUrl = getScriptUrl();
    const mode = scriptUrl ? "live" : "demo";

    if (scriptUrl) {
      const adminToken = String(body.adminToken || "").trim();
      if (!adminToken) {
        return res.status(401).json({ ok: false, error: "Sesi admin tidak valid." });
      }
      await verifyAdminAccounts(scriptUrl, adminToken);
    }

    const active = [];
    for (const ticket of qrTickets.values()) {
      if (ticket.mode === mode && ticket.expiresAt > Date.now()) {
        active.push({
          username: ticket.username,
          expiresAt: ticket.expiresAt
        });
      }
    }
    return res.json({ ok: true, data: active });
  } catch (err) {
    return res.status(err.status || 500).json({ ok: false, error: err.message || "Gagal memuat status QR." });
  }
});

app.use(express.static(__dirname, {
  extensions: ["html"],
  setHeaders(res, filePath) {
    if (/\.html?$/i.test(filePath)) {
      res.setHeader("Cache-Control", "no-cache");
    } else if (/[\\/]assets[\\/]/.test(filePath)) {
      res.setHeader("Cache-Control", "public, max-age=604800");
    } else if (/\.(css|js)$/i.test(filePath)) {
      res.setHeader("Cache-Control", "public, max-age=86400");
    }
  }
}));

app.get("/", (_req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.get("/admin", (_req, res) => {
  res.sendFile(path.join(__dirname, "admin.html"));
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server listening on http://0.0.0.0:${PORT}`);
});
