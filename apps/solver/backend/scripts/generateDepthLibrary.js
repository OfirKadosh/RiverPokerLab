// Builds src/data/headsUpDepth.json: chip-EV heads-up Nash ranges for every effective stack
// from 2 to 30 BB, without ante and with a 12.5% BB ante per player.
const { writeFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { solveHeadsUp } = require("../src/preflop/headsUp");

const BB = 100, SB = 50;
// "bb" is the live-tournament big-blind ante: the big blind alone posts one extra big blind.
const antes = [{ id: "none", ante: 0, bigBlindAnte: 0 }, { id: "eighth", ante: 12, bigBlindAnte: 0 }, { id: "bb", ante: 0, bigBlindAnte: BB }];
// ONLY=bb recomputes just those ante types and keeps the rest of the existing file.
const only = process.env.ONLY ? process.env.ONLY.split(",") : antes.map(({ id }) => id);
const existing = (() => { try { return require("../src/data/headsUpDepth.json"); } catch { return null; } })();
const out = { version: "heads-up-depth-v2", bigBlind: BB, smallBlind: SB, depths: [], antes, hands: existing?.hands ?? null, entries: {} };
for (let depth = 2; depth <= 30; depth++) out.depths.push(depth);
for (const { id, ante, bigBlindAnte } of antes) {
  if (!only.includes(id) && existing?.entries[id]) { out.entries[id] = existing.entries[id]; continue; }
  out.entries[id] = {};
  for (const depth of out.depths) {
    if (depth * BB <= ante + bigBlindAnte + BB) continue;   // the big blind must keep chips behind
    const s = solveHeadsUp({ stacks: [depth * BB, depth * BB], smallBlind: SB, bigBlind: BB, ante, bigBlindAnte }, { iterations: 8000 });
    out.hands ??= s.hands;
    const r = (v) => v === null ? null : Number(v.toFixed(3));
    out.entries[id][depth] = {
      push: s.push.map(r), call: s.call.map(r), pushPercent: r(s.pushPercent), callPercent: r(s.callPercent),
    };
    process.stdout.write(`${id} ${depth}bb push ${(s.pushPercent * 100).toFixed(1)} call ${(s.callPercent * 100).toFixed(1)}\n`);
  }
}
writeFileSync(resolve(__dirname, "../src/data/headsUpDepth.json"), JSON.stringify(out) + "\n");
