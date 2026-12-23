import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { registerMfaRoutes } from "./src/server/mfaService.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.set("trust proxy", 1);
app.use(express.json({ limit: "64kb" }));

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

// Block direct HTTP access to server internals, package manifests, and dotfiles
app.use((req, res, next) => {
  const reqPath = req.path || "/";
  if (
    /^\/(\.|src\/server(\/|$)|server\.js$|package(-lock)?\.json$|vercel\.json$)/i.test(reqPath)
  ) {
    return res.status(404).end();
  }
  return next();
});

// MFA / TOTP & RBAC endpoints
registerMfaRoutes(app);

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
