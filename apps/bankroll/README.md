# River Bankroll

A private poker bankroll tracker. It stands alone: its own API (`apps/bankroll/backend`), its own client (`apps/bankroll/frontend`) and its own deployable service. Accounts come from the shared platform.

```bash
npm run dev:bankroll       # API on :5001 (needs apps/bankroll/backend/.env.development)
npm run dev:bankroll:web   # client on :5174, proxies /api to :5001
npm run preview:bankroll   # read-only sample ledger, no sign-in or database
npm test --workspace @river-poker-lab/bankroll-backend
```

- One currency per bankroll (ILS, USD, EUR or GBP), amounts stored in integer minor units, up to 2,000 entries, an opening balance that can be corrected.
- Entries: cash sessions, tournaments, deposits and withdrawals. Online or live venue is optional for poker results.
- Balance = opening balance + net transfers + poker profit. Transfers never count as poker profit.
- Dashboard: inclusive date, game and venue filters, period results, daily closing-balance chart, newest-first ledger with load more, edit and delete.
- Idempotent writes: a retried request cannot double-count an entry.

The bankroll is stored in the `bankroll` field of the shared `users` collection (`src/models/BankrollAccount.js` is a projection that owns only that field).
