const path = require("node:path");
require("dotenv").config(process.env.APP_ENV_FILE ? { path: process.env.APP_ENV_FILE } : {});
const { createBaseApp, startServer, frontendDirectory } = require("@river-poker-lab/platform");
const { bankrollRoutes } = require("./routes");

function createApp({ bankrollStore, auth, frontendDir = null, databaseReady } = {}) {
  return createBaseApp({
    auth, frontendDir, databaseReady,
    routes: (app) => app.use("/api/bankroll", bankrollRoutes(bankrollStore)),
  });
}

if (require.main === module) {
  const app = createApp({ frontendDir: frontendDirectory(path.resolve(__dirname, "../../frontend/dist")) });
  startServer(app);
}

module.exports = { createApp };
