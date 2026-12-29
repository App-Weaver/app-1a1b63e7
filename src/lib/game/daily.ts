import { BASE_ITEM_IDS, ITEM_BY_ID, RECIPES, type GameItem } from "./recipes";

/**
 * Returns YYYY-MM-DD in the user's LOCAL timezone (never UTC / toISOString).
 * Daily specials reset at 12:00 AM local time.
 */
export function getLocalDateKey(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Milliseconds until the next local midnight (12:00 AM local time) + 150ms buffer.
 */
export function msUntilNextLocalMidnight(now: Date = new Date()): number {
  const nextMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    0,
    150,
  );
  return Math.max(1000, nextMidnight.getTime() - now.getTime());
}

/**
 * Server-side validation: accept YYYY-MM-DD within +/- 1 day of current UTC date
 * to support all global timezones while blocking future-date spoofing.
 */
export function isValidClientDateKey(dateKey: string, now: Date = new Date()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return false;
  const [y, m, d] = dateKey.split("-").map(Number);
  const parsed = Date.UTC(y, m - 1, d);
  if (Number.isNaN(parsed)) return false;
  // Verify calendar rollover didn't happen (e.g. 2026-02-31)
  const check = new Date(parsed);
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  ) {
    return false;
  }
  const utcToday = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const diffDays = Math.abs(parsed - utcToday) / (24 * 60 * 60 * 1000);
  return diffDays <= 1;
}

const DAILY_POOL_IDS = [
  "dan-dan",
  "dumplings",
  "scallion-pancake",
  "corn-ribs",
  "grilled-tofu",
  "yakitori-platter",
  "pork-bao",
  "fried-noodles",
  "mapo-tofu",
  "wok-beef",
  "bao-feast",
  "midnight-ramen",
  "egg-custard",
  "chili-crunch",
  "ramen-deluxe",
];

function hashDateKey(dateKey: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export interface DailySpecial {
  dateKey: string;
  targetItem: GameItem;
  parMoves: number;
  starterIds: string[];
}

/**
 * Compute minimum crafting steps (par moves) from BASE_ITEM_IDS to reach targetId.
 */
function computeParMoves(targetId: string): number {
  const memo = new Map<string, Set<string>>();
  for (const base of BASE_ITEM_IDS) {
    memo.set(base, new Set());
  }

  function minStepsSet(itemId: string, visiting = new Set<string>()): Set<string> {
    if (memo.has(itemId)) return memo.get(itemId)!;
    if (visiting.has(itemId)) return new Set(["__inf__"]);
    visiting.add(itemId);

    let best: Set<string> | null = null;
    for (const recipe of RECIPES) {
      if (recipe.result !== itemId) continue;
      const setA = minStepsSet(recipe.ingredients[0], new Set(visiting));
      const setB = minStepsSet(recipe.ingredients[1], new Set(visiting));
      if (setA.has("__inf__") || setB.has("__inf__")) continue;
      const combined = new Set<string>([...setA, ...setB, itemId]);
      if (!best || combined.size < best.size) {
        best = combined;
      }
    }

    const result = best ?? new Set([itemId]);
    memo.set(itemId, result);
    return result;
  }

  return Math.max(2, minStepsSet(targetId).size);
}

export function getDailySpecial(dateKey: string): DailySpecial {
  const idx = hashDateKey(dateKey) % DAILY_POOL_IDS.length;
  const targetId = DAILY_POOL_IDS[idx];
  const targetItem = ITEM_BY_ID[targetId] ?? ITEM_BY_ID["dan-dan"];
  const parMoves = computeParMoves(targetItem.id);

  return {
    dateKey,
    targetItem,
    parMoves,
    starterIds: [...BASE_ITEM_IDS],
  };
}

export function computeDailyScore(moves: number, parMoves: number, seconds: number): number {
  const efficiencyBonus = Math.max(0, (parMoves * 2 - moves) * 45);
  const speedBonus = Math.max(0, 300 - Math.min(300, seconds));
  return Math.max(100, 500 + efficiencyBonus + speedBonus);
}
