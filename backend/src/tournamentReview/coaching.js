const { createHash, randomUUID } = require("node:crypto");
const { MongoAuthStore } = require("../auth/store");

const LEVELS = ["basic", "intermediate", "advanced"];
const SECTIONS = ["strength", "review", "drill"];
const PROMPT_VERSION = 1;
const MODEL = "gpt-6.1-terra";
const MAX_INPUT_BYTES = 7500;
const MAX_OUTPUT_TOKENS = 200;
const PROVIDER_URL = "https://api.openai.com/v1/responses";

const COPY = {
  fold: [
    "הקיפול שמר את הצ׳יפים שעדיין היו מאחור. חזור לרגע שבו בחרת בו ובדוק מה שינה את ההחלטה.",
    "השווה את מחיר הקול לחלק מהערימה שהיית מסכן. בדוק אם הטווח שאתה מייחס ליריב מצדיק המשך.",
    "בדוק אם ההחלטה נשארת זהה מול שני טווחי הימור שונים. השתמש רק במידע שהיה זמין לפני הקיפול.",
  ],
  aggression: [
    "בדוח מופיע ספוט שבו יזמת הימור או העלאה. בדוק אילו ידיים היית רוצה שימשיכו מולך.",
    "בדוק מאילו ידיים חלשות יותר אתה מצפה לקבל קול ומאילו ידיים חזקות יותר אתה מצפה לקבל פולד.",
    "בנה שני תרחישי תגובה, אחד מול טווח המשך צר ואחד מול טווח רחב. בדוק אילו ידיים עשויות לשנות את בחירת הסייזינג.",
  ],
  odds: [
    "בדוק כמה צ׳יפים צריך להוסיף כדי להמשיך וכמה כבר בקופה.",
    "השווה את האקוויטי המשוער מול טווח היריב לסף האיזון המחושב מהקופה הנוכחית.",
    "בדוק את סף האיזון בשני טווחי יריב אפשריים. כשנותרו פעולות בהמשך, הבא בחשבון גם כמה מהאקוויטי תוכל לממש.",
  ],
  stack: [
    "לפני ההחלטה, בדוק כמה צ׳יפים נשארו לך וכמה היריב יכול להשוות.",
    "השווה את הערימה האפקטיבית לקופה ובדוק כמה מרווח נשאר להימורים ברחובות הבאים.",
    "בדוק אם שינוי בטווח ההמשך של היריב משנה את בחירת הסייזינג ביחס לערימה האפקטיבית. אם יש שחקן נוסף ביד, בדוק מי יכול להשוות בכל תרחיש.",
  ],
  multiway: [
    "בדוק מי עדיין ביד ומי יכול להמשיך לשחק אחרי הפעולה שלך.",
    "פרק את הספוט לפי היריבים שעוד יכולים להגיב ובדוק מי יכול להשוות סכום נוסף.",
    "השווה תרחיש שבו יריב אחד ממשיך לתרחיש שבו כמה ממשיכים. בדוק בנפרד מי זכאי לקופה הראשית ולכל קופה צדדית אם תיווצר.",
  ],
  alternatives: [
    "עצור לפני הפעולה שלך וחשוב איזו חלופה נוספת הייתה זמינה.",
    "בחר שתי חלופות חוקיות. רשום מה היית צריך להניח על תגובת היריב כדי להעדיף כל אחת.",
    "בדוק אילו הנחות על טווח ותגובה משנות את הבחירה בין שתי החלופות. אם חסרים נתוני פרסים או ערימות שדה, שמור את ההשוואה ברמת הצ׳יפים.",
  ],
  observed: [
    "השתמש בקלפים, בעמדה ובקופה שמופיעים לפני הפעולה כדי לשחזר את ההחלטה.",
    "חזור לפעולה עם נתוני הקופה והערימות שהיו זמינים באותו רגע וסמן הנחה אחת על טווח היריב.",
    "שחזר את נקודת ההחלטה ובדוק איזו הנחת טווח או תגובה דורשת הכי הרבה מידע נוסף.",
  ],
};
const STATIC_STRENGTH = "מדדי הדוח מתבססים על הידיים שנקלטו. אפשר לחזור לידיים מהמדגם כדי לראות אילו פעולות נכללו.";
const STATIC_REVIEW = "בדוק אם מספיק ידיים נקלטו כדי לזהות מגמה. בהיסטוריה חלקית אפשר להשוות ידיים בודדות מול המציג.";
const STATIC_DRILL = "בחר יד במציג ועצור לפני הפעולה הראשונה שלך. נסח את ההחלטה שהיית שוקל מהמידע שהיה זמין לך באותו רגע.";

