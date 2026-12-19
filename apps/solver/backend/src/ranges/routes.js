const express = require("express");
const { defaults } = require("./defaults");
const { RangeError, locate, cleanHands, mongoRangeBook } = require("./book");

function rangeBookRoutes(book = mongoRangeBook()) {
  const router = express.Router();
  const fail = (res, error, fallback) => {
    if (error instanceof RangeError) return res.status(error.status).json({ success: false, error: error.message });
    res.status(503).json({ success: false, error: fallback });
  };

  router.get("/", async (req, res) => {
    try {
      res.json({ success: true, defaults, custom: await book.get(req.user.id) });
    } catch (error) {
      fail(res, error, "Your ranges are temporarily unavailable.");
    }
  });

  router.put("/:size/:position", async (req, res) => {
    try {
      const { size, position } = req.params;
      locate(size, position);
      const hands = cleanHands(req.body?.hands);
      await book.save(req.user.id, size, position, hands);
      res.json({ success: true, hands });
    } catch (error) {
      fail(res, error, "Could not save your range. Try again.");
    }
  });

  router.delete("/:size/:position", async (req, res) => {
    try {
      const { size, position } = req.params;
      locate(size, position);
      await book.reset(req.user.id, size, position);
      res.json({ success: true });
    } catch (error) {
      fail(res, error, "Could not reset your range. Try again.");
    }
  });
  return router;
}

module.exports = { rangeBookRoutes };
