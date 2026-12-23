const path = require("node:path");
const { createHash } = require("node:crypto");
require("dotenv").config(process.env.APP_ENV_FILE ? { path: process.env.APP_ENV_FILE } : {});

const {capabilities}=require("./capabilities");
const { preflopCatalog, getPreflopChart } = require("./preflopCatalog");
const Spot = require("./models/Spot");
const { practiceRoutes } = require("./practice/routes");
const { rangeBookRoutes } = require("./ranges/routes");
const { defaults: rangeDefaults } = require("./ranges/defaults");
const { memoryPracticeSpots } = require("./practice/spotStore");
const { waitlistRoutes } = require("./waitlist/waitlist");
const {
  ValidationError,
  validateCalculateInput,
} = require("./engine/validation");
const { replayBetting } = require("./engine/betting");
const { validateTableState } = require("./engine/tableState");
const {
  calculationSettings,
  ledgerConfig,
} = require("./engine/analysis");

const { validateTournament } = require("./engine/tournament");

const { createBaseApp, startServer, frontendDirectory } = require("@river-poker-lab/platform");
const { computeForRequest, ComputeError, pool } = require("./compute/pool");
const { SolverJobs, JobError } = require("./compute/solverJobs");
function createApp({ practiceProgress, practiceSpots, rangeBook, waitlist, auth, frontendDir = null, databaseReady, compute = computeForRequest, jobs = new SolverJobs({pool}), localData = process.env.LOCAL_DATA_ENABLED === "true" } = {}) {
  return createBaseApp({ auth, frontendDir, databaseReady,
  publicRoutes(app) { app.use("/api/waitlist", waitlistRoutes(waitlist)); },
  routes(app, { auth }) {
  if (localData) {
    // No persisted user records or shared guest identity are available in this mode.
    // Compute endpoints still use short-lived, isolated in-process jobs/questions.
    app.use("/api", (req, res, next) => {
      const key = req.get("X-River-Account");
      if (/^[a-f0-9]{64}$/.test(key || "")) {
        req.user = { ...req.user, id: createHash("sha256").update(key).digest("hex") };
      } else if (/^\/(?:practice|river-jobs)(?:\/|$)/i.test(req.path)) {
        return res.status(400).json({ success: false, error: "A local browser key is required." });
      }
      next();
    });
    app.get("/api/local-range-defaults", (req, res) => res.json({ success: true, defaults: rangeDefaults }));
    app.use("/api/range-book", (req, res) => res.status(403).json({ success: false, error: "Your custom ranges are stored in this browser." }));
    app.use("/api/practice", practiceRoutes(compute, undefined, undefined, memoryPracticeSpots(), { localData: true }));
  } else {
    app.use("/api/range-book", rangeBookRoutes(rangeBook));
    app.use("/api/practice", practiceRoutes(compute, practiceProgress, undefined, practiceSpots));
  }

  app.get("/api/capabilities",(req,res)=>res.json({success:true,capabilities:capabilities(auth.preview===true), localData}));

  app.get("/api/preflop-charts", (req, res) => {
    res.json({ success: true, ...preflopCatalog() });
  });

  app.get("/api/push-fold/library", (req, res) => {
    res.set("Cache-Control", "public, max-age=3600");
    res.json({ success: true, library: require("@river-poker-lab/preflop").headsUpLibrary });
  });

  app.get("/api/push-fold/library-three", (req, res) => {
    res.set("Cache-Control", "public, max-age=3600");
    res.json({ success: true, library: require("@river-poker-lab/preflop").threeHandedLibrary });
  });

  app.get("/api/preflop-charts/:id", (req, res) => {
    const chart = getPreflopChart(req.params.id);
    if (!chart) return res.status(404).json({ success: false, error: "Preflop chart not found." });
    res.json({ success: true, chart });
  });

  const pushFoldRoute = (task) => async (req, res) => {
    try {
      const analysis = await compute(req, res, task, req.body);
      if (!res.destroyed) res.json({ success: true, analysis });
    } catch (error) {
      if (res.destroyed) return;
      if (error instanceof ComputeError) res.set("Retry-After", "1");
      const status = error instanceof ValidationError ? 400 : error instanceof ComputeError ? error.status : 500;
      res.status(status).json({ success: false, error: status === 500 ? "Push/Fold analysis failed." : error.message });
    }
  };
  app.post("/api/multiway", async (req, res) => {
    try {
      const analysis = await compute(req, res, "multiway", req.body);
      if (!res.destroyed) res.json({ success: true, analysis });
    } catch (error) {
      if (res.destroyed) return;
      if (error instanceof ComputeError) res.set("Retry-After", "1");
      const status = error instanceof ValidationError ? 400 : error instanceof ComputeError ? error.status : 500;
      res.status(status).json({ success: false, error: status === 500 ? "Multiway analysis failed." : error.message });
    }
  });

  app.post("/api/push-fold", pushFoldRoute("pushFold"));
  app.post("/api/push-fold/solve", pushFoldRoute("pushFoldSolve"));
  app.post("/api/push-fold/nash", pushFoldRoute("pushFoldNash"));
  app.post("/api/push-fold/three", pushFoldRoute("pushFoldThree"));

  const tournamentTreeRoute=task=>async(req,res)=>{
    try{const analysis=await compute(req,res,task,req.body);if(!res.destroyed)res.json({success:true,analysis});}
    catch(error){if(res.destroyed)return;if(error instanceof ComputeError)res.set("Retry-After","1");res.status(error instanceof ValidationError?400:error instanceof ComputeError?error.status:500).json({success:false,error:error instanceof ValidationError||error instanceof ComputeError?error.message:"Cannot compare tournament actions."});}
  };
  app.post("/api/tournament-tree",tournamentTreeRoute("tournamentTree"));
  app.post("/api/tournament-tree/solve",tournamentTreeRoute("tournamentSolve"));

  function jobFailure(res,error){
    const status=error instanceof ValidationError?400:error instanceof JobError?error.status:500;
    if(status===503)res.set("Retry-After","1");
    res.status(status).json({success:false,error:status===500?"Cannot access the calculation service.":error.message});
  }
  app.post("/api/river-jobs",(req,res)=>{
    try{res.status(202).json({success:true,job:jobs.create(req.user.id,req.body?.input,req.body?.requestId)});}
    catch(error){jobFailure(res,error);}
  });
  app.get("/api/river-jobs",(req,res)=>{
    try{res.json({success:true,jobs:jobs.list(req.user.id)});}catch(error){jobFailure(res,error);}
  });
  app.get("/api/river-jobs/:id",(req,res)=>{
    try{res.json({success:true,job:jobs.get(req.user.id,req.params.id)});}catch(error){jobFailure(res,error);}
  });
  app.delete("/api/river-jobs/:id",(req,res)=>{
    try{res.json({success:true,job:jobs.cancel(req.user.id,req.params.id)});}catch(error){jobFailure(res,error);}
  });

  // Restricted stage-10 river tree; expensive enumeration stays in the CPU worker.
  app.post("/api/river-tree", async (req, res) => {
    try {
      const tree = await compute(req, res, "riverTree", req.body);
      if (!res.destroyed) res.json({ success: true, tree });
    } catch (error) {
      if (res.destroyed) return;
      if (error instanceof ComputeError) res.set("Retry-After", "1");
      res.status(error instanceof ValidationError ? 400 : error instanceof ComputeError ? error.status : 500)
        .json({ success: false, error: error.message });
    }
  });

  app.post("/api/river-solve", async (req, res) => {
    try {
      const solution = await compute(req, res, "riverSolve", req.body);
      if (!res.destroyed) res.json({ success: true, solution });
    } catch (error) {
      if (res.destroyed) return;
      if (error instanceof ComputeError) res.set("Retry-After", "1");
      res.status(error instanceof ValidationError ? 400 : error instanceof ComputeError ? error.status : 500)
        .json({ success: false, error: error.message });
    }
  });

  // Independent tournament valuation; no cards, betting history or database required.
  app.post("/api/icm", async (req, res) => {
    try {
      res.json({ success: true, ...await compute(req, res, "icm", req.body) });
    } catch (error) {
      if (res.destroyed) return;
      if (error instanceof ComputeError) res.set("Retry-After", "1");
      res
        .status(error instanceof ValidationError ? 400 : error instanceof ComputeError ? error.status : 500)
        .json({ success: false, error: error.message });
    }
  });

  // 1. Calculate Equity, EV, and optionally save spot (with validation & gameMode)
  app.post("/api/calculate", async (req, res) => {
    try {
      const {
        players,
        board,
        gameType,
        gameMode,
        iterations,
        potSize,
        callAmount,
        saveSpot,
      } = validateCalculateInput(req.body);
      const tableState = validateTableState(
        req.body.tableState,
        players,
        gameType,
        board,
      );

      const tournament = validateTournament(
        req.body.tournament,
        tableState,
        gameMode,
      );

      let bettingState;
      if (tableState?.betting) {
        bettingState = replayBetting(
          {
            seats: tableState.seats.map((seat) => ({
              id: seat.id,
              startingStack: seat.startingStack,
            })),
            dealerSeatId: tableState.handSetup.dealerSeatId,
            smallBlind: tableState.handSetup.smallBlind,
            bigBlind: tableState.bigBlind,
            gameType,
          },
          tableState.betting.actions,
          board.length,
        );
        if (
          potSize !== bettingState.pot ||
          callAmount !== (bettingState.legal?.toCall || 0)
        )
          throw new ValidationError(
            "Pot and call amount must agree with the replayed betting ledger.",
          );
      }
      const settings = calculationSettings(req.body);
      if (
        req.body.includeDecisionAnalysis !== undefined &&
        typeof req.body.includeDecisionAnalysis !== "boolean"
      )
        throw new ValidationError("includeDecisionAnalysis must be a boolean.");
      const { analysis, decisionAnalysis } = await compute(req, res, "calculate", {
        players, board, gameType, gameMode, iterations, tableState, settings,
        bettingState, tournament, includeDecisionAnalysis: req.body.includeDecisionAnalysis,
      });
      if (res.destroyed) return;
      const { results, rangeStats, sampling, proposals } = analysis;
      const hasRanges = players.some((player) => !Array.isArray(player));
      const playerInputs = players.map((player) =>
        Array.isArray(player) ? { type: "hand", cards: player } : player,
      );

      // חישוב EV בהתאם לסוג המשחק
      const evResults = results.map((resItem) => {
        const eq = resItem.equity / 100;
        let ev = 0;

        if (gameMode === "cash") {
          ev = eq * (potSize + callAmount) - callAmount;
        } else {
          ev = eq * (potSize + callAmount) - callAmount;
        }

        let decision = "Fold";
        if (ev > 0) decision = callAmount === 0 ? "Check / Bet" : "Call";

        return {
          playerIndex: resItem.playerIndex,
          ev: Number(ev.toFixed(2)),
          decision,
        };
      });

      let savedSpotId = null;
      let localSpot;
      if (saveSpot || (localData && req.body.localSaveSpot === true)) {
        const newSpot = new Spot({
          ...(localData ? {} : { ownerId: req.user.id }),
          gameType,
          gameMode,
          players: players.map((player) =>
            Array.isArray(player) ? player : [],
          ),
          ...(hasRanges ? { playerInputs } : {}),
          board,
          potSize,
          callAmount,
          results,
          evResults,
          tableState,
          calculationMethod: settings.method,
          chipUnit: settings.chipUnit,
          payoutSummary: analysis.payoutSummary,
          decisionAnalysis,
          tournament,
        });
        if (localData) {
          localSpot = newSpot.toObject();
          savedSpotId = newSpot._id;
        } else {
          const saved = await newSpot.save();
          savedSpotId = saved._id;
        }
      }

      res.json({
        success: true,
        gameType,
        gameMode,
        iterations,
        ...analysis,
        ...(decisionAnalysis ? { decisionAnalysis } : {}),
        ...(tournament ? { tournament } : {}),
        results,
        rangeStats,
        ...(bettingState ? { bettingState } : {}),
        sampling,
        ...(proposals !== undefined ? { proposals } : {}),
        evResults,
        savedSpotId,
        ...(localSpot ? { localSpot } : {}),
      });
    } catch (err) {
      if (res.destroyed) return;
      if (err instanceof ComputeError) res.set("Retry-After", "1");
      res
        .status(err instanceof ValidationError ? 400 : err instanceof ComputeError ? err.status : 500)
        .json({ success: false, error: err.message });
    }
  });

  // Explicit analysis endpoint: unsupported strategic spots return an explanatory scope result.
  app.post("/api/analyze-decision", async (req, res) => {
    try {
      const input = validateCalculateInput(req.body);
      const settings = calculationSettings(req.body);
      const tableState = validateTableState(
        req.body.tableState,
        input.players,
        input.gameType,
        input.board,
      );
      const tournament = validateTournament(
        req.body.tournament,
        tableState,
        input.gameMode,
      );
      const bettingState = tableState?.betting
        ? replayBetting(
            ledgerConfig(tableState, input.gameType),
            tableState.betting.actions,
            input.board.length,
          )
        : undefined;
      if (
        bettingState &&
        (input.potSize !== bettingState.pot ||
          input.callAmount !== (bettingState.legal?.toCall || 0))
      )
        throw new ValidationError(
          "Pot and call amount must agree with the replayed betting ledger.",
        );
      res.json({
        success: true,
        analysis: await compute(req, res, "decision", {
          ...input,
          tableState,
          settings,
          bettingState,
          tournament,
        }),
      });
    } catch (error) {
      if (res.destroyed) return;
      if (error instanceof ComputeError) res.set("Retry-After", "1");
      res
        .status(error instanceof ValidationError ? 400 : error instanceof ComputeError ? error.status : 500)
        .json({ success: false, error: error.message });
    }
  });

  // Parse with the same authoritative grammar used by the simulation.
  app.post("/api/ranges/preview", async (req, res) => {
    try {
      if (!req.body || typeof req.body !== "object" || Array.isArray(req.body))
        throw new ValidationError("Request body must be an object.");
      res.json({
        success: true,
        ...await compute(req, res, "range", req.body),
      });
    } catch (err) {
      if (res.destroyed) return;
      if (err instanceof ComputeError) res.set("Retry-After", "1");
      res
        .status(err instanceof ValidationError ? 400 : err instanceof ComputeError ? err.status : 500)
        .json({ success: false, error: err.message });
    }
  });

  // 2. Get saved spots history
  app.get("/api/spots", async (req, res) => {
    if (localData) return res.status(403).json({ success: false, error: "History is stored in this browser." });
    try {
      const spots = await Spot.find({ ownerId: req.user.id })
        .sort({ createdAt: -1 })
        .limit(20);
      res.json({ success: true, spots });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  } });
}
const app = createApp({ frontendDir: require.main === module ? frontendDirectory(path.resolve(__dirname, "../../frontend/dist")) : null });
// Importing the app for tests must not connect to the production database.
if (require.main === module) startServer(app, { models: [Spot, require("./models/PracticeSpot"), require("./models/WaitlistEntry")], onStop: () => pool.close() });

module.exports = app;
module.exports.createApp = createApp;
