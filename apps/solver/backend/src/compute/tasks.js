const { analyzeMultiway } = require("../engine/multiway");
const {compareTournamentTree,solveTournamentTree}=require('../engine/tournamentTree');
const { calculateSnapshot, analyzeClosingCall } = require('../engine/analysis');
const { solvePushFold } = require('../engine/pushFoldSolver');
const { analyzePushFold } = require('../engine/pushFold');
const { solveHeadsUp } = require('../preflop/headsUp');
const { solveThreeHanded } = require('../preflop/threeHanded');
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
    case 'pushFoldThree': {
      const { samples = 800000, iterations = 300 } = input ?? {};
      // Interactive solves must fit the worker time budget; larger runs belong to the offline scripts.
      if (!(samples <= 1500000 && iterations <= 500)) throw new ValidationError('Use at most 1,500,000 samples and 500 iterations.');
      return solveThreeHanded(input, { samples, iterations });
    }
    case 'icm': return calculateICM(input);
    case 'range': return previewWeightedRange(input, input.deadCards);
    default: throw new ValidationError('Unsupported calculation task.');
  }
}
module.exports = { executeTask };
