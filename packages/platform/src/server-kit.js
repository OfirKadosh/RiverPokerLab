// Shared HTTP shell for every River Poker Lab product: security headers, CORS, health check,
// JSON parsing, account routes and the authenticated /api boundary. Products add their own routes.
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const { API_CONTRACT_VERSION } = require("@river-poker-lab/core");
const { createAuth, authConfig } = require("./auth");
const { serveFrontend } = require("./hosting");

function createBaseApp({
  routes = () => {},
  publicRoutes = () => {},
  auth = createAuth(),
  frontendDir = null,
  databaseReady = () => mongoose.connection.readyState === 1,
} = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    res.set("X-River-Contract-Version", String(API_CONTRACT_VERSION));
    res.set("X-Content-Type-Options", "nosniff");
    res.set("Referrer-Policy", "same-origin");
    next();
  });
  app.use(
    cors({
      origin: (origin, callback) =>
        callback(null, !origin || !!auth.config?.origins.includes(origin)),
      credentials: true,
      methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "X-Requested-With", "X-River-Account"],
    }),
  );
  app.get("/healthz", (req, res) => {
    const ready = databaseReady();
    res.status(ready ? 200 : 503).json({ status: ready ? "ok" : "unavailable" });
  });
  app.use(express.json({ limit: "2mb" }));
  app.use("/api/auth", auth.router);
  publicRoutes(app);
  app.use("/api", auth.middleware);
  routes(app, { auth });
  serveFrontend(app, frontendDir);
  // Return JSON for malformed request bodies, matching the API format.
  app.use((err, req, res, next) => {
    if (err.type === "entity.too.large")
      return res.status(413).json({ success: false, error: "Request exceeds the 2 MB input limit." });
    if (err.type === "entity.parse.failed")
      return res.status(400).json({ success: false, error: "Request body must contain valid JSON." });
    next(err);
  });
  return app;
}

// With accounts off, product data hangs off one fixed user document; make sure it exists.
async function ensureLocalUser() {
  const { localUser } = require("./auth/singleUser");
  const _id = new mongoose.Types.ObjectId(localUser().id);
  await mongoose.connection.collection("users").updateOne(
    { _id },
    { $setOnInsert: { username: "Local", usernameKey: "local-device", role: "user", createdAt: new Date() } },
    { upsert: true },
  );
}

// Connects to MongoDB, builds indexes for the platform and product models, listens and shuts down cleanly.
function startServer(app, { models = [], skipDatabase = false, onStop = async () => {}, port = process.env.PORT || 5000 } = {}) {
  return (async () => {
    try {
      const { accountsEnabled } = authConfig();
      if (skipDatabase && accountsEnabled) throw Error("Local data mode requires accounts to be disabled.");
      if (accountsEnabled) {
        const delivery = require("./auth/delivery").createDelivery();
        if (process.env.NODE_ENV === "production" && !delivery.config.channels.length)
          throw Error("Configure at least one production verification channel.");
      }
      const hops = Number(process.env.TRUST_PROXY_HOPS || 0);
      if (!Number.isInteger(hops) || hops < 0 || hops > 2)
        throw Error("TRUST_PROXY_HOPS must be 0, 1 or 2.");
      app.set("trust proxy", hops);
    } catch (error) {
      console.error(error.message);
      process.exitCode = 1;
      return;
    }
    try {
      if (!skipDatabase) {
        await mongoose.connect(process.env.MONGO_URI, process.env.APP_DATABASE_NAME ? { dbName: process.env.APP_DATABASE_NAME } : {});
        await Promise.all([
          require("./models/User").init(),
          require("./models/AuthSession").init(),
          require("./models/AuthRateLimit").init(),
          ...models.map((model) => model.init()),
        ]);
        if (!authConfig().accountsEnabled) await ensureLocalUser();
      }
      const server = app.listen(port, "0.0.0.0", () => console.log(`Server running on port ${port}`));
      let stopping = false;
      const stop = () => {
        if (stopping) return;
        stopping = true;
        const deadline = setTimeout(() => process.exit(1), 10000);
        deadline.unref();
        server.close(async () => {
          await onStop();
          if (!skipDatabase) await mongoose.disconnect();
          clearTimeout(deadline);
        });
      };
      process.once("SIGTERM", stop);
      process.once("SIGINT", stop);
    } catch (error) {
      console.error("Startup failed. Check MongoDB connection and index configuration.");
      await mongoose.disconnect();
      process.exitCode = 1;
    }
  })();
}

module.exports = { createBaseApp, startServer };
