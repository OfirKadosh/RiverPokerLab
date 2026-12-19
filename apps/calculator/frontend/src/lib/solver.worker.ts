import { solveHeadsUp } from "@river-poker-lab/preflop/src/headsUp";

// Runs the exact heads-up solver off the main thread so the page stays responsive.
self.onmessage = (event: MessageEvent<{ id: number; input: unknown }>) => {
  const { id, input } = event.data;
  try {
    self.postMessage({ id, ok: true, solution: solveHeadsUp(input) });
  } catch (error) {
    self.postMessage({ id, ok: false, error: (error as Error).message });
  }
};
