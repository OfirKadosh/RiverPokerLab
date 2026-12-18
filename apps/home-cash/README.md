# River Home Cash

A tool for running a home cash game. It stands alone: its own API (`apps/home-cash/backend`), its own client (`apps/home-cash/frontend`) and its own deployable service. Accounts come from the shared platform.

```bash
npm run dev:home-cash       # API on :5002 (needs apps/home-cash/backend/.env.development)
npm run dev:home-cash:web   # client on :5175, proxies /api to :5002
npm run preview:home-cash   # in-memory game, no sign-in or database
npm test --workspace @river-poker-lab/home-cash-backend
```

- One resumable active game per account: name, buy-in and chips per buy-in.
- Players, buy-ins and rebuys, including custom amounts; early cash-outs.
- Closing a game checks that the chips balance, then settles fractional agorot deterministically (ties resolved by player order).
- Suggested transfers that settle the game by matching the largest debtor with the largest creditor (few payments, not guaranteed to be the minimum).
- History of closed games with a shareable results summary (Hebrew text, amounts in ILS).
- Every write carries an operation id and version, so a retried request cannot apply twice.
