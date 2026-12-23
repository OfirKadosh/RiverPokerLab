// Open practice questions. Two implementations share one contract:
//   create(spot)            store a new question ({ id, owner, expiresAt (ms), decision, source, savedSpotId })
//   find(owner, id)         the owner's unexpired question, or undefined
//   markAnswered(owner, id) remember that the question has been answered
const perOwnerLimit = 50;

function memoryPracticeSpots({ now = Date.now, limit = 2000 } = {}) {
  const spots = new Map();
  return {
    async create(spot) {
      while (spots.size) {
        const [oldId, oldest] = spots.entries().next().value;
        if (spots.size < limit && oldest.expiresAt > now()) break;
        spots.delete(oldId);
      }
      spots.set(spot.id, { ...spot });
    },
    async find(owner, id) {
      const spot = spots.get(id);
      if (spot?.owner === owner && spot.expiresAt > now()) return spot;
    },
    async markAnswered(owner, id, selected) {
      const spot = spots.get(id);
      if (spot?.owner === owner) { spot.answered = true; spot.selected ??= selected; }
    },
  };
}

function mongoPracticeSpots({ model = require("../models/PracticeSpot"), now = Date.now } = {}) {
  const view = (row) => row && {
    id: row._id, owner: row.owner, expiresAt: row.expiresAt.getTime(), decision: row.decision,
    source: row.source, savedSpotId: row.savedSpotId, answered: row.answered === true,
  };
  return {
    async create({ id, owner, expiresAt, decision, source, savedSpotId }) {
      // Bound what one account can keep open; the oldest questions go first.
      const open = await model.find({ owner }).sort({ expiresAt: -1 }).skip(perOwnerLimit - 1).select({ _id: 1 }).lean();
      if (open.length) await model.deleteMany({ _id: { $in: open.map((row) => row._id) } });
      await model.create({ _id: id, owner, expiresAt: new Date(expiresAt), decision, source, savedSpotId });
    },
    async find(owner, id) {
      return view(await model.findOne({ _id: id, owner, expiresAt: { $gt: new Date(now()) } }).lean());
    },
    async markAnswered(owner, id) {
      await model.updateOne({ _id: id, owner }, { $set: { answered: true } });
    },
  };
}

module.exports = { memoryPracticeSpots, mongoPracticeSpots, perOwnerLimit };
