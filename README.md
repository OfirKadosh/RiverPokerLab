# River Poker Lab

Three independent poker products in one repository, sharing one account system:

| Product | What it is | Folder |
| --- | --- | --- |
| **River Solver** | Equity, ICM, bounded river and turn strategy solving, tournament decisions, river practice | [`apps/solver`](apps/solver/README.md) |
| **River Bankroll** | Private bankroll ledger with results, balances and charts | [`apps/bankroll`](apps/bankroll/README.md) |
| **River Home Cash** | Run a home cash game: buy-ins, rebuys, cash-outs, settlement and who pays whom | [`apps/home-cash`](apps/home-cash/README.md) |

Each product has its own API, its own browser client and its own Render service. They can be developed, tested, built and deployed on their own. One account (the same MongoDB `users` collection) works in all three. The code and interface are in English.

## Structure

```text
apps/
  solver/     backend/ (Express + CPU worker)   frontend/ (React + Vite)
  bankroll/   backend/                          frontend/
  home-cash/  backend/                          frontend/
packages/
  platform/   accounts, sessions, verification, admin provisioning, HTTP shell, preview + dev helpers (Node)
  web-kit/    sign-in, account and admin screens, API adapter, loading feedback, base styles (React)
  core/       portable DTOs, request builders, API client and job lifecycle
docs/         deployment, accounts, roadmap, and docs/history (stage-by-stage delivery notes)
```

Products depend only on the shared packages, never on each other. Product data stays in the product: the bankroll and the practice progress are fields of the account document that a small projection model in each product reads and writes, and home-cash games and saved solver spots have their own collections.

## Requirements

Node.js 22 or 24 and npm. A MongoDB connection (Atlas is fine) for accounts and data; the tests and the local previews need none.

## Commands (from the repository root)

```bash
npm ci                      # installs every workspace
npm test                    # all test suites
npm run build               # type-check core and build the three clients
npm run release:check       # tests + build

npm run preview:solver      # any product's screens locally, no sign-in, no database
npm run preview:bankroll
npm run preview:home-cash

npm run dev:solver          # API (then dev:solver:web for the client); same pattern for bankroll and home-cash
npm run start:solver        # production start of one product's API (also serves its built client)
npm run admin:create -- --production   # one-time private admin account (see docs/ADMIN_AND_UI_PREVIEW.md)
```

Development servers refuse to start without `apps/<product>/backend/.env.development` (copy it from `.env.development.example`) and always use the isolated `river_poker_lab_dev` database. Default ports: Solver 5000 (client 5173), Bankroll 5001 (5174), Home Cash 5002 (5175).

## Deployment

`render.yaml` defines three free web services, one per product, with automatic deploys off. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). Note that the live Solver service must have its build and start commands updated before the next deploy.

## More

- [docs/ACCOUNTS_AND_VERIFICATION.md](docs/ACCOUNTS_AND_VERIFICATION.md): registration, verification, sessions, manual activation.
- [docs/ROADMAP.md](docs/ROADMAP.md): history and plans.
- [docs/history](docs/history/README.md): earlier delivery notes.
