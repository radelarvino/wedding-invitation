import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT) || 3000;

// Optional admin path override (e.g. "/panel-panitia-x9k"). Defaults to "/admin".
const rawAdminRoute = String(process.env.ADMIN_ROUTE || "/admin").trim();
const ADMIN_ROUTE = /^\/[a-z0-9][a-z0-9/_-]{1,63}$/i.test(rawAdminRoute)
  ? rawAdminRoute.replace(/\/+$/, "")
  : "/admin";
const CUSTOM_ADMIN_ROUTE = ADMIN_ROUTE.toLowerCase() !== "/admin";

// Optional server-level HTTP Basic Auth for the admin dashboard (enabled only when both env vars are set).
const ADMIN_BASIC_USER = String(process.env.ADMIN_BASIC_USER || "");
const ADMIN_BASIC_PASS = String(process.env.ADMIN_BASIC_PASS || "");
const BASIC_AUTH_ENABLED = Boolean(ADMIN_BASIC_USER && ADMIN_BASIC_PASS);

function safeEqual(a, b) {
  const bufA = crypto.createHash("sha256").update(String(a)).digest();
  const bufB = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(bufA, bufB);
}

function adminBasicAuth(req, res, next) {
  if (!BASIC_AUTH_ENABLED) return next();
  const header = String(req.headers.authorization || "");
  if (!header.startsWith("Basic ")) {
    res.setHeader("WWW-Authenticate", 'Basic realm="Area Panitia", charset="UTF-8"');
    return res.status(401).type("text/plain").send("Autentikasi diperlukan.");
  }
  const decoded = Buffer.from(header.slice(6), "base64").toString("utf8");
  const sep = decoded.indexOf(":");
  if (sep < 0) {
    res.setHeader("WWW-Authenticate", 'Basic realm="Area Panitia", charset="UTF-8"');
    return res.status(401).type("text/plain").send("Autentikasi diperlukan.");
  }
  const user = decoded.slice(0, sep);
  const pass = decoded.slice(sep + 1);
  if (!safeEqual(user, ADMIN_BASIC_USER) || !safeEqual(pass, ADMIN_BASIC_PASS)) {
    res.setHeader("WWW-Authenticate", 'Basic realm="Area Panitia", charset="UTF-8"');
    return res.status(401).type("text/plain").send("Kredensial tidak valid.");
  }
  return next();
}

function setAdminHeaders(res) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
}

app.disable("x-powered-by");
app.set("trust proxy", 1);

app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  next();
});

// Block direct HTTP access to server internals, Apps Script source, docs, deploy templates, and internal JSON files
app.use((req, res, next) => {
  const reqPath = req.path || "/";
  if (
    /^\/(\.|src\/server(\/|$)|apps-script(-mfa)?(\/|$)|deploy(\/|$)|server\.js$|middleware\.js$|package(-lock)?\.json$|vercel\.json$)/i.test(reqPath) ||
    /\.(gs|md|lock|env|htaccess|htpasswd)$/i.test(reqPath) ||
    /^\/public\/assets\/aistudio\/.*\.json$/i.test(reqPath)
  ) {
    return res.status(404).end();
  }
  if (CUSTOM_ADMIN_ROUTE && /^\/admin(\.html)?(\/|$)/i.test(reqPath)) {
    return res.status(404).end();
  }
  return next();
});

// Guard direct static access to admin.html / admin.js / admin.css before express.static
app.use(["/admin", "/admin.html"], adminBasicAuth, (_req, res, next) => {
  setAdminHeaders(res);
  next();
});

if (CUSTOM_ADMIN_ROUTE) {
  app.get(ADMIN_ROUTE, adminBasicAuth, (_req, res) => {
    setAdminHeaders(res);
    res.sendFile(path.join(__dirname, "admin.html"));
  });
}

app.get("/admin", adminBasicAuth, (_req, res) => {
  setAdminHeaders(res);
  res.sendFile(path.join(__dirname, "admin.html"));
});

const OG_BOT_RE = /facebookexternalhit|Facebot|WhatsApp|TelegramBot|Twitterbot|LinkedInBot|Slackbot|Discordbot/i;
const ROOT_POLICY = String(process.env.ROOT_POLICY || "allow").trim().toLowerCase();
const ROOT_REDIRECT_URL = String(process.env.ROOT_REDIRECT_URL || "").trim();

const GUEST_CODE_RE = /^[A-Za-z0-9_-]{4,64}$/;
const GUEST_VERIFY_TIMEOUT_MS = 4000;

