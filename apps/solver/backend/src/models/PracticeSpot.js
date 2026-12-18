const mongoose = require("mongoose");

// An open practice question: the graded decision stays on the server until the first answer.
// MongoDB removes it after `expiresAt`, so a restart or a sleeping server no longer loses the question.
const schema = new mongoose.Schema({
  _id: { type: String, required: true },
  owner: { type: String, required: true, index: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
  decision: { type: mongoose.Schema.Types.Mixed, required: true },
  source: String,
  savedSpotId: String,
  answered: Boolean,
}, { versionKey: false });

module.exports = mongoose.models.PracticeSpot || mongoose.model("PracticeSpot", schema);
