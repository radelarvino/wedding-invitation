import express from "express";
import { registerMfaRoutes } from "../src/server/mfaService.js";

const app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "64kb" }));

app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

registerMfaRoutes(app);

app.use((_req, res) => {
  res.status(404).json({ ok: false, error: "Endpoint API tidak ditemukan." });
});

export default app;