function coachingContext(result, level) {
  const { sample, vpip, pfr, decisions } = result.report;
  const menus = Object.fromEntries(SECTIONS.map((section) => [section, []]));
  const spots = [];
  const add = (section, slot, topic) => menus[section].push({ id: `${section}-${slot}-${topic}`, slot, topic });
  for (const [index, decision] of decisions.slice(0, 6).entries()) {
    const { street, position, action, alternatives, stack, effectiveStack, pot, call, callEquity, opponents } = decision;
    const slot = index + 1;
    const bigBlind = result.history.hands[decision.handIndex].bigBlind;
    const bb = (value) => Math.round(value / bigBlind * 100) / 100;
    spots.push({
      slot, street, position, action: action.kind, alternatives, potBB: bb(pot), callBB: bb(call),
      stackBB: bb(stack), effectiveStackBB: bb(effectiveStack),
      callThresholdPct: callEquity === null ? null : Math.round(callEquity * 10000) / 100,
      opponents: opponents.length, allIn: action.allIn === true,
    });
    if (action.kind === "fold" && call > 0) add("strength", slot, "fold");
    if (["raise", "bet"].includes(action.kind)) add("strength", slot, "aggression");
    if (callEquity !== null && call > 0) add("review", slot, "odds");
    if (opponents.length > 1) add("review", slot, "multiway");
    if (effectiveStack > 0) add("review", slot, "stack");
    if (alternatives.length) add("drill", slot, "alternatives");
    add("drill", slot, "observed");
  }
  for (const section of SECTIONS) if (!menus[section].length) add(section, null, "observed");
  return { level, metrics: { sample, vpip, pfr }, spots, menus };
}

function fallback(context) {
  const order = {
    basic: ["stack", "odds", "multiway"],
    intermediate: ["odds", "multiway", "stack"],
    advanced: ["multiway", "odds", "stack"],
  }[context.level];
  const review = order.map((topic) => context.menus.review.find((item) => item.topic === topic)).find(Boolean)
    ?? context.menus.review[0];
  const drill = context.menus.drill.find((item) => item.topic === "alternatives" && item.slot !== review.slot)
    ?? context.menus.drill[0];
  return { strength: context.menus.strength[0].id, review: review.id, drill: drill.id };
}

function validSelection(selection, context) {
  return selection && Object.keys(selection).length === SECTIONS.length &&
    SECTIONS.every((section) => context.menus[section].some(({ id }) => id === selection[section]));
}

function guidance(context, selection, source) {
  const depth = LEVELS.indexOf(context.level);
  const notes = SECTIONS.map((section) => {
    const item = context.menus[section].find(({ id }) => id === selection[section]);
    let text = COPY[item.topic][depth];
    if (item.slot === null) text = { strength: STATIC_STRENGTH, review: STATIC_REVIEW, drill: STATIC_DRILL }[section];
    return { section, decisionIndex: item.slot === null ? null : item.slot - 1, text };
  });
  return { source, notes };
}

