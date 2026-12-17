const { createPreviewShell } = require("@river-poker-lab/platform");
const { createApp } = require("./server");
const { memoryHomeCashStore } = require("./store");

const id = "[0-9a-f-]{36}";
// An in-memory game: nothing is saved and every restart starts empty.
function createPreviewApp(env = process.env) {
  return createPreviewShell({
    env,
    permit: (req) =>
      (["GET", "POST"].includes(req.method) && req.path === "/api/home-cash") ||
      (req.method === "GET" && new RegExp(`^/api/home-cash/history(?:/${id})?$`).test(req.path)) ||
      (req.method === "POST" && new RegExp(`^/api/home-cash/${id}/actions$`).test(req.path)) ||
      (req.method === "GET" && ["/api/auth/me", "/api/auth/config"].includes(req.path)),
    build: (auth) => createApp({ homeCashStore: memoryHomeCashStore(), auth }),
  });
}

module.exports = { createPreviewApp };
