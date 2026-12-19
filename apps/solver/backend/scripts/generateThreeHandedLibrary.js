// Builds src/data/threeHandedDepth.json: chip-EV three-handed equilibria with equal stacks of
// 3-25 BB, without ante and with a 12.5% BB ante per player. Jobs run on worker threads.
const { Worker, isMainThread, parentPort } = require("node:worker_threads");
const { writeFileSync } = require("node:fs");
const { resolve } = require("node:path");

const BB = 100, SB = 50;
const SAMPLES = Number(process.env.SAMPLES ?? 3000000), ITERATIONS = Number(process.env.ITERATIONS ?? 500);
// "bb" is the live-tournament big-blind ante: the big blind alone posts one extra big blind.
const antes = [{ id: "none", ante: 0, bigBlindAnte: 0 }, { id: "eighth", ante: 12, bigBlindAnte: 0 }, { id: "bb", ante: 0, bigBlindAnte: BB }];
// ONLY=bb recomputes just those ante types and keeps the rest of the existing file.
const only = process.env.ONLY ? process.env.ONLY.split(",") : antes.map(({ id }) => id);
const existing = (() => { try { return require("../src/data/threeHandedDepth.json"); } catch { return null; } })();
const depths = Array.from({ length: 23 }, (_, i) => i + 3);

if (isMainThread) {
  const jobs = antes.filter(({ id }) => only.includes(id) || !existing?.entries[id])
    .flatMap(({ id, ante, bigBlindAnte }) => depths.map((depth) => ({ id, ante, bigBlindAnte, depth })));
  const out = { version: "three-handed-depth-v2", bigBlind: BB, smallBlind: SB, samples: SAMPLES, iterations: ITERATIONS,
    depths, antes, hands: existing?.hands ?? null, contexts: existing?.contexts ?? null,
    entries: Object.fromEntries(antes.map(({ id }) => [id, only.includes(id) ? {} : existing?.entries[id] ?? {}])) };
  let next = 0, done = 0;
  for (let t = 0; t < 4; t++) {
    const worker = new Worker(__filename);
    const feed = () => next < jobs.length ? worker.postMessage(jobs[next++]) : worker.terminate();
    worker.on("message", ({ job, result }) => {
      out.hands ??= result.hands; out.contexts ??= result.contexts.map((c) => c.id);
      out.entries[job.id][job.depth] = {
        percent: result.contexts.map((c) => Number(c.percent.toFixed(4))),
        frequencies: result.contexts.map((c) => c.frequencies.map((v) => v === null ? null : Number(v.toFixed(3)))),
        exploitability: Number(result.exploitability.relativeToPool.toFixed(6)),
      };
      console.log(`${++done}/${jobs.length} ${job.id} ${job.depth}bb btn ${(result.contexts[0].percent * 100).toFixed(1)}% sb ${(result.contexts[1].percent * 100).toFixed(1)}%`);
      if (done === jobs.length) writeFileSync(resolve(__dirname, "../src/data/threeHandedDepth.json"), JSON.stringify(out) + "\n");
      feed();
    });
    feed();
  }
} else {
  const { solveThreeHanded } = require("../src/preflop/threeHanded");
  parentPort.on("message", (job) => {
    const result = solveThreeHanded({ stacks: [job.depth * BB, job.depth * BB, job.depth * BB], smallBlind: SB, bigBlind: BB, ante: job.ante, bigBlindAnte: job.bigBlindAnte },
      { samples: SAMPLES, iterations: ITERATIONS });
    parentPort.postMessage({ job, result });
  });
}
