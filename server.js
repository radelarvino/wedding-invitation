import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === "production";

// Optional admin path override (e.g. "/panel-panitia-x9k"). Defaults to "/admin".
const rawAdminRoute = String(process.env.ADMIN_ROUTE || "/admin").trim();
const ADMIN_ROUTE = /^\/[a-z0-9][a-z0-9/_-]{1,63}$/i.test(rawAdminRoute)
  ? rawAdminRoute.replace(/\/+$/, "")
  : "/admin";
const CUSTOM_ADMIN_ROUTE = ADMIN_ROUTE.toLowerCase() !== "/admin";

// Server-level HTTP Basic Auth for the admin dashboard and its static assets.
// In production, fails closed (503) if credentials are unset.
const ADMIN_BASIC_USER = String(process.env.ADMIN_BASIC_USER || "");
const ADMIN_BASIC_PASS = String(process.env.ADMIN_BASIC_PASS || "");
const BASIC_AUTH_ENABLED = Boolean(ADMIN_BASIC_USER && ADMIN_BASIC_PASS);

const OG_BOT_RE = /facebookexternalhit|Facebot|WhatsApp|TelegramBot|Twitterbot|LinkedInBot|Slackbot|Discordbot/i;
const GUEST_CODE_RE = /^[A-Za-z0-9_-]{6,64}$/;
const SIG_HEX_RE = /^[a-f0-9]{16,64}$/i;
const ADMIN_ASSET_RE = /^\/(admin\.js|admin\.css|src\/styles\/admin\.css|src\/controllers\/adminController\.js|src\/views\/adminPanelView\.js|src\/views\/broadcastView\.js|src\/views\/auditView\.js|src\/models\/broadcastModel\.js|src\/models\/auditModel\.js|src\/utils\/xlsxWriter\.js)$/i;

const ROOT_POLICY = String(process.env.ROOT_POLICY || (IS_PROD ? "deny" : "allow")).trim().toLowerCase();
const ROOT_REDIRECT_URL = String(process.env.ROOT_REDIRECT_URL || "").trim();
const INVITE_SIGNING_SECRET = String(process.env.INVITE_SIGNING_SECRET || "").trim();
const ALLOW_GENERAL_LINK = String(process.env.ALLOW_GENERAL_LINK || "").trim().toLowerCase() !== "false";

function safeEqual(a, b) {
  const bufA = crypto.createHash("sha256").update(String(a)).digest();
  const bufB = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(bufA, bufB);
}

function normalizePathname(rawPathname) {
  if (!rawPathname || typeof rawPathname !== "string") return "/";
  let decoded = rawPathname;
  for (let i = 0; i < 2; i++) {
    try {
      const next = decodeURIComponent(decoded);
      if (next === decoded) break;
      decoded = next;
    } catch {
      return null;
    }
  }
  if (decoded.includes("\0") || decoded.includes("\\")) return null;
  const parts = [];
  for (const seg of decoded.split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") parts.pop();
    else parts.push(seg);
  }
  return "/" + parts.join("/");
}

function setAdminHeaders(res) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Content-Security-Policy", "frame-ancestors 'none';");
}

function adminBasicAuth(_req, res, next) {
  if (!BASIC_AUTH_ENABLED) {
    if (IS_PROD) {
      setAdminHeaders(res);
      return res.status(503).type("text/plain").send(
        "Proteksi dashboard belum dikonfigurasi. Tambahkan ADMIN_BASIC_USER dan ADMIN_BASIC_PASS di Environment Variables."
      );
    }
    return next();
  }
  const header = String(_req.headers.authorization || "");
  if (!header.startsWith("Basic ")) {
    setAdminHeaders(res);
    res.setHeader("WWW-Authenticate", 'Basic realm="Area Panitia", charset="UTF-8"');
    return res.status(401).type("text/plain").send("Autentikasi diperlukan.");
  }
  let decoded = "";
  try {
    decoded = Buffer.from(header.slice(6).trim(), "base64").toString("utf8");
  } catch {
    setAdminHeaders(res);
    res.setHeader("WWW-Authenticate", 'Basic realm="Area Panitia", charset="UTF-8"');
    return res.status(401).type("text/plain").send("Autentikasi diperlukan.");
  }
  const sep = decoded.indexOf(":");
  if (sep < 0) {
    setAdminHeaders(res);
    res.setHeader("WWW-Authenticate", 'Basic realm="Area Panitia", charset="UTF-8"');
    return res.status(401).type("text/plain").send("Autentikasi diperlukan.");
  }
  const user = decoded.slice(0, sep);
  const pass = decoded.slice(sep + 1);
  if (!safeEqual(user, ADMIN_BASIC_USER) || !safeEqual(pass, ADMIN_BASIC_PASS)) {
    setAdminHeaders(res);
    res.setHeader("WWW-Authenticate", 'Basic realm="Area Panitia", charset="UTF-8"');
    return res.status(401).type("text/plain").send("Kredensial tidak valid.");
  }
  return next();
}

