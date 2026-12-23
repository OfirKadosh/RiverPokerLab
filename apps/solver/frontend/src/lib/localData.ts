import type { RangeBook, RangeHands, SavedSpot } from "@river-poker-lab/core";

const prefix = "river-solver.local.v1.";
type LocalStorage = Pick<Storage, "getItem" | "setItem">;
type LocalProgress = {
  answered: number; correct: number; correctStreak: number; bestCorrectStreak: number;
  dayStreak: number; bestDayStreak: number; lastDay?: number; zone: string | null;
  receipts: Record<string, number>;
};
const emptyProgress = (): LocalProgress => ({
  answered: 0, correct: 0, correctStreak: 0, bestCorrectStreak: 0,
  dayStreak: 0, bestDayStreak: 0, zone: null, receipts: {},
});
const dayMs = 86400000;
function day(now: Date, zone: string) {
  const parts = new Intl.DateTimeFormat("en", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(now);
  const get = (name: string) => Number(parts.find(part => part.type === name)?.value);
  return Math.floor(Date.UTC(get("year"), get("month") - 1, get("day")) / dayMs);
}
function zoneName(value: unknown) {
  try { return new Intl.DateTimeFormat("en", { timeZone: typeof value === "string" ? value : "UTC" }).resolvedOptions().timeZone; }
  catch { return "UTC"; }
}
function progressView(state: LocalProgress, now: Date) {
  const { receipts: _receipts, lastDay, ...stats } = state;
  return {
    ...stats,
    dayStreak: state.zone && lastDay !== undefined && day(now, state.zone) - lastDay <= 1 ? state.dayStreak : 0,
    milestones: [
      ...(state.answered >= 10 ? ["10 answers"] : []),
      ...(state.bestCorrectStreak >= 5 ? ["5 correct in a row"] : []),
      ...(state.bestDayStreak >= 3 ? ["3 practice days in a row"] : []),
    ],
  };
}
function json(value: object, status = 200) {
  return new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json" } });
}
const fail = (error: string, status = 400) => json({ success: false, error }, status);
function body(init: RequestInit) {
  if (!init.body) return {};
  if (typeof init.body !== "string") throw Error("Expected a JSON request body.");
  return JSON.parse(init.body);
}
const validClasses = new Set<string>();
const ranks = "AKQJT98765432";
for (let i = 0; i < ranks.length; i++) for (let j = i; j < ranks.length; j++) {
  if (i === j) validClasses.add(ranks[i] + ranks[j]);
  else for (const suit of ["s", "o"]) validClasses.add(ranks[i] + ranks[j] + suit);
}
function cleanHands(value: unknown): RangeHands | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const clean: RangeHands = {};
  for (const [hand, frequency] of Object.entries(value)) {
    if (!validClasses.has(hand) || typeof frequency !== "number" || !Number.isFinite(frequency) || frequency < 0 || frequency > 1) return;
    const rounded = Math.round(frequency * 20) / 20;
    if (rounded > 0) clean[hand] = rounded;
  }
  return clean;
}

