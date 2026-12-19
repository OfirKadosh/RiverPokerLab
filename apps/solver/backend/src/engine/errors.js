// One ValidationError class for the whole solver, shared with the preflop package so HTTP handlers can rely on instanceof.
module.exports = require("@river-poker-lab/preflop/src/errors");
