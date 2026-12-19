const mongoose = require("mongoose");

// Interest list for the free calculator. Only an email, when it was added and which page it came from.
const schema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, maxlength: 254 },
    source: { type: String, maxlength: 40, default: "calculator" },
    createdAt: { type: Date, default: Date.now },
  },
  { collection: "waitlist", versionKey: false },
);
module.exports = mongoose.models.WaitlistEntry || mongoose.model("WaitlistEntry", schema);
