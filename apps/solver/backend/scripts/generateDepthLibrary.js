// Builds src/data/headsUpDepth.json: chip-EV heads-up Nash ranges for every effective stack
// from 2 to 30 BB, without ante and with a 12.5% BB ante per player.
const { writeFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { solveHeadsUp } = require("../src/preflop/headsUp");

const BB = 100, SB = 50;
const antes = [{ id: "none", ante: 0 }, { id: "eighth", ante: 12 }];
const out = { version: "heads-up-depth-v1", bigBlind: BB, smallBlind: SB, depths: [], antes: antes.map(({ id, ante }) => ({ id, ante })), hands: null, entries: {} };
for (let depth = 2; depth <= 30; depth++) out.depths.push(depth);
for (const { id, ante } of antes) {
  out.entries[id] = {};
  for (const depth of out.depths) {
    const s = solveHeadsUp({ stacks: [depth * BB, depth * BB], smallBlind: SB, bigBlind: BB, ante }, { iterations: 8000 });
    out.hands ??= s.hands;
    const r = (v) => v === null ? null : Number(v.toFixed(3));
    out.entries[id][depth] = {
      push: s.push.map(r), call: s.call.map(r), pushPercent: r(s.pushPercent), callPercent: r(s.callPercent),
    };
    process.stdout.write(`${id} ${depth}bb push ${(s.pushPercent * 100).toFixed(1)} call ${(s.callPercent * 100).toFixed(1)}\n`);
  }
}
writeFileSync(resolve(__dirname, "../src/data/headsUpDepth.json"), JSON.stringify(out) + "\n");
