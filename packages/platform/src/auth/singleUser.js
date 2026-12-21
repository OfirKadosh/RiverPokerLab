// Accounts switched off (ACCOUNTS_ENABLED is not "true"): every request is served as one fixed local user.
// The registration, verification and session code stays in place and returns when the switch is turned on.
const { Router } = require("express");

const DEFAULT_LOCAL_USER_ID = "00000000000000000000a110";

function localUser(env = process.env) {
  const id = /^[0-9a-f]{24}$/i.test(env.LOCAL_USER_ID || "") ? env.LOCAL_USER_ID.toLowerCase() : DEFAULT_LOCAL_USER_ID;
  return Object.freeze({
    id, username: "Local", role: "user", email: null, phone: null, emailVerified: false, phoneVerified: false,
  });
}

function singleUserAuth({ csrf, config, originAllowed, env = process.env }) {
  const user = localUser(env);
  const router = Router();
  router.use(csrf);
  router.get("/me", (req, res) => res.json({ success: true, user, accountsDisabled: true }));
  router.get("/config", (req, res) =>
    res.json({ success: true, configured: true, channels: [], development: false, accountsDisabled: true }));
  router.use((req, res) => res.status(404).json({ success: false, error: "Accounts are turned off." }));
  return {
    accountsDisabled: true, router, config, originAllowed,
    middleware(req, res, next) { csrf(req, res, () => { req.user = user; next(); }); },
  };
}

module.exports = { singleUserAuth, localUser, DEFAULT_LOCAL_USER_ID };
