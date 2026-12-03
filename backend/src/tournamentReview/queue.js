const { resolve } = require("node:path");
const { Worker } = require("node:worker_threads");

function calculate(source) {
  return new Promise((finish) => {
    const worker = new Worker(resolve(__dirname, "worker.js"), {
      workerData: source,
      resourceLimits: { maxOldGenerationSizeMb: 128 },
    });
    let settled = false;
    const complete = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(deadline);
      void worker.terminate();
      finish(result);
    };
    const failed = () => complete({ error: "processing_failed" });
    const deadline = setTimeout(failed, 15_000);
    worker.once("message", complete);
    worker.once("error", failed);
    worker.once("exit", failed);
  });
}

function startTournamentReviewQueue(store) {
  let running = Promise.resolve();
  let timer;
  let stopped = false;
  async function next() {
    try {
      const job = await store.claim();
      if (job) await store.finish(job, await calculate(job.source));
    } catch {
      // A leased job is available again after its lease expires.
      console.error("Tournament review queue could not complete a work cycle.");
    } finally {
      if (!stopped) schedule();
    }
  }
  function schedule() {
    timer = setTimeout(() => { running = next(); }, 1500);
    timer.unref();
  }
  schedule();
  return async () => {
    stopped = true;
    clearTimeout(timer);
    await running;
  };
}
module.exports = { startTournamentReviewQueue, calculate };
