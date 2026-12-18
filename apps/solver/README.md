# River Solver

The poker analysis product: equity, ICM, bounded river and turn strategy solving, tournament decisions and river practice. It stands alone: its own API (`apps/solver/backend`), its own client (`apps/solver/frontend`) and its own deployable service. Accounts come from the shared platform.

```bash
npm run dev:solver        # API on :5000 (needs apps/solver/backend/.env.development)
npm run dev:solver:web    # client on :5173, proxies /api to :5000
npm run preview:solver    # every screen locally, no sign-in or database
npm test --workspace @river-poker-lab/solver-backend
```

**Tools added in stages 15–20** (merged from the `feature/15`–`feature/20` branches): Push/Fold ICM (fixed-range comparison and a sampled solver), Preflop charts (precomputed short-stack ranges for cash and tournaments), Multiway (bounded chip EV and ICM comparison for three to six players under fixed responses), Flop tree (bounded heads-up flop strategy with later streets, plus fixed-response tournament ICM on flop, turn and river), guided river lessons, practice on your own saved hands and "what if" range replacements.

**Boundaries.** The strategy solvers cover bounded heads-up Hold'em trees with one configured opening size per street and a fixed abstraction; they are not unrestricted GTO. The multiway and tournament tools evaluate fixed responses rather than solving equilibria. Omaha is equity-only. Practice progress is stored on the account document, and open practice questions are stored in MongoDB for 30 minutes (`PracticeSpot`, removed automatically), so they survive a restart. Background solver jobs stay in process memory: a running job cannot outlive its server anyway, and finished results are kept for ten minutes.

## Current capabilities

- Navigable tools: Quick Equity, Spot setup, Hand actions, Ranges, Analysis, Turn tree, River tree, Tournament, ICM calculator, Practice, History and Account.
- Registration/sign-in, email or SMS activation, remembered device sessions and private per-user saved history.
- Session state and drafts retained across navigation, with inactive panels unmounted and optional panels loaded on demand.

- Responsive visual poker table: horizontal on wide desktop screens and vertical on phones.
- Two to nine players with stable, clickable seats.
- Simple rank-and-suit cards; no image assets or complex illustrations are needed.
- A 169-cell Hold'em range matrix with weighted class/suit-specific combo notation, blocker counts, JSON import/export and observed-action frequency profiles.
- Specific-hand vs range and range vs range simulations, with global collision checks.
- A 52-card picker that fills the active card slot and advances to the next empty slot.
- Two hole cards for Hold'em and four for Omaha, with global duplicate-card blocking.
- Editable player names, separate starting/current stacks, a Hero marker, and stack depth in big blinds.
- Dealer selection, clockwise position assignment for 2–9 players, heads-up rules, and preflop/postflop order previews.
- Small/big blind posting previews, including short-stack forced all-ins, with optional explicit use of the blind pot.
- A live hand builder with turn-based Fold/Check/Call/Bet/Raise/All-in, no-limit Hold'em and pot-limit Omaha, automatic pot/chip accounting, street progression, action history, and Undo.
- A sticky desktop table with internal scrolling on short windows; mobile uses normal page flow.
- Community-card selection for preflop, flop, turn, and river.
- Auto/Exact/Monte Carlo equity: bounded exhaustive enumeration when manageable, otherwise 1,000 automatic or 5,000 manual Monte Carlo samples.
- Independent main/side-pot settlement, clockwise odd chips, and expected or final ending stacks when betting is closed.
- Hero Fold-versus-Call chip EV for calls that close all remaining betting, with Monte Carlo uncertainty intervals.
- Independent exact ICM calculator for all 2–9 remaining tournament players, with prize equity and finish probabilities.
- Outcome-weighted ICM Fold/Call analysis with saved tournament settings, outside-table stacks, elimination cash and paired sampling uncertainty.
- Split-pot equity and strict Omaha two-hole-card evaluation.
- Stale results are cleared when calculation inputs change; superseded responses are ignored.
- Saved-spot history, including player stacks, seat positions, Hero, and big blind for newly saved visual spots.
- Legacy spot loading with clearly stated defaults when table metadata is missing.
- Shared backend input validation and structured HTTP 400 responses for invalid requests.

## Scope

This version is an equity calculator and visual spot builder. It settles side-pot payouts and compares closing calls with folds, but does not solve betting strategies, compute action frequencies, or solve unrestricted multi-street strategy. An independent ICM snapshot calculator is available in any game mode. Outcome-weighted closing Fold/Call ICM comparison is available with applied Tournament settings. The hand builder records betting actions and computes provisional contribution layers. Range simulations are supported for Hold'em only, with weights applied to physical combos and joint collision conditioning. Tournament decisions show Chip EV and, with applied full-field settings and both branches closed, separate ICM prize EV. The existing backend Call EV formula and response fields remain available for backward compatibility; the new table intentionally does not present them as strategic action recommendations.

In free equity mode, starting stacks are recorded before forced blinds and current-stack fields retain the prior spot value. In the hand builder, chips behind, pot, call amount and turn are derived from starting stacks, blinds and the replayed actions. The table shows those live remaining stacks. Setup is locked during a hand. Provisional pot layers are accounting summaries; a separate payout panel evaluates entitlements once no future betting remains. Folded players cannot win equity, but their configured cards or ranges remain blockers. Hero selects the acting player for decision analysis and does not change showdown equity. Automatic equity requires a complete specific hand or an applied Hold'em range for every occupied seat. An empty hand is not treated as random; choose the explicit All hands range preset to model a random Hold'em hand.

## Use the table

1. Choose Hold'em or Omaha. Changing the game clears specific hands and ranges but preserves the board and player metadata.
2. Tap an existing player to edit the name, stack, Hero marker, and cards. In Hold'em, choose Specific hand or Range. Use the matrix or notation, then Apply range; closing the range editor without applying discards its draft.
3. Tap a vacant seat or **Add player** to add a player. Remove players in the editor, keeping at least two.
4. Choose cards in order. Used cards are dimmed and disabled. Tap a filled slot to replace it, or use **Clear selected card** to release it.
5. Tap a board slot to choose community cards. A flop needs three cards; turn and river must follow in order.
6. Equity updates after a short debounce when the card inputs are complete. **Recalculate** uses exhaustive enumeration when selected/affordable, otherwise 5,000 samples. Monte Carlo estimates can vary.
7. Under **Analysis**, **Save spot to history** recalculates with the selected method (5,000 samples for Monte Carlo) and saves the cards plus table setup. Invalid stacks, names, or big blind disable saving.
8. Load a spot from **History** to restore the table and recompute current equity. Saving a loaded spot creates a new history entry.

The **Existing call amount** disclosure preserves the original request field. It does not create a betting history or enable decision analysis.

