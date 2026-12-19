// Standard raise-first-in (RFI) opening ranges for ~100 BB cash-style play. These are widely used
// baselines written by hand, not solver output: they are the starting point users then adjust.
const { expandRangeClasses, ALL_CLASSES } = require("../engine/rangeParser");

const TABLES = Object.freeze({
  "6max": {
    label: "6-max",
    positions: [
      { id: "utg", label: "UTG", range: "44+, A9s+, A5s-A3s, K9s+, QTs+, JTs, T9s, 98s, ATo+, KJo+" },
      { id: "hj", label: "HJ", range: "22+, A2s+, K9s+, Q9s+, J9s+, T9s, 98s, 87s, 76s, ATo+, KJo+, QJo" },
      { id: "co", label: "CO", range: "22+, A2s+, K6s+, Q8s+, J8s+, T8s+, 97s+, 86s+, 75s+, 65s, 54s, A9o+, KTo+, QTo+, JTo" },
      { id: "btn", label: "BTN", range: "22+, A2s+, K2s+, Q4s+, J6s+, T6s+, 96s+, 85s+, 74s+, 64s+, 53s+, 43s, A2o+, K8o+, Q9o+, J9o+, T9o, 98o, 87o" },
      { id: "sb", label: "SB", range: "22+, A2s+, K3s+, Q6s+, J7s+, T7s+, 97s+, 86s+, 76s, 65s, 54s, A2o+, K9o+, Q9o+, J9o+, T9o" },
    ],
  },
  "9max": {
    label: "9-max",
    positions: [
      { id: "utg", label: "UTG", range: "66+, ATs+, A5s-A4s, KTs+, QJs, JTs, AJo+, KQo" },
      { id: "utg1", label: "UTG+1", range: "55+, A9s+, A5s-A4s, KTs+, QTs+, JTs, T9s, ATo+, KQo" },
      { id: "mp", label: "MP", range: "44+, A8s+, A5s-A3s, K9s+, QTs+, J9s+, T9s, 98s, ATo+, KJo+" },
      { id: "lj", label: "LJ", range: "33+, A7s+, A5s-A2s, K9s+, Q9s+, J9s+, T9s, 98s, 87s, ATo+, KJo+, QJo" },
      { id: "hj", label: "HJ", range: "22+, A4s+, K8s+, Q9s+, J9s+, T8s+, 98s, 87s, 76s, ATo+, KTo+, QJo" },
      { id: "co", label: "CO", range: "22+, A2s+, K6s+, Q8s+, J8s+, T8s+, 97s+, 86s+, 75s+, 65s, 54s, A9o+, KTo+, QTo+, JTo" },
      { id: "btn", label: "BTN", range: "22+, A2s+, K2s+, Q4s+, J6s+, T6s+, 96s+, 85s+, 74s+, 64s+, 53s+, 43s, A2o+, K8o+, Q9o+, J9o+, T9o, 98o, 87o" },
      { id: "sb", label: "SB", range: "22+, A2s+, K3s+, Q6s+, J7s+, T7s+, 97s+, 86s+, 76s, 65s, 54s, A2o+, K9o+, Q9o+, J9o+, T9o" },
    ],
  },
});

function expand(range) {
  return Object.fromEntries(expandRangeClasses(range).map((hand) => [hand, 1]));
}

const defaults = Object.fromEntries(Object.entries(TABLES).map(([size, table]) => [size, {
  label: table.label,
  positions: table.positions.map(({ id, label }) => ({ id, label })),
  ranges: Object.fromEntries(table.positions.map(({ id, range }) => [id, expand(range)])),
}]));

module.exports = { defaults, HAND_LABELS: new Set(ALL_CLASSES) };