// Local storage is deliberately scoped only to the Solver origin. The compute service
// sees an unguessable browser-specific key, never the user's old shared account or storage.
export function createSolverLocalHandler({
  storage, network, clock = () => new Date(),
}: {
  storage: () => LocalStorage;
  network: (relative: string, init: RequestInit) => Promise<Response>;
  clock?: () => Date;
}) {
  let key = Array.from(crypto.getRandomValues(new Uint8Array(32)), n => n.toString(16).padStart(2, "0")).join("");
  try {
    const stored = storage().getItem(prefix + "computeKey");
    if (stored && /^[a-f0-9]{64}$/.test(stored)) key = stored;
    else storage().setItem(prefix + "computeKey", key);
  } catch {
    // A browser that blocks storage can still compute using a per-tab key.
  }
  const savedByQuestion = new Map<string, string>();
  let checked = false;
  const read = <T,>(name: string, fallback: T): T => {
    const value = storage().getItem(prefix + name);
    return value === null ? fallback : JSON.parse(value) as T;
  };
  const write = (name: string, value: unknown) => storage().setItem(prefix + name, JSON.stringify(value));
  const send = (relative: string, init: RequestInit) => {
    const headers = new Headers(init.headers);
    headers.set("X-Requested-With", "RiverPokerLab");
    headers.set("X-River-Account", key);
    return network(relative, { ...init, headers, credentials: "omit" });
  };
  async function ensureLocal() {
    if (checked) return;
    const reply = await send("/capabilities", {});
    const data = await reply.json();
    if (!reply.ok || data.localData !== true) throw Error("The local-data server is not ready. Please refresh and retry.");
    checked = true;
  }
  async function getDefaults(init: RequestInit): Promise<RangeBook["defaults"]> {
    try {
      const reply = await send("/local-range-defaults", init);
      const data = await reply.json();
      if (!reply.ok || !data.success || !data.defaults) throw Error("Opening ranges unavailable.");
      write("rangeDefaults", data.defaults);
      return data.defaults;
    } catch (error) {
      const cached = read<RangeBook["defaults"] | null>("rangeDefaults", null);
      if (cached) return cached;
      throw error;
    }
  }
  return async function localHandler(relative: string, init: RequestInit): Promise<Response | undefined> {
    const method = init.method?.toUpperCase() || "GET";
    const path = relative.split("?")[0];
    if (init.signal?.aborted) throw new DOMException("Aborted", "AbortError");
    try {
      if (path === "/spots" && method === "GET") return json({ success: true, spots: read<SavedSpot[]>("spots", []).slice(0, 20) });
      if (path === "/range-book" && method === "GET") {
        const defaults = await getDefaults(init);
        return json({ success: true, defaults, custom: read<RangeBook["custom"]>("ranges", {}) });
      }
      const range = /^\/range-book\/([a-z0-9]+)\/([a-z0-9]+)(?:-(\d+))?$/.exec(path);
      if (range && ["PUT", "DELETE"].includes(method)) {
        const [, size, position, stack] = range;
        const defaults = read<RangeBook["defaults"] | null>("rangeDefaults", null) ?? await getDefaults({});
        if (!Object.prototype.hasOwnProperty.call(defaults, size) || !defaults[size].positions.some(pos => pos.id === position) || (stack && !["50", "40", "30", "25", "20", "15", "12", "10"].includes(stack))) return fail("Unknown range selection.");
        const slot = stack ? position + "-" + stack : position;
        const custom = read<RangeBook["custom"]>("ranges", {});
        if (method === "DELETE") {
          if (custom[size]) delete custom[size][slot];
          write("ranges", custom);
          return json({ success: true });
        }
        const hands = cleanHands(body(init).hands);
        if (!hands) return fail("Invalid opening range.");
        (custom[size] ??= {})[slot] = hands;
        write("ranges", custom);
        return json({ success: true, hands });
      }
      if (path === "/calculate" && method === "POST") {
        const input = body(init);
        if (input.saveSpot === true) {
          await ensureLocal();
          // Never request a Mongo write, even if an old server receives the request.
          const reply = await send(relative, { ...init, body: JSON.stringify({ ...input, saveSpot: false, localSaveSpot: true }) });
          if (!reply.ok) return reply;
          const data = await reply.json();
          if (!data.success || !data.localSpot?._id) return fail("The calculation succeeded but could not be saved locally. Please refresh and retry.", 503);
          if (init.signal?.aborted) throw new DOMException("Aborted", "AbortError");
          const spots = read<SavedSpot[]>("spots", []);
          // Keep all saved data locally; the existing history view displays the latest 20.
          write("spots", [data.localSpot, ...spots.filter(spot => spot._id !== data.localSpot._id)]);
          const { localSpot: _localSpot, ...result } = data;
          return json(result);
        }
      }
      if (path === "/practice/progress" && method === "GET") {
        return json({ success: true, progress: progressView(read("practice", emptyProgress()), clock()) });
      }
      if (path === "/practice/spots" && method === "POST") {
        await ensureLocal();
        const input = body(init);
        const savedId = input.source === "saved" ? input.savedSpotId : input.source === "saved-variation" ? savedByQuestion.get(input.previousId) : undefined;
        if (["saved", "saved-variation"].includes(input.source)) {
          const saved = read<SavedSpot[]>("spots", []).find(spot => spot._id === savedId);
          if (!saved) return fail("Saved hand unavailable on this device.", 404);
          input.localSavedSpot = saved;
        }
        const reply = await send(relative, { ...init, body: JSON.stringify(input) });
        if (!reply.ok) return reply;
        const data = await reply.json();
        if (savedId && data.spot?.id) {
          savedByQuestion.set(data.spot.id, savedId);
          if (savedByQuestion.size > 100) savedByQuestion.delete(savedByQuestion.keys().next().value!);
        }
        return json(data, reply.status);
      }
      const answer = /^\/practice\/spots\/([a-z0-9-]+)\/answer$/.exec(path);
      if (answer && method === "POST") {
        await ensureLocal();
        const reply = await send(relative, init);
        if (!reply.ok) return reply;
        const data = await reply.json();
        if (!data.success || typeof data.result?.correct !== "boolean") return fail("Practice response unavailable.", 503);
        const now = clock();
        const state = read("practice", emptyProgress());
        const previous = progressView(state, now).milestones;
        state.receipts = Object.fromEntries(Object.entries(state.receipts).filter(([, timestamp]) => timestamp > +now - 1800000));
        if (!Object.prototype.hasOwnProperty.call(state.receipts, answer[1])) {
          const zone = state.zone ?? zoneName(body(init).timeZone);
          const currentDay = day(now, zone);
          state.zone = zone;
          state.answered++;
          if (data.result.correct) state.correct++;
          state.correctStreak = data.result.correct ? state.correctStreak + 1 : 0;
          state.bestCorrectStreak = Math.max(state.bestCorrectStreak, state.correctStreak);
          if (state.lastDay === undefined || currentDay > state.lastDay) {
            state.dayStreak = currentDay === (state.lastDay ?? -Infinity) + 1 ? state.dayStreak + 1 : 1;
            state.lastDay = currentDay;
          }
          state.bestDayStreak = Math.max(state.bestDayStreak, state.dayStreak);
          state.receipts[answer[1]] = +now;
          write("practice", state);
        }
        const progress = progressView(state, now);
        return json({ ...data, progress, unlockedMilestones: progress.milestones.filter(label => !previous.includes(label)) });
      }
      if (path.startsWith("/practice/") || path.startsWith("/range-book/") || path.startsWith("/spots/")) return fail("Unsupported local-data operation.", 404);
      // The existing compute APIs stay available, without cookies or shared job IDs.
      return await send(relative, init);
    } catch (error) {
      if (init.signal?.aborted) throw error;
      return fail(error instanceof DOMException && (error.name === "QuotaExceededError" || error.name === "SecurityError")
        ? "Browser storage is unavailable or full. Enable local storage or free space before saving."
        : error instanceof Error ? error.message : "Could not access local storage.", 503);
    }
  };
}
