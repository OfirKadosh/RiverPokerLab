// Builds src/data/preflopEquity.json: 169x169 all-in equity between starting-hand classes
// (card removal included). Hero uses one canonical combo per class; by suit symmetry, averaging
// over every non-conflicting villain combo gives the class-vs-class value.
const { Worker, isMainThread, parentPort, workerData } = require("node:worker_threads");
const { writeFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { HAND_CLASSES } = require("../src/engine/pushFold");
const { evaluate7 } = require("../src/preflop/fastEval");

const BOARDS = Number(process.env.BOARDS ?? 3000);
const THREADS = 4;

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

function rowFor(i) {
  const random = rng(7919 * (i + 1));
  const hero = HAND_CLASSES[i].combos[0];
  const out = new Float64Array(HAND_COUNT), pairs = new Float64Array(HAND_COUNT);
  const deck = new Int8Array(52);
  for (let j = i; j < HAND_COUNT; j++) {
    let total = 0, count = 0;
    for (const villain of HAND_CLASSES[j].combos) {
      if (villain.some((c) => hero.includes(c))) continue;
      count++;
      const rest = [];
      for (let c = 0; c < 52; c++) if (c !== hero[0] && c !== hero[1] && c !== villain[0] && c !== villain[1]) rest.push(c);
      let score = 0;
      for (let b = 0; b < BOARDS; b++) {
        for (let k = 0; k < 5; k++) {
          const pick = k + Math.floor(random() * (rest.length - k));
          const tmp = rest[k]; rest[k] = rest[pick]; rest[pick] = tmp;
        }
        const a = evaluate7(hero[0], hero[1], rest[0], rest[1], rest[2], rest[3], rest[4]);
        const v = evaluate7(villain[0], villain[1], rest[0], rest[1], rest[2], rest[3], rest[4]);
        score += a > v ? 1 : a === v ? 0.5 : 0;
      }
      total += score / BOARDS;
    }
    out[j] = count ? total / count : 0.5;
    // Exact count of conflict-free combo pairs for the class pair (symmetric).
    let pairCount = 0;
    for (const a of HAND_CLASSES[i].combos) for (const b of HAND_CLASSES[j].combos) {
      if (!a.some((c) => b.includes(c))) pairCount++;
    }
    pairs[j] = pairCount;
  }
  return { i, out, pairs };
}
const HAND_COUNT = HAND_CLASSES.length;

if (isMainThread) {
  const rows = [];
  let next = 0, done = 0;
  const started = Date.now();
  const finish = () => {
    const equity = Array.from({ length: HAND_COUNT }, () => new Array(HAND_COUNT).fill(0.5));
    const weights = Array.from({ length: HAND_COUNT }, () => new Array(HAND_COUNT).fill(0));
    for (const { i, out, pairs } of rows) {
      for (let j = i; j < HAND_COUNT; j++) {
        equity[i][j] = out[j]; equity[j][i] = 1 - out[j];
        weights[i][j] = weights[j][i] = pairs[j];
      }
    }
    const round = (v) => Number(v.toFixed(5));
    const file = resolve(__dirname, "../src/data/preflopEquity.json");
    writeFileSync(file, JSON.stringify({
      version: "preflop-equity-v1", boardsPerComboPair: BOARDS,
      hands: HAND_CLASSES.map(({ label }) => label),
      equity: equity.map((row) => row.map(round)), weights,
    }) + "\n");
    console.log(`done in ${((Date.now() - started) / 1000).toFixed(0)}s`);
  };
  for (let t = 0; t < THREADS; t++) {
    const worker = new Worker(__filename, { workerData: { t } });
    const feed = () => {
      if (next >= HAND_COUNT) { worker.terminate(); return; }
      worker.postMessage(next++);
    };
    worker.on("message", (row) => {
      rows.push(row); done++;
      if (done % 20 === 0) console.log(`${done}/${HAND_COUNT}`);
      if (done === HAND_COUNT) finish();
      feed();
    });
    feed();
  }
} else {
  parentPort.on("message", (i) => parentPort.postMessage(rowFor(i)));
}
