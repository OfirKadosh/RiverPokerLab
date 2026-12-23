const { createHash } = require("node:crypto");
const core = require("./game-core.cjs");
const fingerprintOf = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
module.exports = {
  ...core,
  createGame: (ownerId, input, now) => core.createGame(ownerId, input, now, fingerprintOf),
  applyCommand: (game, input, now) => core.applyCommand(game, input, now, fingerprintOf),
};
