// Prints the waitlist as CSV (email,source,createdAt). Needs MONGO_URI (and APP_DATABASE_NAME if used).
require("dotenv").config();
const mongoose = require("mongoose");
const Entry = require("../src/models/WaitlistEntry");

(async () => {
  await mongoose.connect(process.env.MONGO_URI, process.env.APP_DATABASE_NAME ? { dbName: process.env.APP_DATABASE_NAME } : {});
  const rows = await Entry.find().sort({ createdAt: 1 }).lean();
  console.log("email,source,createdAt");
  for (const { email, source, createdAt } of rows) console.log(`${email},${source},${new Date(createdAt).toISOString()}`);
  await mongoose.disconnect();
})().catch((error) => { console.error(error.message); process.exit(1); });