function getSafeGuestScriptUrl() {
  const raw = String(process.env.GUEST_SCRIPT_URL || "").trim();
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    if (
      parsed.protocol !== "https:" ||
      parsed.hostname !== "script.google.com" ||
      !/^\/macros\/s\/[\w-]+\/exec$/.test(parsed.pathname)
    ) {
      return "";
    }
    return parsed.origin + parsed.pathname;
  } catch {
    return "";
  }
}

function hasGuestNamePayload(data) {
  if (!data || typeof data !== "object" || data.ok === false) return false;
  const payload = data.data && typeof data.data === "object" ? data.data : data;
  const name = String(payload.name || payload.nama || "").trim();
  return name.length > 0;
}

async function verifyGuestAccess(query = {}) {
  // Never trust client-controlled display/tier params (?to, ?vip, ?tier, ?guard) as access credentials.
  if (typeof query.k !== "string") return false;
  const code = query.k.trim();
  if (!GUEST_CODE_RE.test(code)) return false;

  const scriptUrl = getSafeGuestScriptUrl();
  if (!scriptUrl) return false;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GUEST_VERIFY_TIMEOUT_MS);
  try {
    const target = `${scriptUrl}?action=guest&k=${encodeURIComponent(code)}`;
    const res = await fetch(target, {
      method: "GET",
      headers: { Accept: "application/json" },
      redirect: "follow",
      signal: controller.signal
    });
    if (!res.ok) return false;
    const data = await res.json();
    return hasGuestNamePayload(data);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

const OG_PREVIEW_HTML = `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="robots" content="noindex,nofollow,noarchive">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Denayu &amp; Ramiz">
<meta property="og:locale" content="id_ID">
<meta property="og:title" content="Undangan Pernikahan Denayu &amp; Ramiz">
<meta property="og:description" content="Dengan penuh syukur kami mengundang Anda untuk berbagi kebahagiaan di hari istimewa kami, Senin, 11 Januari 2027.">
<meta property="og:url" content="https://www.tiaramiz.my.id/">
<meta property="og:image" content="https://radelarvino.github.io/wedding-invitation/assets/og-cover.jpg">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Foto prewedding Denayu dan Ramiz">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="Undangan Pernikahan Denayu &amp; Ramiz">
<meta name="twitter:description" content="Dengan penuh syukur kami mengundang Anda untuk berbagi kebahagiaan di hari istimewa kami, Senin, 11 Januari 2027.">
<meta name="twitter:image" content="https://radelarvino.github.io/wedding-invitation/assets/og-cover.jpg">
<title>Undangan Pernikahan Denayu &amp; Ramiz</title>
</head>
<body></body>
</html>`;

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

app.use(["/", "/index", "/index.html"], async (req, res, next) => {
  const lp = String(req.path || "").replace(/\/+$/, "").toLowerCase() || "/";
  if (lp !== "/" && lp !== "/index" && lp !== "/index.html") return next();
  if (ROOT_POLICY !== "deny" && ROOT_POLICY !== "redirect") return next();

  const hasGuestAccess = await verifyGuestAccess(req.query);
  if (hasGuestAccess) {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
    res.setHeader("Vary", "User-Agent");
    return next();
  }

  if (OG_BOT_RE.test(String(req.headers["user-agent"] || ""))) {
    res.setHeader("Cache-Control", "public, max-age=300");
    res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
    res.setHeader("Vary", "User-Agent");
    return res.status(200).type("text/html; charset=utf-8").send(OG_PREVIEW_HTML);
  }

  if (ROOT_POLICY === "redirect") {
    const target = safeRootRedirect(ROOT_REDIRECT_URL, req.headers.host);
    if (target) return res.redirect(302, target);
  }

  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
  return res.status(403).type("text/html; charset=utf-8").send(
    '<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive"><title>Akses Terbatas</title></head><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0E1527;color:#f3ebdd;font-family:system-ui,sans-serif;text-align:center;padding:24px"><main><h1>Halaman Tidak Tersedia</h1><p>Silakan buka melalui tautan undangan resmi yang dikirimkan kepada Anda.</p></main></body></html>'
  );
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

app.get("/umum", (req, res) => {
  const params = new URLSearchParams(req.query);
  params.set("vip", "0");
  res.redirect(307, `/?${params.toString()}`);
});

app.get("/prioritas", (req, res) => {
  const params = new URLSearchParams(req.query);
  params.set("vip", "1");
  res.redirect(307, `/?${params.toString()}`);
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server listening on http://0.0.0.0:${PORT}`);
});

