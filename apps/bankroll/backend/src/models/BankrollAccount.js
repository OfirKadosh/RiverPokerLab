const mongoose = require("mongoose");
const { CURRENCIES, KINDS, VENUES } = require("../ledger");

// The bankroll lives on the account document of the shared `users` collection. This projection owns only
// the bankroll field, so the product stays independent of the identity schema and existing data is untouched.
const entrySchema = new mongoose.Schema({
  id: String,
  kind: { type: String, enum: KINDS },
  venue: { type: String, enum: VENUES },
  date: String,
  note: String,
  amount: Number,
  buyIn: Number,
  cashOut: Number,
}, { _id: false });

const bankroll = new mongoose.Schema({
  currency: { type: String, enum: CURRENCIES },
  openingBalance: Number,
  entries: { type: [entrySchema], default: undefined },
}, { _id: false });

const schema = new mongoose.Schema(
  { bankroll: { type: bankroll, select: false } },
  { collection: "users", autoIndex: false, autoCreate: false },
);
module.exports = mongoose.models.BankrollAccount || mongoose.model("BankrollAccount", schema);
