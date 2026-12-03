const { createHash, randomUUID } = require("node:crypto");

const day = 24 * 60 * 60 * 1000;
const leaseMs = 60_000;
const maxAttempts = 3;
const pageSize = 30;
const fields = { _id: 1, status: 1, title: 1, handCount: 1, createdAt: 1, updatedAt: 1, error: 1 };
const release = { active: "", source: "", lease: "", availableAt: "", expiresAt: "" };

function reviewStore(collection) {
  return {
    async init() {
      await collection.createIndexes([
        { key: { owner: 1, digest: 1 }, unique: true },
        { key: { owner: 1, active: 1 }, unique: true, partialFilterExpression: { active: true } },
        { key: { owner: 1, createdAt: -1, _id: -1 } },
        { key: { active: 1, availableAt: 1 } },
        { key: { expiresAt: 1 }, expireAfterSeconds: 0 },
      ]);
    },
    async submit(owner, source) {
      const digest = createHash("sha256").update(source).digest("hex");
      const now = new Date();
      const pending = {
        source, status: "queued", updatedAt: now, availableAt: now,
        expiresAt: new Date(+now + day), active: true, attempts: 0,
      };
      const filter = { owner, digest };
      try {
        const previous = await collection.findOne(filter, { projection: fields });
        if (previous) {
          if (previous.status !== "failed" && previous.status !== "cancelled") return previous;
          const retry = await collection.findOneAndUpdate(
            { ...filter, status: { $in: ["failed", "cancelled"] } },
            { $set: pending, $unset: { error: "" } },
            { returnDocument: "after", projection: fields },
          );
          return retry ?? await collection.findOne(filter, { projection: fields });
        }
        const record = { _id: randomUUID(), owner, digest, createdAt: now, ...pending };
        await collection.insertOne(record);
        return record;
      } catch (error) {
        if (error.code !== 11000) throw error;
        const other = await collection.findOne(filter, { projection: fields });
        return other && (other.status === "queued" || other.status === "running" || other.status === "completed") ? other : null;
      }
    },
    async list(owner, before) {
      const boundary = before && await collection.findOne({ owner, _id: before }, { projection: { createdAt: 1 } });
      if (before && !boundary) return null;
      const query = boundary ? {
        owner,
        $or: [
          { createdAt: { $lt: boundary.createdAt } },
          { createdAt: boundary.createdAt, _id: { $lt: boundary._id } },
        ],
      } : { owner };
      const records = await collection.find(query, { projection: fields })
        .sort({ createdAt: -1, _id: -1 }).limit(pageSize + 1).toArray();
      const jobs = records.slice(0, pageSize);
      return { jobs, next: records.length > pageSize ? jobs[pageSize - 1]._id : undefined };
    },
    get(owner, id) {
      return collection.findOne({ owner, _id: id }, { projection: { ...fields, result: 1 } });
    },
    getCoaching(owner, id, level) {
      return collection.findOne({ owner, _id: id, status: "completed" }, {
        projection: { result: 1, [`coaching.${level}`]: 1 },
      });
    },
    async claimCoaching(owner, id, level, version, lease) {
      const field = `coaching.${level}`;
      const now = new Date();
      return (await collection.updateOne({
        owner, _id: id, status: "completed",
        $or: [
          { [`${field}.version`]: { $ne: version } },
          { [`${field}.selection`]: { $exists: false }, [`${field}.nextAttempt`]: { $lte: now } },
        ],
      }, {
        $set: { [field]: { version, lease, nextAttempt: new Date(+now + 60_000) } },
      })).modifiedCount === 1;
    },
    async saveCoaching(owner, id, level, lease, version, selection) {
      const field = `coaching.${level}`;
      await collection.updateOne(
        { owner, _id: id, status: "completed", [`${field}.lease`]: lease },
        { $set: { [field]: { version, selection } } },
      );
    },
    async cancel(owner, id) {
      const filter = { owner, _id: id };
      const job = await collection.findOneAndUpdate(
        { ...filter, active: true },
        { $set: { status: "cancelled", updatedAt: new Date() }, $unset: release },
        { returnDocument: "after", projection: fields },
      );
      return job ?? await collection.findOne(filter, { projection: fields });
    },
    async remove(owner, id) {
      return (await collection.deleteOne({ owner, _id: id })).deletedCount === 1;
    },
    async claim(now = new Date()) {
      const available = { active: true, availableAt: { $lte: now } };
      await collection.updateMany(
        { ...available, attempts: { $gte: maxAttempts } },
        { $set: { status: "failed", error: "processing_failed", updatedAt: now }, $unset: release },
      );
      return collection.findOneAndUpdate(
        { ...available, attempts: { $lt: maxAttempts } },
        {
          $set: { status: "running", lease: randomUUID(), availableAt: new Date(+now + leaseMs), updatedAt: now },
          $inc: { attempts: 1 },
        },
        { sort: { availableAt: 1 }, returnDocument: "after", projection: { _id: 1, source: 1, lease: 1 } },
      );
    },
    async finish(job, outcome) {
      const result = outcome.result;
      const summary = result ? {
        status: "completed", result,
        title: result.history.hands[0].title, handCount: result.history.hands.length,
      } : { status: "failed", error: outcome.error };
      await collection.updateOne(
        { _id: job._id, active: true, lease: job.lease },
        { $set: { ...summary, updatedAt: new Date() }, $unset: release },
      );
    },
  };
}
module.exports = { reviewStore };
