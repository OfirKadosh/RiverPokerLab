const { parentPort, workerData } = require("node:worker_threads");
const { parseTournamentHistory } = require("@river-poker-lab/core/tournament-review/history");
const { buildTournamentReport } = require("@river-poker-lab/core/tournament-review/report");

function run(source) {
  let history;
  try {
    history = parseTournamentHistory(source);
  } catch {
    return { error: "invalid_history" };
  }
  const result = { history, report: buildTournamentReport(history) };
  if (Buffer.byteLength(JSON.stringify(result)) > 8 * 1024 * 1024) return { error: "result_too_large" };
  return { result };
}

parentPort.postMessage(run(workerData));
