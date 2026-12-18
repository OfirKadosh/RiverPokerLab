const { analyzeMultiway } = require("../engine/multiway");
const {compareTournamentTree,solveTournamentTree}=require('../engine/tournamentTree');
const { calculateSnapshot, analyzeClosingCall } = require('../engine/analysis');
const { solvePushFold } = require('../engine/pushFoldSolver');
const { analyzePushFold } = require('../engine/pushFold');
const { solveHeadsUp } = require('../preflop/headsUp');
const { calculateICM } = require('../engine/icm');
const { previewWeightedRange } = require('../engine/weightedRanges');
const { solveTurnTree, solveFlopTree } = require('../engine/turnSolver');
const { solveRiverTree } = require('../engine/riverSolver');
const { buildRiverTree } = require('../engine/riverTree');
const { ValidationError } = require('../engine/errors');
function executeTask(kind, input, hooks = {}) {
  switch (kind) {
    case 'calculate':
      return {
        analysis: calculateSnapshot(input),
        decisionAnalysis: input.includeDecisionAnalysis ? analyzeClosingCall(input) : undefined,
      };
    case 'tournamentSolve': return solveTournamentTree(input);
    case 'tournamentTree': return compareTournamentTree(input);
    case 'flopSolve': return solveFlopTree(input,hooks);
    case 'turnSolve': return solveTurnTree(input,hooks);
    case 'riverSolve': return solveRiverTree(input, hooks);
    case 'riverTree': return buildRiverTree(input);
    case 'decision': return analyzeClosingCall(input);
    case 'multiway': return analyzeMultiway(input);
    case 'pushFold': return analyzePushFold(input);
    case 'pushFoldSolve': return solvePushFold(input);
    case 'pushFoldNash': return solveHeadsUp(input, { iterations: input?.iterations });
    case 'icm': return calculateICM(input);
    case 'range': return previewWeightedRange(input, input.deadCards);
    default: throw new ValidationError('Unsupported calculation task.');
  }
}
module.exports = { executeTask };