function verifyInviteSignature(query = {}) {
  const sig = String(query.sig || "").trim().toLowerCase();
  if (!SIG_HEX_RE.test(sig)) return false;

  const k = String(query.k || "").trim();
  const to = String(query.to || "").trim();
  const vip = String(query.vip || "").trim().toLowerCase();
  const tier = String(query.tier || "").trim().toLowerCase();
  const pax = String(query.pax || "").trim();

  const payload = [k, to, vip, tier, pax].join("|");
  const expectedFull = crypto
    .createHmac("sha256", INVITE_SIGNING_SECRET)
    .update(payload)
    .digest("hex");
  return safeEqual(sig, expectedFull.slice(0, sig.length));
}

function hasValidGuestQuery(query = {}) {
  const k = String(query.k || "").trim();
  const vip = String(query.vip || "").trim().toLowerCase();
  const tier = String(query.tier || "").trim().toLowerCase();
  const isGeneralQuery = vip === "0" || vip === "false" || tier === "umum" || tier === "general";

  if (INVITE_SIGNING_SECRET) {
    if (!verifyInviteSignature(query)) return false;
    if (k && GUEST_CODE_RE.test(k)) return true;
    if (ALLOW_GENERAL_LINK && isGeneralQuery) return true;
    return false;
  }

  // Izinkan kode prioritas ?k= valid (>= 6 karakter) dan tautan umum (?vip=0 / ?tier=umum) kecuali ALLOW_GENERAL_LINK=false.
  // Tolak /, ?to= saja, ?guard=1, ?vip=1, ?vip=2, ?tier=vip, dan ?tier=priority.
  if (k && GUEST_CODE_RE.test(k)) return true;
  if (ALLOW_GENERAL_LINK && isGeneralQuery) return true;
  return false;
}

function safeRootRedirect(raw, reqHost) {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" && u.protocol !== "http:") return "";
    if (reqHost && u.host === reqHost && (u.pathname === "/" || u.pathname === "/index.html")) return "";
    return u.toString();
  } catch {
    return "";
  }
}

function sendBlockedRoot(res) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
  res.setHeader("Referrer-Policy", "no-referrer");
  return res.status(403).type("text/html; charset=utf-8").send(
    '<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive"><meta name="theme-color" content="#0E1527"><title>Akses Terbatas</title></head><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0E1527;color:#f3ebdd;font-family:system-ui,sans-serif;text-align:center;padding:24px"><main><h1>Halaman Tidak Tersedia</h1><p>Silakan buka melalui tautan undangan resmi yang dikirimkan kepada Anda.</p></main></body></html>'
  );
}

function sendOgPreviewOnly(req, res) {
  const proto = req.secure || req.headers["x-forwarded-proto"] === "https" ? "https" : "http";
  const host = String(req.headers.host || "").replace(/[^\w.:-]/g, "");
  const ogImage = host ? `${proto}://${host}/assets/og-cover.jpg` : "/assets/og-cover.jpg";
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
  res.setHeader("Referrer-Policy", "no-referrer");
  return res.status(200).type("text/html; charset=utf-8").send(
    `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive"><meta property="og:type" content="website"><meta property="og:site_name" content="Denayu & Ramiz"><meta property="og:locale" content="id_ID"><meta property="og:title" content="Undangan Pernikahan Denayu & Ramiz"><meta property="og:description" content="Silakan buka melalui tautan undangan resmi yang dikirimkan kepada Anda."><meta property="og:image" content="${ogImage}"><meta name="twitter:card" content="summary_large_image"><title>Undangan Pernikahan Denayu &amp; Ramiz</title></head><body><p>Akses privat.</p></body></html>`
  );
}

