// The user's saved opening ranges. Two stores share one contract:
//   get(owner)                         -> { [tableSize]: { [position]: { [hand]: frequency } } }
//   save(owner, size, position, hands) -> stores one customised position
//   reset(owner, size, position)       -> removes the customisation (back to the standard range)
const { defaults, HAND_LABELS } = require("./defaults");

class RangeError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

// Ranges are kept per effective stack. 100 BB uses the bare position id; other depths append "-<stack>".
const STACKS = [100, 50, 40, 30, 25, 20, 15, 12, 10];

function locate(size, slot) {
  if (!Object.hasOwn(defaults, size)) throw new RangeError(400, "Unknown table size.");
  const match = /^([a-z0-9]+?)(?:-(\d{2,3}))?$/.exec(String(slot));
  const stack = match?.[2] === undefined ? 100 : Number(match[2]);
  if (!match || !STACKS.includes(stack) || (match[2] !== undefined && stack === 100))
    throw new RangeError(400, "Unknown stack size.");
  if (!defaults[size].positions.some(({ id }) => id === match[1])) throw new RangeError(400, "Unknown position.");
}

// Frequencies are multiples of 5%; zero entries are dropped so a fold-everything range is stored as {}.
function cleanHands(hands) {
  if (!hands || typeof hands !== "object" || Array.isArray(hands)) throw new RangeError(400, "Send the range as an object of hands.");
  const entries = Object.entries(hands);
  if (entries.length > HAND_LABELS.size) throw new RangeError(400, "Too many hands.");
  const clean = {};
  for (const [hand, value] of entries) {
    if (!HAND_LABELS.has(hand)) throw new RangeError(400, `Unknown hand ${hand.slice(0, 8)}.`);
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1)
      throw new RangeError(400, "Frequencies must be numbers from 0 to 1.");
    const rounded = Math.round(value * 20) / 20;
    if (rounded > 0) clean[hand] = rounded;
  }
  return clean;
}

function memoryRangeBook() {
  const books = new Map();
  return {
    async get(owner) { return structuredClone(books.get(owner) ?? {}); },
    async save(owner, size, position, hands) {
      const book = books.get(owner) ?? {};
      (book[size] ??= {})[position] = hands;
      books.set(owner, book);
    },
    async reset(owner, size, position) {
      const book = books.get(owner);
      if (book?.[size]) delete book[size][position];
    },
  };
}

function mongoRangeBook({ model = require("../models/RangeAccount") } = {}) {
  return {
    async get(owner) {
      const row = await model.findById(owner).select("+rangeBook").lean();
      return row?.rangeBook ?? {};
    },
    async save(owner, size, position, hands) {
      await model.updateOne({ _id: owner }, { $set: { [`rangeBook.${size}.${position}`]: hands } }, { timestamps: false });
    },
    async reset(owner, size, position) {
      await model.updateOne({ _id: owner }, { $unset: { [`rangeBook.${size}.${position}`]: "" } }, { timestamps: false });
    },
  };
}

module.exports = { STACKS, RangeError, locate, cleanHands, memoryRangeBook, mongoRangeBook };
