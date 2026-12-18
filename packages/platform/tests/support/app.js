// A minimal product used only to exercise the shared platform shell: every /api route is
// authenticated by the platform, and these stubs stand in for product endpoints.
const { createBaseApp } = require("../../src/server-kit");
function createApp(options = {}) {
  return createBaseApp({
    ...options,
    routes(app) {
      app.get("/api/spots", (req, res) => res.json({ success: true, spots: [] }));
      app.get("/api/capabilities", (req, res) => res.json({ success: true }));
      app.post("/api/icm", (req, res) => res.json({ success: true }));
    },
  });
}
module.exports = { createApp };
