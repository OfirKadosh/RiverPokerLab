// Same game engine as the backend; all games and idempotency records stay on this device.
const { GameError, uuid, createGame, applyCommand, publicGame } = require("../../../backend/src/game-core.cjs");
const KEY = "river:home-cash:local:v1";
const OWNER = "browser-local";
const PAGE_SIZE = 20;
const response = (data, status = 200) => Response.json(data, { status });
// Game creation and operation identity need deterministic equality, not encryption.
const fingerprintOf = JSON.stringify;
const descending = (first, second) => second.updatedAt - first.updatedAt || second._id.localeCompare(first._id);

function createLocalHomeCashHandler(storage) {
  return async (relative, init = {}) => {
    const url = new URL(relative, "https://local.invalid");
    const path = url.pathname;
    if (!path.startsWith("/home-cash")) return undefined;
    try {
      const method = init.method || "GET";
      const raw = storage.getItem(KEY);
      const games = raw ? JSON.parse(raw).map(game => ({...game, updatedAt: new Date(game.updatedAt), createdAt: new Date(game.createdAt)})) : [];
      const sorted = games.slice().sort(descending);
      const latest = status => sorted.find(game => game.status === status);
      const closed = sorted.filter(game => game.status === "closed");
      const save = () => storage.setItem(KEY, JSON.stringify(games));
      if (method === "GET" && path === "/home-cash") return response({success: true, active: publicGame(latest("active")), recent: publicGame(latest("closed"))});
      if (method === "GET" && path === "/home-cash/history") {
        const before = url.searchParams.get("before");
        let rows = closed;
        if (before !== null) {
          const [date, _id, extra] = before.split("|");
          const updatedAt = new Date(date);
          if (extra !== undefined || !uuid.test(_id) || !Number.isFinite(+updatedAt) || updatedAt.toISOString() !== date) throw new GameError(400, "Invalid history cursor.");
          rows = closed.filter(game => descending(game, { _id, updatedAt }) > 0);
        }
        const page = rows.slice(0, PAGE_SIZE);
        const last = page.at(-1);
        return response({success: true, games: page.map(game => ({id:game._id,name:game.name,closedAt:game.updatedAt,collected:game.settlement.collected})), next: rows.length > PAGE_SIZE ? `${last.updatedAt.toISOString()}|${last._id}` : null});
      }
      if (method === "GET" && path.startsWith("/home-cash/history/")) {
        const id = path.split("/").at(-1);
        const game = closed.find(row => row._id === id);
        if (!game) throw new GameError(404, "Game not found.");
        return response({success:true, game:{id:game._id,name:game.name,closedAt:game.updatedAt,settlement:game.settlement}});
      }
      if (method === "POST" && path === "/home-cash") {
        const game = createGame(OWNER, JSON.parse(init.body || "{}"), new Date(), fingerprintOf);
        const existing = games.find(row => row._id === game._id);
        if (existing && existing.openingFingerprint === game.openingFingerprint) return response({success:true, game:publicGame(existing)});
        if (existing || latest("active")) throw new GameError(409, "A game is already open, or this game ID has been used. Reload your game.");
        games.push(game); save();
        return response({success:true, game:publicGame(game)}, 201);
      }
      if (method === "POST" && /^\/home-cash\/[^/]+\/actions$/.test(path)) {
        const id = path.split("/")[2];
        const index = games.findIndex(row => row._id === id);
        if (index < 0) throw new GameError(404, "Game not found.");
        const game = games[index];
        const next = applyCommand(game, JSON.parse(init.body || "{}"), new Date(), fingerprintOf);
        if (next !== game) { games[index] = next; save(); }
        return response({success:true,game:publicGame(next)});
      }
      return response({success:false,error:"Not found."},404);
    } catch (error) {
      return response({success:false,error:error instanceof GameError ? error.message : "Browser storage is unavailable. Your change was not saved."},error instanceof GameError ? error.status : 503);
    }
  };
}
module.exports = { createLocalHomeCashHandler };
