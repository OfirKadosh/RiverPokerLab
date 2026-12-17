const express = require("express");
const path = require("node:path");
const fs = require("node:fs");
// A product passes the absolute path of its own built client; the platform never guesses one.
function frontendDirectory(directory, env = process.env) {
  if (env.SERVE_FRONTEND !== "true") return null;
  const resolved = path.resolve(directory);
  if (!fs.existsSync(path.join(resolved, "index.html")))
    throw Error("Frontend build missing. Build this product's client first (npm run build).");
  return resolved;
}
function serveFrontend(app, directory) {
  app.use("/api", (req, res) =>
    res.status(404).json({ success: false, error: "API endpoint not found." }),
  );
  if (directory) {
    app.use(express.static(directory, { dotfiles: "deny", index: "index.html" }));
  }
}
module.exports = { frontendDirectory, serveFrontend };
