// Same validation and summaries as the server, but private to this browser.
const { BankrollError, entry, entryId, settings, summarize, MAX_ENTRIES } = require("../../../backend/src/ledger");
const KEY = "river:bankroll:local:v1";
const response = (data, status = 200) => Response.json(data, { status });

function createLocalBankrollHandler(storage) {
  return async (relative, init = {}) => {
    const path = relative.split("?")[0];
    if (!path.startsWith("/bankroll")) return undefined;
    try {
      const method = init.method || "GET";
      const raw = storage.getItem(KEY);
      let ledger = raw ? JSON.parse(raw) : null;
      if (method === "GET" && path === "/bankroll") return response({ success: true, bankroll: summarize(ledger) });
      const body = JSON.parse(init.body || "{}");
      if (method === "PUT" && path === "/bankroll") {
        const config = settings(body);
        if (ledger && ledger.currency !== config.currency) throw new BankrollError(409, "The currency cannot be changed after setup.");
        ledger = { ...config, entries: ledger?.entries ?? [] };
      } else if (method === "POST" && path === "/bankroll/entries") {
        if (!ledger) throw new BankrollError(409, "Set up the bankroll first.");
        const item = entry(body, body.id);
        const existing = ledger.entries.find((row) => row.id === item.id);
        if (existing) {
          if (!Object.keys(item).every((key) => existing[key] === item[key])) throw new BankrollError(409, "This entry ID has already been used.");
        } else {
          if (ledger.entries.length >= MAX_ENTRIES) throw new BankrollError(409, "The ledger is full.");
          ledger.entries.unshift(item);
        }
      } else if (/^\/bankroll\/entries\/[^/]+$/.test(path) && ["PUT", "DELETE"].includes(method)) {
        const id = entryId(path.split("/").at(-1));
        const index = ledger?.entries.findIndex((item) => item.id === id) ?? -1;
        if (index < 0) throw new BankrollError(404, "Entry not found.");
        if (method === "PUT") ledger.entries[index] = entry(body, id);
        else ledger.entries.splice(index, 1);
      } else return response({ success: false, error: "Not found." }, 404);
      storage.setItem(KEY, JSON.stringify(ledger));
      return response({ success: true, bankroll: summarize(ledger) });
    } catch (error) {
      return response({ success: false, error: error instanceof BankrollError ? error.message : "Browser storage is unavailable. Your change was not saved." }, error instanceof BankrollError ? error.status : 503);
    }
  };
}
module.exports = { createLocalBankrollHandler };
