// Starts a product's server against the isolated development database; never falls back to a live .env.
const path = require("node:path");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const dotenv = require("dotenv");

function runDevelopmentServer(backendRoot, { database = "river_poker_lab_dev" } = {}) {
  const file = path.join(backendRoot, ".env.development");
  if (!fs.existsSync(file)) {
    console.error("Create .env.development from .env.development.example first. Development never falls back to the live .env.");
    process.exitCode = 1;
    return;
  }
  const values = dotenv.parse(fs.readFileSync(file));
  const env = { ...process.env, ...values, NODE_ENV: "development", APP_ENV_FILE: file, APP_DATABASE_NAME: database };
  console.info(`Development database: ${database}. Production database selection is overridden.`);
  const child = spawn(process.execPath, ["src/server.js"], { cwd: backendRoot, env, stdio: "inherit" });
  child.on("exit", (code) => { process.exitCode = code ?? 1; });
  child.on("error", () => { console.error("Cannot start the development server."); process.exitCode = 1; });
  process.once("SIGTERM", () => child.kill("SIGTERM"));
}

module.exports = { runDevelopmentServer };
