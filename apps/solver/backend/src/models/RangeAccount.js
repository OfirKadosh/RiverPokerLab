const mongoose = require("mongoose");

// A user's customised opening ranges live on their account document in the shared `users` collection:
// rangeBook.<tableSize>.<position> = { <hand class>: raise frequency }. Only customised positions exist.
const schema = new mongoose.Schema(
  { rangeBook: { type: mongoose.Schema.Types.Mixed, select: false } },
  { collection: "users", autoIndex: false, autoCreate: false, minimize: false },
);
module.exports = mongoose.models.RangeAccount || mongoose.model("RangeAccount", schema);
