const path = require("node:path");
require("dotenv").config(process.env.APP_ENV_FILE ? { path: process.env.APP_ENV_FILE } : {});
const { createBaseApp, startServer, frontendDirectory } = require("@river-poker-lab/platform");
const { homeCashRoutes } = require("./routes");
const { HomeCashGame } = require("./store");

function createApp({ homeCashStore, auth, frontendDir = null, databaseReady } = {}) {
  return createBaseApp({
    auth, frontendDir, databaseReady,
    routes: (app) => app.use("/api/home-cash", homeCashRoutes(homeCashStore)),
  });
}

if (require.main === module) {
  const app = createApp({ frontendDir: frontendDirectory(path.resolve(__dirname, "../../frontend/dist")) });
  startServer(app, { models: [HomeCashGame] });
}

module.exports = { createApp };
