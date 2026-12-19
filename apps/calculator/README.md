# River Calculator

Free, static calculator and landing page. No account, no server-side compute.

- **Ranges**: precomputed heads-up and 3-handed push/fold equilibria by stack depth (`@river-poker-lab/preflop`).
- **Custom spot**: the exact heads-up solver (ICM, bounties, big-blind ante) runs in a web worker in the browser.
- **ICM calculator**: Malmuth-Harville in the browser.
- **Waitlist**: the only network call. `POST /api/waitlist` on the Solver API (public, JSON only, consent required,
  per-IP rate limit, duplicates indistinguishable). Entries are stored in the `waitlist` collection;
  `npm run waitlist:export` prints them as CSV.

## Develop

`npm run dev:calculator` (proxies `/api` to the Solver backend on port 5000).

## Deploy (zero server cost)

Any static host works: build with `npm --workspace @river-poker-lab/calculator-frontend run build` and publish
`apps/calculator/frontend/dist`. `render.yaml` defines the `river-calculator` static site. Set
`VITE_WAITLIST_URL` (e.g. `https://<solver-host>/api/waitlist`) at build time and add the site's exact origin to the
Solver's `APP_ORIGINS`. Without the Solver API the page still works; only the waitlist form needs it.
