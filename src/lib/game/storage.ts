import { BASE_ITEM_IDS } from "./recipes";

export interface CombinationAttempt {
  pairKey: string;
  itemA: string;
  itemB: string;
  resultId: string | null; // null means dead end
  timestamp: number;
}

export interface DailyRunResult {
  dateKey: string;
  targetItemId: string;
  moves: number;
  seconds: number;
  score: number;
  completedAt: string;
}

export interface PlayerProgressState {
  discoveredIds: string[];
  attempts: CombinationAttempt[];
  hintsUsed: number;
  dailyCompletions: Record<string, DailyRunResult>;
  updatedAt: string;
}

export interface PlayerSettings {
  muted: boolean;
  hapticsEnabled: boolean;
  reducedMotionOverride: boolean;
}

const PROGRESS_KEY = "ember_umami_progress_v1";
const SETTINGS_KEY = "ember_umami_settings_v1";
const GUEST_ID_KEY = "ember_umami_guest_id_v1";
const DISPLAY_NAME_KEY = "ember_umami_display_name_v1";

export function createInitialProgress(): PlayerProgressState {
  return {
    discoveredIds: [...BASE_ITEM_IDS],
    attempts: [],
    hintsUsed: 0,
    dailyCompletions: {},
    updatedAt: new Date().toISOString(),
  };
}

export function sanitizeDisplayName(raw: string): string {
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 24);
}

export function getOrCreateGuestId(): string {
  if (typeof window === "undefined") return "guest-ssr";
  try {
    const existing = window.localStorage.getItem(GUEST_ID_KEY);
    if (existing && existing.length >= 8 && existing.length <= 64) {
      return existing;
    }
    const created =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? `guest-${crypto.randomUUID().slice(0, 16)}`
        : `guest-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(GUEST_ID_KEY, created);
    return created;
  } catch {
    return "guest-local";
  }
}

export function loadGuestDisplayName(): string {
  if (typeof window === "undefined") return "";
  try {
    return sanitizeDisplayName(window.localStorage.getItem(DISPLAY_NAME_KEY) ?? "");
  } catch {
    return "";
  }
}

export function saveGuestDisplayName(name: string): string {
  const clean = sanitizeDisplayName(name);
  if (typeof window !== "undefined") {
    try {
      if (clean) {
        window.localStorage.setItem(DISPLAY_NAME_KEY, clean);
      } else {
        window.localStorage.removeItem(DISPLAY_NAME_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }
  return clean;
}

export function loadLocalProgress(): PlayerProgressState {
  if (typeof window === "undefined") return createInitialProgress();
  try {
    const raw = window.localStorage.getItem(PROGRESS_KEY);
    if (!raw) return createInitialProgress();
    const parsed = JSON.parse(raw) as Partial<PlayerProgressState>;
    const discoveredSet = new Set<string>(BASE_ITEM_IDS);
    if (Array.isArray(parsed.discoveredIds)) {
      for (const id of parsed.discoveredIds) {
        if (typeof id === "string" && id.trim()) discoveredSet.add(id.trim());
      }
    }
    const attempts = Array.isArray(parsed.attempts)
      ? parsed.attempts.filter(
          (a): a is CombinationAttempt =>
            Boolean(
              a &&
                typeof a.pairKey === "string" &&
                typeof a.itemA === "string" &&
                typeof a.itemB === "string",
            ),
        )
      : [];
    const dailyCompletions =
      parsed.dailyCompletions && typeof parsed.dailyCompletions === "object"
        ? parsed.dailyCompletions
        : {};
    return {
      discoveredIds: Array.from(discoveredSet),
      attempts: attempts.slice(0, 500),
      hintsUsed: typeof parsed.hintsUsed === "number" && parsed.hintsUsed >= 0 ? parsed.hintsUsed : 0,
      dailyCompletions,
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return createInitialProgress();
  }
}

export function saveLocalProgress(state: PlayerProgressState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

export function loadSettings(): PlayerSettings {
  if (typeof window === "undefined") {
    return { muted: false, hapticsEnabled: true, reducedMotionOverride: false };
  }
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { muted: false, hapticsEnabled: true, reducedMotionOverride: false };
    const parsed = JSON.parse(raw) as Partial<PlayerSettings>;
    return {
      muted: Boolean(parsed.muted),
      hapticsEnabled: parsed.hapticsEnabled !== false,
      reducedMotionOverride: Boolean(parsed.reducedMotionOverride),
    };
  } catch {
    return { muted: false, hapticsEnabled: true, reducedMotionOverride: false };
  }
}

export function saveSettings(settings: PlayerSettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

/**
 * Merges two progress snapshots without losing discoveries or log entries from either.
 */
export function mergeProgress(
  local: PlayerProgressState,
  remote: PlayerProgressState,
): PlayerProgressState {
  const discovered = new Set<string>([
    ...BASE_ITEM_IDS,
    ...local.discoveredIds,
    ...remote.discoveredIds,
  ]);

  const attemptsMap = new Map<string, CombinationAttempt>();
  for (const a of [...remote.attempts, ...local.attempts]) {
    const existing = attemptsMap.get(a.pairKey);
    if (!existing || a.timestamp > existing.timestamp) {
      attemptsMap.set(a.pairKey, a);
    }
  }
  const attempts = Array.from(attemptsMap.values())
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, 500);

  const dailyCompletions: Record<string, DailyRunResult> = {
    ...remote.dailyCompletions,
  };
  for (const [dateKey, entry] of Object.entries(local.dailyCompletions)) {
    const existing = dailyCompletions[dateKey];
    if (!existing || entry.score > existing.score) {
      dailyCompletions[dateKey] = entry;
    }
  }

  return {
    discoveredIds: Array.from(discovered),
    attempts,
    hintsUsed: Math.max(local.hintsUsed, remote.hintsUsed),
    dailyCompletions,
    updatedAt: new Date().toISOString(),
  };
}
