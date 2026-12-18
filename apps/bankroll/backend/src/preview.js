const { createPreviewShell } = require("@river-poker-lab/platform");
const { createApp } = require("./server");

const sampleLedger = () => ({
  currency: "ILS", openingBalance: 100000,
  entries: [
    { id: "preview-cash", kind: "cash", venue: "online", date: "2026-10-31", buyIn: 20000, cashOut: 27500, note: "Cash session" },
    { id: "preview-tournament", kind: "tournament", venue: "live", date: "2026-10-30", buyIn: 12000, cashOut: 0, note: "Two entries" },
    { id: "preview-deposit", kind: "deposit", date: "2026-10-29", amount: 50000, note: "" },
  ],
});

// Read-only sample ledger: the preview never writes.
function createPreviewApp(env = process.env) {
  return createPreviewShell({
    env,
    permit: (req) => req.method === "GET" && ["/api/auth/me", "/api/auth/config", "/api/bankroll"].includes(req.path),
    build: (auth) => createApp({ bankrollStore: { get: sampleLedger }, auth }),
  });
}

module.exports = { createPreviewApp };
