const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");
const { zipSync, strToU8 } = require("fflate");
const ts = require("typescript");

function load(name) {
  const source = readFileSync(join(__dirname, "../src/lib/tournamentReview", name), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  const exported = {};
  const requireModule = (module) => module === "./history" ? load("history.ts") : require(module);
  new Function("exports", "require", outputText)(exported, requireModule);
  return exported;
}

const { boardAt, handState, parseTournamentHistory, potLayers } = load("history.ts");
const { readHistoryFile } = load("file.ts");
const { buildTournamentReport } = load("report.ts");

const showdown = [
  "Poker Hand #TM2: Tournament #456, Sample $1 Hold'em No Limit - Level2(50/100(10)) - 2026/11/01 10:00:15",
  "Table '12' 8-max Seat #1 is the button",
  "Seat 1: Hero (1,000 in chips)",
  "Seat 3: Opponent (900 in chips)",
  "Hero: posts the ante 10", "Opponent: posts the ante 10",
  "Hero: posts small blind 50", "Opponent: posts big blind 100",
  "*** HOLE CARDS ***", "Dealt to Hero [Ah Ad]",
  "Hero: raises 200 to 300", "Opponent: calls 200",
  "*** FLOP *** [Ks 2d 3h]", "Opponent: checks", "Hero: checks",
  "*** TURN *** [Ks 2d 3h] [9s]", "Opponent: checks", "Hero: checks",
  "*** RIVER *** [Ks 2d 3h 9s] [Tc]", "Opponent: bets 100",
  "Hero: raises 590 to 690 and is all-in", "Opponent: calls 490 and is all-in",
  "Uncalled bet (100) returned to Hero", "Hero: shows [Ah Ad]", "Opponent: shows [Kd Qd]",
  "*** SHOWDOWN ***", "Hero collected 1,800 from pot", "*** SUMMARY ***", "Total pot 1,800 | Rake 0", "",
].join("\n");
const fold = [
  "Poker Hand #TM1: Tournament #456, Sample $1 Hold'em No Limit - Level1(25/50(5)) - 2026/11/01 09:59:45",
  "Table '12' 8-max Seat #1 is the button",
  "Seat 1: Hero (1,000 in chips)", "Seat 3: Opponent (900 in chips)",
  "Hero: posts the ante 5", "Opponent: posts the ante 5",
  "Hero: posts small blind 25", "Opponent: posts big blind 50",
  "*** HOLE CARDS ***", "Dealt to Hero [Ah Ad]", "Hero: folds",
  "Uncalled bet (25) returned to Opponent", "Opponent: shows [Kd Qd]",
  "*** SHOWDOWN ***", "Opponent collected 60 from pot", "*** SUMMARY ***", "Total pot 60 | Rake 0", "",
].join("\n");

test("Orders hands in tournament order, hides cards outside showdown and counts skipped entries", () => {
  const incomplete = showdown.replace("#TM2", "#TM3").split("*** SUMMARY ***")[0];
  const history = parseTournamentHistory([showdown, fold, showdown, incomplete].join("\n"));
  assert.deepEqual(history.hands.map(({id}) => id), ["TM1", "TM2"]);
  assert.equal(history.duplicates, 1);
  assert.equal(history.skipped, 1);
  assert(history.hands[0].players.every(({cards}) => cards === undefined));
  assert.deepEqual(history.hands[0].hero, { seat: 1, cards: ["Ah", "Ad"] });
  assert.deepEqual(history.hands[1].players.map(({cards}) => cards), [["Ah", "Ad"], ["Kd", "Qd"]]);
  assert.throws(() => parseTournamentHistory(showdown + fold.replace("#456,", "#457,")), /one tournament/);
  assert.throws(() => parseTournamentHistory(showdown + showdown.replace("collected", "won")), /conflicting/);
});

test("Replays streets, stacks and the pot after a raise and an uncalled return", () => {
  const [hand] = parseTournamentHistory(showdown).hands;
  assert.equal(handState(hand, "blinds").pot, 170);
  assert.equal(handState(hand, "preflop").pot, 620);
  assert.equal(handState(hand, "river").pot, 1800);
  assert.deepEqual([...handState(hand, "river").stacks], [[1, 100], [3, 0]]);
  assert.deepEqual(boardAt(hand, "turn"), ["Ks", "2d", "3h", "9s"]);
  assert.deepEqual(boardAt(hand, "preflop"), []);
  assert.throws(() => parseTournamentHistory(showdown.replace("Total pot 1,800", "Total pot 1,801")), /No complete/);
});

test("Reads TXT and a single root-level ZIP entry and rejects nested paths or multiple files", async () => {
  assert.equal(await readHistoryFile(new File([showdown], "export.TXT")), showdown);
  const zipped = (entries) => new File([zipSync(entries)], "export.zip");
  assert.equal(await readHistoryFile(zipped({ "export.txt": strToU8(showdown) })), showdown);
  await assert.rejects(readHistoryFile(zipped({ "folder/export.txt": strToU8(showdown) })), /exactly one TXT/);
  await assert.rejects(readHistoryFile(zipped({ "a.txt": strToU8(showdown), "b.txt": strToU8(fold) })), /exactly one TXT/);
});


test("Builds Hero preflop metrics and decision snapshots independent of file order and showdown", () => {
  const history = parseTournamentHistory(showdown + fold);
  const report = buildTournamentReport(history);
  assert.deepEqual(report, buildTournamentReport(parseTournamentHistory(fold + showdown)));
  assert.deepEqual([report.sample, report.vpip, report.pfr], [2, 1, 1]);
  assert.deepEqual(report.stackPath.map(({ stack, bigBlind }) => stack / bigBlind), [20, 10]);
  const [decision] = report.decisions;
  assert.equal(decision.handId, "TM2");
  assert.equal(decision.street, "river");
  assert.equal(decision.position, "BTN/SB");
  assert.equal(decision.pot, 720);
  assert.equal(decision.call, 100);
  assert.equal(decision.stack, 690);
  assert.equal(decision.effectiveStack, 590);
  assert.equal(decision.callEquity, 100 / 820);
  assert.deepEqual(decision.alternatives, ["fold", "call"]);
  const hand = history.hands[decision.handIndex];
  const before = handState(hand, decision.street, { stopBeforeIndex: decision.actionIndex });
  assert.equal(before.pot, decision.pot);
  assert.equal(before.stacks.get(1), decision.stack);
  const noShowdown = {
    ...history,
    hands: history.hands.map((hand) => ({
      ...hand, awards: [], players: hand.players.map(({ cards, ...player }) => player),
    })),
  };
  assert.deepEqual(report, buildTournamentReport(noShowdown));
});

test("Keeps folded chips in the pot, applies refunds and tracks side-pot eligibility", () => {
  const [hand] = parseTournamentHistory(showdown).hands;
  const third = { seat: 2, name: "Third", stack: 50 };
  const fourth = { seat: 4, name: "Fourth", stack: 300 };
  const multiway = {
    ...hand,
    players: [...hand.players, third, fourth],
    actions: {
      ...hand.actions,
      blinds: [...hand.actions.blinds, { seat: 2, kind: "ante", amount: 10 }, { seat: 4, kind: "ante", amount: 10 }],
      preflop: [...hand.actions.preflop, { seat: 2, kind: "call", amount: 40, allIn: true }, { seat: 4, kind: "fold" }],
    },
  };
  const final = handState(multiway, "river");
  assert.equal(final.pot, 1860);
  assert.deepEqual(potLayers(final), [
    { amount: 160, seats: [1, 2, 3] },
    { amount: 1700, seats: [1, 3] },
  ]);
});
