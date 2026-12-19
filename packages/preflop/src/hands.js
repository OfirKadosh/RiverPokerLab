// The 169 starting-hand classes in a fixed order (AA, AKs, AQs, ... then KK ...). The bundled data files
// index into this order, so it must never change. Cards are numbers rank*4+suit (ranks 2..A, suits s h d c).
const RANKS = [..."23456789TJQKA"];
const SUITS = ["s", "h", "d", "c"];
const DESC = [...RANKS].reverse();

const ALL_CLASSES = DESC.flatMap((r1, row) =>
  DESC.map((r2, col) => row === col ? r1 + r2 : row < col ? r1 + r2 + "s" : r2 + r1 + "o"));

const card = (rank, suit) => RANKS.indexOf(rank) * 4 + suit;

function combosForClass(hand) {
  const [a, b] = hand;
  const combos = [];
  for (let i = 0; i < SUITS.length; i++) {
    for (let j = 0; j < SUITS.length; j++) {
      if (a === b ? i >= j : hand[2] === "s" ? i !== j : i === j) continue;
      combos.push([card(a, i), card(b, j)]);
    }
  }
  return combos;
}

const HAND_CLASSES = ALL_CLASSES.map((label) => ({ label, combos: combosForClass(label) }));

module.exports = { ALL_CLASSES, HAND_CLASSES, combosForClass };
