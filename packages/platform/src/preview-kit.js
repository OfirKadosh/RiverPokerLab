// Local, login-free preview support shared by every product. Real calculations, no persistence,
// loopback same-origin requests only, and never available outside local development.
const express = require("express");
const PREVIEW_USER = Object.freeze({
  id: "00000000000000000000de01", username: "UI Preview", role: "user",
  email: null, phone: null, emailVerified: false, phoneVerified: false,
});
const loopback = (value) => ["127.0.0.1", "::1", "::ffff:127.0.0.1", "localhost", "[::1]"].includes(value);

// `permit(req)` returns true for the requests this product's preview may serve.
function createPreviewShell({ env = process.env, permit, build }) {
  if (env.NODE_ENV !== "development" || env.RENDER === "true")
    throw Error("UI preview is available only in local development.");
  const app = express();
  app.use((req, res, next) => {
    let local = false;
    try {
      const host = new URL(`http://${req.headers.host}`);
      local = loopback(host.hostname) && loopback(req.socket.remoteAddress) &&
        (!req.get("origin") || req.get("origin") === host.origin) && req.get("sec-fetch-site") !== "cross-site";
    } catch {}
    if (!local) return res.status(403).json({ success: false, error: "UI preview accepts local same-origin requests only." });
    res.set("Cache-Control", "no-store");
    next();
  });
  app.use(express.json({ limit: "2mb" }));
  app.use((req, res, next) => {
    if (!permit(req))
      return res.status(403).json({ success: false, error: "Saving and account actions are disabled in UI preview. Use authenticated development for persistence." });
    next();
  });
  const router = express.Router();
  router.get("/me", (req, res) => res.json({ success: true, user: PREVIEW_USER, preview: true }));
  router.get("/config", (req, res) => res.json({ success: true, configured: true, channels: [], development: false, preview: true }));
  const auth = {
    preview: true, router, config: { origins: [] },
    middleware(req, res, next) { req.user = PREVIEW_USER; next(); },
  };
  app.use(build(auth));
  return app;
}

module.exports = { PREVIEW_USER, createPreviewShell };
