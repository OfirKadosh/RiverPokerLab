let worker: Worker | undefined;
let counter = 0;

/** Solves a heads-up spot in a web worker; a newer call cancels the one still running. */
export function solveInBrowser<T = any>(input: unknown): Promise<T> {
  worker?.terminate();
  worker = new Worker(new URL("./solver.worker.ts", import.meta.url), { type: "module" });
  const mine = worker, id = ++counter;
  return new Promise((resolve, reject) => {
    mine.onmessage = (event: MessageEvent<{ id: number; ok: boolean; solution?: T; error?: string }>) => {
      if (event.data.id !== id) return;
      mine.terminate();
      event.data.ok ? resolve(event.data.solution as T) : reject(new Error(event.data.error));
    };
    mine.onerror = () => reject(new Error("The calculation could not run in this browser."));
    mine.postMessage({ id, input });
  });
}