app.disable("x-powered-by");
app.set("trust proxy", 1);

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  if (req.secure || req.headers["x-forwarded-proto"] === "https") {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  next();
});

// Normalize path and block internal files, dotfiles, encoded-path bypasses, and admin assets without auth
app.use((req, res, next) => {
  const rawPath = req.path || "/";
  const reqPath = normalizePathname(rawPath);
  if (!reqPath) {
    return res.status(400).type("text/plain").send("Bad Request");
  }
  req.normalizedPath = reqPath;
  const trimmedPath = reqPath.length > 1 ? reqPath.replace(/\/+$/, "") : reqPath;

  if (
    /^\/\.(?!well-known\/)/i.test(reqPath) ||
    /\/\.(?!well-known\/)/i.test(reqPath) ||
    /^\/(src\/server|apps-script(-mfa)?|deploy)(\/|$)/i.test(reqPath) ||
    /^\/(server\.js|middleware\.js|package(-lock)?\.json|vercel\.json|README\.md|LAPORAN_REVISI\.md)$/i.test(reqPath) ||
    /\.(gs|md|lock|env|example|sh|yml|yaml|htaccess|htpasswd|bak|old|orig)$/i.test(reqPath) ||
    /^\/public\/assets\/aistudio\/.*\.json$/i.test(reqPath)
  ) {
    return res.status(404).end();
  }

  if (CUSTOM_ADMIN_ROUTE && /^\/admin(\.html)?(\/|$)/i.test(reqPath)) {
    return res.status(404).end();
  }

  const isAdminHit =
    (CUSTOM_ADMIN_ROUTE && trimmedPath.toLowerCase() === ADMIN_ROUTE.toLowerCase()) ||
    (!CUSTOM_ADMIN_ROUTE && (trimmedPath.toLowerCase() === "/admin" || trimmedPath.toLowerCase() === "/admin.html")) ||
    ADMIN_ASSET_RE.test(trimmedPath);

  if (isAdminHit) {
    return adminBasicAuth(req, res, () => {
      setAdminHeaders(res);
      return next();
    });
  }

  return next();
});

if (CUSTOM_ADMIN_ROUTE) {
  app.get(ADMIN_ROUTE, (_req, res) => {
    setAdminHeaders(res);
    res.sendFile(path.join(__dirname, "admin.html"));
  });
}

app.get("/admin", (_req, res) => {
  setAdminHeaders(res);
  res.sendFile(path.join(__dirname, "admin.html"));
});

app.use((req, res, next) => {
  const p = (req.normalizedPath || "/").toLowerCase();
  if (p !== "/" && p !== "/index.html") return next();
  if (ROOT_POLICY !== "deny" && ROOT_POLICY !== "redirect") return next();
  if (hasValidGuestQuery(req.query)) return next();
  if (OG_BOT_RE.test(String(req.headers["user-agent"] || ""))) {
    return sendOgPreviewOnly(req, res);
  }
  if (ROOT_POLICY === "redirect") {
    const target = safeRootRedirect(ROOT_REDIRECT_URL, req.headers.host);
    if (target) return res.redirect(302, target);
  }
  return sendBlockedRoot(res);
});

app.get("/umum", (req, res) => {
  if ((ROOT_POLICY === "deny" || ROOT_POLICY === "redirect") && !ALLOW_GENERAL_LINK) {
    return sendBlockedRoot(res);
  }
  const params = new URLSearchParams(req.query);
  params.set("vip", "0");
  return res.redirect(307, `/?${params.toString()}`);
});

app.get("/prioritas", (req, res) => {
  if (ROOT_POLICY === "deny" || ROOT_POLICY === "redirect") {
    return sendBlockedRoot(res);
  }
  const params = new URLSearchParams(req.query);
  params.set("vip", "1");
  return res.redirect(307, `/?${params.toString()}`);
});

app.use(express.static(__dirname, {
  dotfiles: "ignore",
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

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server listening on http://0.0.0.0:${PORT}`);
});
