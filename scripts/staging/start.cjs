const path = require("node:path");
const express = require("express");
const mongoose = require("mongoose");
const { startServer, frontendDirectory } = require("@river-poker-lab/platform");
const { stagingConfig, stagingGate, seedStagingUsers } = require("./access.cjs");
const { createApp: solver } = require("../../apps/solver/backend/src/server");
const { createApp: bankroll } = require("../../apps/bankroll/backend/src/server");
const { createApp: homeCash } = require("../../apps/home-cash/backend/src/server");
const Spot = require("../../apps/solver/backend/src/models/Spot");
const PracticeSpot = require("../../apps/solver/backend/src/models/PracticeSpot");
const WaitlistEntry = require("../../apps/solver/backend/src/models/WaitlistEntry");
const { HomeCashGame } = require("../../apps/home-cash/backend/src/store");
const { pool } = require("../../apps/solver/backend/src/compute/pool");

function createStagingApp(gate, options = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.get("/healthz", (req, res) => {
    const ready = mongoose.connection.readyState === 1;
    res.status(ready ? 200 : 503).json({ status: ready ? "ok" : "unavailable" });
  });
  app.use(stagingGate(gate));
  const build = (product) => frontendDirectory(path.resolve(__dirname, "../../apps", product, "frontend/dist"));
  app.get(["/bankroll", "/home-cash"], (req, res, next) => {
    if (req.path.endsWith("/")) return next();
    res.redirect(308, req.path + "/");
  });
  app.use("/bankroll", bankroll({ ...options, frontendDir: build("bankroll") }));
  app.use("/home-cash", homeCash({ ...options, frontendDir: build("home-cash") }));
  app.use(solver({ ...options, frontendDir: build("solver") }));
  return app;
}

if (require.main === module) {
  const staging = stagingConfig();
  if (!staging) throw Error("River Poker Lab staging requires its isolated configuration.");
  if (process.env.SERVE_FRONTEND !== "true") throw Error("Staging requires its built frontend.");
  startServer(createStagingApp(staging.gate), {
    staging: true,
    models: [Spot, PracticeSpot, HomeCashGame, WaitlistEntry],
    beforeListen: () => seedStagingUsers(staging.passwords),
    onStop: () => pool.close(),
  });
}

module.exports = { createStagingApp };
