const mongoose = require("mongoose");

// Practice progress lives on the account document of the shared `users` collection. This projection owns
// only that field, so the Solver stays independent of the identity schema and existing data is untouched.
const receipt = new mongoose.Schema({
  id: String,
  action: { type: String, enum: ["fold", "call"] },
  expiresAt: Number,
  unlockedMilestones: { type: [String], default: undefined },
}, { _id: false });

const practiceProgress = new mongoose.Schema({
  version: Number,
  zone: String,
  answered: Number,
  correct: Number,
  correctStreak: Number,
  bestCorrectStreak: Number,
  lastDay: Number,
  dayStreak: Number,
  bestDayStreak: Number,
  receipts: { type: [receipt], default: undefined },
}, { _id: false });

const schema = new mongoose.Schema(
  { practiceProgress: { type: practiceProgress, select: false } },
  { collection: "users", autoIndex: false, autoCreate: false },
);
module.exports = mongoose.models.PracticeAccount || mongoose.model("PracticeAccount", schema);
