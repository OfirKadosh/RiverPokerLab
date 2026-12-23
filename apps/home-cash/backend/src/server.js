const path = require("node:path");
require("dotenv").config(process.env.APP_ENV_FILE ? { path: process.env.APP_ENV_FILE } : {});
const { createBaseApp, startServer, frontendDirectory } = require("@river-poker-lab/platform");
const { homeCashRoutes } = require("./routes");
const { HomeCashGame } = require("./store");

function createApp({ homeCashStore, auth, frontendDir = null, databaseReady } = {}) {
  const local = process.env.LOCAL_DATA_ENABLED === "true";
  return createBaseApp({
    auth, frontendDir, databaseReady: local ? () => true : databaseReady,
    routes: (app) => app.use("/api/home-cash", local ? (_req, res) => res.status(403).json({ success: false, error: "Data is stored only in your browser." }) : homeCashRoutes(homeCashStore)),
  });
}

if (require.main === module) {
  const app = createApp({ frontendDir: frontendDirectory(path.resolve(__dirname, "../../frontend/dist")) });
  startServer(app, { models: [HomeCashGame], skipDatabase: process.env.LOCAL_DATA_ENABLED === "true" });
}

module.exports = { createApp };
