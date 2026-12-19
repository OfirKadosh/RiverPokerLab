import { useEffect, useState } from "react";
export const PAGES = [
  { id: "home", label: "Home", description: "Choose a tool." },
  {
    id: "quick",
    label: "Quick Equity",
    description: "See how much of the pot each hand is expected to win.",
  },
  {
    id: "spot",
    label: "Spot setup",
    description: "Set the game, players, cards and starting stacks.",
  },
  {
    id: "hand",
    label: "Hand actions",
    description: "Record actions, advance streets and track the pot.",
  },
  {
    id: "ranges",
    label: "Ranges",
    description: "Edit weighted priors and observed-action frequencies.",
  },
  {
    id: "analysis",
    label: "Analysis",
    description: "Explore equity, pot payouts and Fold versus Call.",
  },
  { id: "multiway", label: "Multiway", description: "Compare postflop actions for three to six Hold’em players under fixed responses." },
  { id: "opening-ranges", label: "Opening ranges", description: "Standard raise-first-in ranges by position. Edit, save and drill your own." },
  { id: "preflop-charts", label: "Preflop charts", description: "Browse precomputed short-stack push/fold ranges for cash and tournaments." },
  { id: "nash", label: "Push/Fold Nash", description: "Exact heads-up push/fold equilibrium with chip EV or ICM prizes." },
  { id: "push-fold", label: "Push/Fold ICM", description: "Compare preflop all-in decisions under fixed opponent ranges." },
  { id: "flop", label: "Flop tree", description: "Explore heads-up flop strategy and later streets in a bounded cash game." },
  { id: "turn", label: "Turn tree", description: "Solve a bounded heads-up turn-and-river game with every legal runout." },
  { id: "river", label: "River tree", description: "Explore a restricted heads-up river betting tree and conditional payoffs." },
  {
    id: "tournament",
    label: "Tournament",
    description:
      "Configure prizes and the full remaining field for ICM decisions.",
  },
  {
    id: "icm",
    label: "ICM calculator",
    description: "Value tournament stacks independently of a hand.",
  },
  {
    id: "history",
    label: "History",
    description: "Open a saved spot and continue working.",
  },
  { id: "practice", label: "Practice", description: "Answer river decisions and compare action EV." },
  { id: "admin", label: "Admin", description: "Review verification requests and manage access." },
  {
    id: "account",
    label: "Account",
    description: "Your identity, verification and current device session.",
  },
] as const;
export type Page = (typeof PAGES)[number]["id"];
/** Pages shown in the navigation bar, in order; account and admin are reached from the top bar. */
export const NAV_PAGES = PAGES.filter((page) => page.id !== "account" && page.id !== "admin" && page.id !== "home");

function currentPage(): Page {
  const value = window.location.hash.replace(/^#\/?/, "");
  return PAGES.some((page) => page.id === value) ? (value as Page) : "home";
}
export function usePage() {
  const [page, setPage] = useState<Page>(currentPage);
  useEffect(() => {
    const sync = () => {
      const next = currentPage();
      if (window.location.hash !== `#/${next}`)
        window.history.replaceState(null, "", `#/${next}`);
      setPage(next);
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  function navigate(next: Page) {
    window.location.hash = `/${next}`;
  }
  return { page, navigate };
}

/** Home screen groups: every navigable page appears in exactly one group. */
export const HOME_GROUPS: { title: string; pages: Page[] }[] = [
  { title: "Ranges & study", pages: ["opening-ranges", "preflop-charts", "ranges", "practice"] },
  { title: "Push/fold & ICM", pages: ["nash", "push-fold", "icm", "tournament"] },
  { title: "Solvers", pages: ["flop", "turn", "river", "multiway"] },
  { title: "Hand tools", pages: ["quick", "spot", "hand", "analysis", "history"] },
];
