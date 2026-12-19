const { solveHeadsUp } = require("./headsUp");
const { solveThreeHanded } = require("./threeHanded");
const { icmEquities } = require("./icm");
const { ValidationError } = require("./errors");
const { ALL_CLASSES, HAND_CLASSES } = require("./hands");

module.exports = {
  solveHeadsUp, solveThreeHanded, icmEquities, ValidationError, ALL_CLASSES, HAND_CLASSES,
  // Precomputed equilibria by effective stack (large JSON, loaded on first use).
  get headsUpLibrary() { return require("../data/headsUpDepth.json"); },
  get threeHandedLibrary() { return require("../data/threeHandedDepth.json"); },
};
