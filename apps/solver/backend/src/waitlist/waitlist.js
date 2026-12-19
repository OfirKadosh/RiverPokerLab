const express = require("express");

const EMAIL = /^[^\s@<>()"',;:\\]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;

function cleanEmail(value) {
  const email = typeof value === "string" ? value.trim().toLowerCase() : "";
  return email.length <= 254 && EMAIL.test(email) ? email : null;
}

function memoryWaitlist() {
  const rows = new Map();
  return {
    async add(email, source) {
      if (rows.has(email)) return false;
      rows.set(email, { email, source, createdAt: new Date() });
      return true;
    },
    async list() { return [...rows.values()]; },
  };
}

function mongoWaitlist() {
  const Entry = require("../models/WaitlistEntry");
  return {
    async add(email, source) {
      try { await Entry.create({ email, source }); return true; }
      catch (error) { if (error.code === 11000) return false; throw error; }
    },
    async list() { return Entry.find().sort({ createdAt: 1 }).lean(); },
  };
}

// A small per-address window: enough to stop a script filling the list, nothing to maintain.
function rateLimiter(limit = 10, windowMs = 3_600_000, now = Date.now) {
  const hits = new Map();
  return (key) => {
    const time = now();
    const recent = (hits.get(key) ?? []).filter((t) => time - t < windowMs);
    if (hits.size > 5000) hits.clear();
    if (recent.length >= limit) { hits.set(key, recent); return false; }
    recent.push(time); hits.set(key, recent); return true;
  };
}

/** Public, unauthenticated: the calculator site is static, so visitors have no account. */
function waitlistRoutes(store = mongoWaitlist(), allow = rateLimiter()) {
  const router = express.Router();
  router.post("/", async (req, res) => {
    // Browsers send JSON as a non-simple request, so a form on another site cannot post here.
    if (!req.is("application/json") || req.get("X-Requested-With") !== "RiverPokerLab")
      return res.status(403).json({ success: false, error: "Request rejected." });
    if (!allow(req.ip)) return res.status(429).json({ success: false, error: "Too many attempts. Try again later." });
    const email = cleanEmail(req.body?.email);
    if (!email) return res.status(400).json({ success: false, error: "Enter a valid email address." });
    if (req.body?.consent !== true) return res.status(400).json({ success: false, error: "Please agree to be contacted about the launch." });
    const source = typeof req.body?.source === "string" && /^[a-z0-9-]{1,40}$/.test(req.body.source) ? req.body.source : "calculator";
    try {
      await store.add(email, source);
      // Identical answer for new and existing addresses, so the list cannot be probed.
      res.status(201).json({ success: true });
    } catch {
      res.status(503).json({ success: false, error: "Could not save your email. Try again later." });
    }
  });
  return router;
}

module.exports = { waitlistRoutes, memoryWaitlist, mongoWaitlist, rateLimiter, cleanEmail };