function openAiCoaching({ env = process.env, transport = globalThis.fetch, now = Date.now } = {}) {
  if (env.RPL_ULTRA_AI_ENABLED !== "true" || !env.OPENAI_API_KEY?.trim()) return null;
  const apiKey = env.OPENAI_API_KEY.trim();
  return async (context) => {
    const factPayload = JSON.stringify(context);
    if (Buffer.byteLength(factPayload) > MAX_INPUT_BYTES) throw Error("Coaching input exceeds its budget.");
    const properties = Object.fromEntries(SECTIONS.map((key) => [key, {
      type: "string", enum: context.menus[key].map(({ id }) => id),
    }]));
    const started = now();
    const response = await transport(PROVIDER_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(6500),
      body: JSON.stringify({
        model: MODEL, store: false, max_output_tokens: MAX_OUTPUT_TOKENS, reasoning: { effort: "none" },
        instructions: [
          "Choose one coaching topic ID per section for a tournament hold'em review.",
          "Use only the provided menus. Pick the strongest observable example, a useful review point and a practical drill.",
          "Prefer different spots when possible and match the desired depth. Do not infer ranges, outcomes, or EV.",
        ].join(" "),
        input: factPayload,
        text: { format: {
          type: "json_schema", name: `ultra_coaching_v${PROMPT_VERSION}`, strict: true,
          schema: { type: "object", additionalProperties: false, properties, required: SECTIONS },
        } },
      }),
    });
    if (!response.ok) throw Error("Coaching provider failed.");
    const data = await response.json();
    const parts = data.output?.flatMap((item) => item.type === "message" ? item.content : []) ?? [];
    let selection = null;
    if (data.status === "completed" && parts.length === 1 && parts[0]?.type === "output_text") {
      try { selection = JSON.parse(parts[0].text); } catch { /* Use the calculated report. */ }
    }
    const inputTokens = Number.isSafeInteger(data.usage?.input_tokens) ? data.usage.input_tokens : 0;
    const outputTokens = Number.isSafeInteger(data.usage?.output_tokens) ? data.usage.output_tokens : 0;
    return {
      selection,
      metrics: {
        model: MODEL, inputTokens, outputTokens, elapsedMs: now() - started,
        estimatedUsd: (inputTokens + outputTokens * 5) / 1_000_000,
      },
    };
  };
}

async function reserveBudget(owner, rates = new MongoAuthStore(), now = Date.now()) {
  const day = 24 * 60 * 60 * 1000;
  const bucket = Math.floor(now / day);
  const expiresAt = new Date((bucket + 2) * day);
  const key = createHash("sha256").update(`ultra-coaching:${bucket}:${owner}`).digest("hex");
  if (await rates.rate(key, expiresAt) > 6) return false;
  return await rates.rate(`ultra-coaching:global:${bucket}`, expiresAt) <= 30;
}

function createCoaching({ provider, budget = reserveBudget, log = console.info } = {}) {
  let busy = false;
  return async (store, owner, id, level) => {
    const record = await store.getCoaching(owner, id, level);
    if (!record) return null;
    const context = coachingContext(record.result, level);
    const standard = () => guidance(context, fallback(context), "report");
    if (!provider || !context.spots.length) return standard();
    const cached = record.coaching?.[level];
    if (cached?.version === PROMPT_VERSION && validSelection(cached.selection, context))
      return guidance(context, cached.selection, "ai");
    if (busy) return standard();
    busy = true;
    const lease = randomUUID();
    let started;
    try {
      if (!await store.claimCoaching(owner, id, level, PROMPT_VERSION, lease) || !await budget(owner)) return standard();
      started = Date.now();
      const { selection, metrics } = await provider(context);
      if (!validSelection(selection, context)) {
        log("Ultra coaching", { status: "invalid_selection", ...metrics });
        return standard();
      }
      await store.saveCoaching(owner, id, level, lease, PROMPT_VERSION, selection);
      log("Ultra coaching", { status: "completed", ...metrics });
      return guidance(context, selection, "ai");
    } catch {
      if (started) log("Ultra coaching", { status: "provider_failed", elapsedMs: Date.now() - started });
      return standard();
    } finally {
      busy = false;
    }
  };
}

module.exports = { LEVELS, coachingContext, openAiCoaching, createCoaching, reserveBudget };
