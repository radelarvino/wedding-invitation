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

