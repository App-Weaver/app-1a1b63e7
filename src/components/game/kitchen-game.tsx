"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import Link from "next/link";
import {
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronUp,
  Flame,
  Info,
  LayoutGrid,
  Lightbulb,
  LogIn,
  RotateCcw,
  Search,
  Settings,
  Sparkles,
  Trash2,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  CHAPTERS,
  evaluateChapters,
  getActiveChapterStatus,
  getClosestMilestone,
  type Chapter,
} from "@/lib/game/chapters";
import {
  computeDailyScore,
  getDailySpecial,
  getLocalDateKey,
  msUntilNextLocalMidnight,
} from "@/lib/game/daily";
import { generateKitchenHint, type KitchenHint } from "@/lib/game/hints";
import {
  BASE_ITEM_IDS,
  CATEGORY_META,
  ITEM_BY_ID,
  ITEMS,
  lookupCombination,
  makePairKey,
  TOTAL_ITEMS,
  type ItemCategory,
} from "@/lib/game/recipes";
import {
  playChapterFanfare,
  playDiscoverySound,
  playFizzleSound,
  playTapSound,
} from "@/lib/game/sound";
import {
  createInitialProgress,
  getOrCreateGuestId,
  loadGuestDisplayName,
  loadLocalProgress,
  loadSettings,
  mergeProgress,
  sanitizeDisplayName,
  saveGuestDisplayName,
  saveLocalProgress,
  saveSettings,
  type CombinationAttempt,
  type PlayerProgressState,
  type PlayerSettings,
} from "@/lib/game/storage";
import { createHubBridge } from "@/lib/hub-bridge";
import { ChapterUnlockOverlay, ChaptersModal } from "./chapters-modal";
import { DiscoveryLogModal } from "./discovery-log-modal";
import { ItemDetailModal } from "./item-detail-modal";
import { LeaderboardModal } from "./leaderboard-modal";
import { SettingsModal } from "./settings-modal";
import type {
  AuthUserSummary,
  FeedbackBanner,
  ParticleBurst,
  WorkspaceToken,
} from "./types";

interface DragState {
  source: "pantry" | "workspace";
  pointerType: string;
  itemId: string;
  instanceId?: string;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  active: boolean;
  hoveredTargetId: string | null;
  overRemovalTray: boolean;
}

const WORKSPACE_SLOTS: ReadonlyArray<{ xPct: number; yPct: number }> = [
  { xPct: 30, yPct: 42 },
  { xPct: 70, yPct: 42 },
  { xPct: 50, yPct: 28 },
  { xPct: 50, yPct: 60 },
  { xPct: 24, yPct: 64 },
  { xPct: 76, yPct: 64 },
  { xPct: 24, yPct: 26 },
  { xPct: 76, yPct: 26 },
  { xPct: 50, yPct: 44 },
];

function findNextOpenSlot(existing: WorkspaceToken[]): { xPct: number; yPct: number } {
  for (const slot of WORKSPACE_SLOTS) {
    const occupied = existing.some(
      (tok) => Math.hypot(tok.xPct - slot.xPct, tok.yPct - slot.yPct) < 15,
    );
    if (!occupied) return slot;
  }
  let bestSlot = WORKSPACE_SLOTS[0];
  let bestMinDist = -1;
  for (const slot of WORKSPACE_SLOTS) {
    const minDist = existing.reduce(
      (acc, tok) => Math.min(acc, Math.hypot(tok.xPct - slot.xPct, tok.yPct - slot.yPct)),
      Infinity,
    );
    if (minDist > bestMinDist) {
      bestMinDist = minDist;
      bestSlot = slot;
    }
  }
  return bestSlot;
}

function subscribePhoneViewport(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const mql = window.matchMedia("(max-width: 1023px)");
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

function getPhoneViewportSnapshot(): boolean {
  return window.matchMedia("(max-width: 1023px)").matches;
}

function getPhoneViewportServerSnapshot(): boolean {
  return false;
}

const SPARK_OFFSETS = [
  { dx: "-44px", dy: "-38px" },
  { dx: "44px", dy: "-36px" },
  { dx: "-52px", dy: "10px" },
  { dx: "52px", dy: "12px" },
  { dx: "0px", dy: "-52px" },
  { dx: "-28px", dy: "42px" },
  { dx: "30px", dy: "40px" },
  { dx: "0px", dy: "48px" },
];

const INITIAL_TOKENS: WorkspaceToken[] = [
  { instanceId: "starter-1", itemId: "ember", xPct: 33, yPct: 48 },
  { instanceId: "starter-2", itemId: "broth-water", xPct: 67, yPct: 48 },
];

const MAX_WORKSPACE_TOKENS = 18;

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function KitchenGame() {
  // Core mode: Main Kitchen campaign vs Daily Special
  const [mode, setMode] = useState<"kitchen" | "daily">("kitchen");

  // Persistent progress & settings
  const [progress, setProgress] = useState<PlayerProgressState>(() => createInitialProgress());
  const [hydrated, setHydrated] = useState(false);
  const [settings, setSettings] = useState<PlayerSettings>({
    muted: false,
    hapticsEnabled: true,
    reducedMotionOverride: false,
  });

  // Identity & auth
  const [guestId, setGuestId] = useState("guest-init");
  const [displayName, setDisplayName] = useState("");
  const [user, setUser] = useState<AuthUserSummary | null>(null);

  // Local-midnight daily special state
  const [localDateKey, setLocalDateKey] = useState(() => getLocalDateKey());
  const dailySpecial = useMemo(() => getDailySpecial(localDateKey), [localDateKey]);
  const [dailyOwnedIds, setDailyOwnedIds] = useState<string[]>(() => [...BASE_ITEM_IDS]);
  const [dailyMoves, setDailyMoves] = useState(0);
  const [dailyElapsedSec, setDailyElapsedSec] = useState(0);
  const [dailyStartedAt, setDailyStartedAt] = useState<number | null>(null);
  const [dailySolved, setDailySolved] = useState(false);
  const [dailyScore, setDailyScore] = useState(0);
  const [dailyNameInput, setDailyNameInput] = useState("");
  const [dailySubmitState, setDailySubmitState] = useState<"idle" | "saving" | "saved" | "error">(
    "idle",
  );
  const [dailySubmitMsg, setDailySubmitMsg] = useState<string | null>(null);

  // Workspace tokens & interaction state
  const [tokens, setTokens] = useState<WorkspaceToken[]>(INITIAL_TOKENS);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [bursts, setBursts] = useState<ParticleBurst[]>([]);
  const [wokShaking, setWokShaking] = useState(false);
  const [comboStreak, setComboStreak] = useState(0);
  const [feedback, setFeedback] = useState<FeedbackBanner | null>(null);

  // Pantry filter, search & mobile bottom tray state
  const [categoryFilter, setCategoryFilter] = useState<ItemCategory | "all">("all");
  const [pantryQuery, setPantryQuery] = useState("");
  const [mobileTrayOpen, setMobileTrayOpen] = useState(false);
  const [trayAnnouncement, setTrayAnnouncement] = useState("");
  const isPhoneViewport = useSyncExternalStore(
    subscribePhoneViewport,
    getPhoneViewportSnapshot,
    getPhoneViewportServerSnapshot,
  );

  // Unlimited free hints
  const [activeHint, setActiveHint] = useState<KitchenHint | null>(null);
  const [hintCycle, setHintCycle] = useState(0);

  // Modals
  const [chaptersOpen, setChaptersOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [leaderboardTab, setLeaderboardTab] = useState<"daily" | "all_time">("daily");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [inspectedItemId, setInspectedItemId] = useState<string | null>(null);
  const [unlockCelebration, setUnlockCelebration] = useState<{
    completed: Chapter;
    next: Chapter | null;
  } | null>(null);

  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const mobileTrayRef = useRef<HTMLDivElement | null>(null);
  const tokenRefs = useRef<Map<string, HTMLElement>>(new Map());
  const suppressNextClickRef = useRef(false);
  const hubBridgeRef = useRef<ReturnType<typeof createHubBridge> | null>(null);
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Derived sets
  const kitchenDiscoveredSet = useMemo(
    () => new Set(progress.discoveredIds),
    [progress.discoveredIds],
  );
  const activeOwnedIds = mode === "daily" ? dailyOwnedIds : progress.discoveredIds;
  const activeOwnedSet = useMemo(() => new Set(activeOwnedIds), [activeOwnedIds]);

  const deadEndSet = useMemo(() => {
    const s = new Set<string>();
    for (const attempt of progress.attempts) {
      if (attempt.resultId === null) s.add(attempt.pairKey);
    }
    return s;
  }, [progress.attempts]);

  const chapterStatuses = useMemo(
    () => evaluateChapters(kitchenDiscoveredSet),
    [kitchenDiscoveredSet],
  );
  const activeChapterStatus = useMemo(
    () => getActiveChapterStatus(chapterStatuses),
    [chapterStatuses],
  );
  const chaptersCompletedCount = useMemo(
    () => chapterStatuses.filter((c) => c.completed).length,
    [chapterStatuses],
  );
  const closestMilestone = useMemo(
    () => getClosestMilestone(kitchenDiscoveredSet),
    [kitchenDiscoveredSet],
  );

  // Hydrate local state & hub bridge on mount
  useEffect(() => {
    const local = loadLocalProgress();
    const savedSettings = loadSettings();
    const gId = getOrCreateGuestId();
    const gName = loadGuestDisplayName();

    setProgress(local);
    setSettings(savedSettings);
    setGuestId(gId);
    setDisplayName(gName);
    setDailyNameInput(gName);
    setHydrated(true);

    const bridge = createHubBridge();
    hubBridgeRef.current = bridge;

    // Fetch auth profile + cloud progress if signed in
    void (async () => {
      try {
        const profRes = await fetch("/api/profile", { cache: "no-store" });
        if (!profRes.ok) return;
        const profData = (await profRes.json()) as {
          authenticated?: boolean;
          user?: AuthUserSummary | null;
          displayName?: string | null;
        };
        if (profData.authenticated && profData.user) {
          setUser(profData.user);
          const resolvedName = profData.displayName || profData.user.name || gName;
          setDisplayName(resolvedName);
          setDailyNameInput(resolvedName);

          const progRes = await fetch("/api/progress", { cache: "no-store" });
          if (progRes.ok) {
            const progData = (await progRes.json()) as {
              progress?: PlayerProgressState | null;
            };
            if (progData.progress) {
              const merged = mergeProgress(local, progData.progress);
              setProgress(merged);
              saveLocalProgress(merged);
              // Push merged progress back so guest discoveries are preserved in cloud
              void fetch("/api/progress", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(merged),
              }).catch(() => {});
            } else if (local.discoveredIds.length > BASE_ITEM_IDS.length || local.attempts.length > 0) {
              void fetch("/api/progress", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(local),
              }).catch(() => {});
            }
          }
        }
      } catch {
        // Offline or standalone static mode — local persistence keeps working
      }
    })();

    return () => {
      bridge.destroy();
      hubBridgeRef.current = null;
    };
  }, []);

  // Save local progress & debounced cloud sync whenever progress changes
  useEffect(() => {
    if (!hydrated) return;
    saveLocalProgress(progress);

    if (user) {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
      syncTimerRef.current = setTimeout(() => {
        void fetch("/api/progress", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(progress),
        }).catch(() => {});
      }, 650);
    }

    return () => {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    };
  }, [progress, hydrated, user]);

  // Local-midnight rollover detection (on load, focus, visibilitychange, and timer)
  useEffect(() => {
    const checkDateRollover = () => {
      const current = getLocalDateKey();
      setLocalDateKey((prev) => {
        if (prev !== current) {
          // Cleanly reset daily run for the new local day
          setDailyOwnedIds([...BASE_ITEM_IDS]);
          setDailyMoves(0);
          setDailyElapsedSec(0);
          setDailyStartedAt(null);
          setDailySolved(false);
          setDailyScore(0);
          setDailySubmitState("idle");
          setDailySubmitMsg(null);
        }
        return current;
      });
    };

    let timer = setTimeout(function tick() {
      checkDateRollover();
      timer = setTimeout(tick, msUntilNextLocalMidnight());
    }, msUntilNextLocalMidnight());

    const onVisibility = () => {
      if (document.visibilityState === "visible") checkDateRollover();
    };
    window.addEventListener("focus", checkDateRollover);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", checkDateRollover);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  // Daily timer ticker
  useEffect(() => {
    if (mode !== "daily" || dailySolved || !dailyStartedAt) return;
    const interval = setInterval(() => {
      setDailyElapsedSec(Math.max(1, Math.floor((Date.now() - dailyStartedAt) / 1000)));
    }, 500);
    return () => clearInterval(interval);
  }, [mode, dailySolved, dailyStartedAt]);

  // Global Escape key handler for accessibility
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedItemId(null);
        setActiveHint(null);
        setMobileTrayOpen(false);
        setChaptersOpen(false);
        setLogOpen(false);
        setLeaderboardOpen(false);
        setSettingsOpen(false);
        setInspectedItemId(null);
        setUnlockCelebration(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const feedbackOpts = useMemo(
    () => ({ muted: settings.muted, hapticsEnabled: settings.hapticsEnabled }),
    [settings.muted, settings.hapticsEnabled],
  );

  const spawnBurst = useCallback((xPct: number, yPct: number, color: string, emoji?: string) => {
    const id = uid("burst");
    setBursts((prev) => [...prev.slice(-4), { id, xPct, yPct, color, emoji }]);
    setTimeout(() => {
      setBursts((prev) => prev.filter((b) => b.id !== id));
    }, 600);
  }, []);

  const triggerWokShake = useCallback(() => {
    setWokShaking(true);
    setTimeout(() => setWokShaking(false), 340);
  }, []);

  const placeItemOnWorkspace = useCallback(
    (itemId: string, xPct?: number, yPct?: number) => {
      const targetX =
        typeof xPct === "number" ? Math.max(10, Math.min(90, xPct)) : 22 + Math.random() * 56;
      const targetY =
        typeof yPct === "number" ? Math.max(14, Math.min(86, yPct)) : 24 + Math.random() * 52;
      setTokens((prev) => {
        const next = [
          ...prev,
          {
            instanceId: uid("tok"),
            itemId,
            xPct: targetX,
            yPct: targetY,
            justSpawned: true,
          },
        ];
        return next.length > MAX_WORKSPACE_TOKENS
          ? next.slice(next.length - MAX_WORKSPACE_TOKENS)
          : next;
      });
    },
    [],
  );

  const tidyWorkspace = useCallback(() => {
    playTapSound(feedbackOpts);
    setTokens((prev) => {
      const count = prev.length;
      if (count === 0) return prev;
      const cols = Math.min(4, Math.max(2, Math.ceil(Math.sqrt(count))));
      const rows = Math.ceil(count / cols);
      return prev.map((tok, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        return {
          ...tok,
          xPct: ((col + 0.5) / cols) * 82 + 9,
          yPct: ((row + 0.5) / rows) * 74 + 13,
          justSpawned: false,
        };
      });
    });
  }, [feedbackOpts]);

  const clearWorkspace = useCallback(() => {
    playTapSound(feedbackOpts);
    setTokens([]);
    setSelectedItemId(null);
  }, [feedbackOpts]);

  const startFreshDaily = useCallback(() => {
    playTapSound(feedbackOpts);
    setDailyOwnedIds([...BASE_ITEM_IDS]);
    setDailyMoves(0);
    setDailyElapsedSec(0);
    setDailyStartedAt(null);
    setDailySolved(false);
    setDailyScore(0);
    setDailySubmitState("idle");
    setDailySubmitMsg(null);
    setTokens(INITIAL_TOKENS);
    setSelectedItemId(null);
    setActiveHint(null);
    setFeedback(null);
  }, [feedbackOpts]);

  // Core combination handler used by Drag, Tap/Click, and Keyboard!
  const performCombination = useCallback(
    (
      itemAId: string,
      itemBId: string,
      opts?: {
        removeInstanceIds?: string[];
        dropX?: number;
        dropY?: number;
      },
    ) => {
      const itemA = ITEM_BY_ID[itemAId];
      const itemB = ITEM_BY_ID[itemBId];
      if (!itemA || !itemB) return;

      const pairKey = makePairKey(itemAId, itemBId);
      const result = lookupCombination(itemAId, itemBId);
      const dropX = opts?.dropX ?? 50;
      const dropY = opts?.dropY ?? 50;

      // Track daily run timer & moves when in Daily Special mode
      let nextDailyMoves = dailyMoves;
      let nextDailySeconds = dailyElapsedSec;
      if (mode === "daily" && !dailySolved) {
        const now = Date.now();
        const started = dailyStartedAt ?? now;
        if (!dailyStartedAt) setDailyStartedAt(now);
        nextDailyMoves = dailyMoves + 1;
        nextDailySeconds = Math.max(1, Math.floor((now - started) / 1000));
        setDailyMoves(nextDailyMoves);
        setDailyElapsedSec(nextDailySeconds);
      }

      if (!result) {
        // Friendly, non-punishing dead end
        const alreadyKnown = deadEndSet.has(pairKey);
        setComboStreak(0);
        playFizzleSound(feedbackOpts);
        triggerWokShake();

        setFeedback({
          id: uid("fb"),
          kind: "dead-end",
          emoji: "💨",
          title: alreadyKnown ? "Known dead end" : "Sizzled out — makes nothing",
          subtitle: alreadyKnown
            ? `${itemA.emoji} ${itemA.name} + ${itemB.emoji} ${itemB.name} is already logged as a dead end.`
            : `${itemA.emoji} ${itemA.name} + ${itemB.emoji} ${itemB.name} didn't mesh. Logged so you won't repeat it.`,
        });

        // Log dead end in persistent discovery log
        setProgress((prev) => {
          const filtered = prev.attempts.filter((a) => a.pairKey !== pairKey);
          const nextAttempt: CombinationAttempt = {
            pairKey,
            itemA: itemAId,
            itemB: itemBId,
            resultId: null,
            timestamp: Date.now(),
          };
          return {
            ...prev,
            attempts: [nextAttempt, ...filtered].slice(0, 500),
            updatedAt: new Date().toISOString(),
          };
        });
        return;
      }

      // Successful combination!
      const isNewInActiveMode = !activeOwnedSet.has(result.id);
      const isNewInKitchen = !kitchenDiscoveredSet.has(result.id);
      const nextStreak = comboStreak + 1;
      setComboStreak(nextStreak);

      playDiscoverySound(nextStreak, isNewInActiveMode, feedbackOpts);
      spawnBurst(dropX, dropY, isNewInActiveMode ? "#F59E0B" : "#EA580C", result.emoji);
      if (isNewInActiveMode) {
        triggerWokShake();
        setActiveHint(null);
      }

      // Update workspace tokens: replace merged tokens with the newly crafted result
      setTokens((prev) => {
        const removeSet = new Set(opts?.removeInstanceIds ?? []);
        const kept = prev.filter((t) => !removeSet.has(t.instanceId));
        const spawned: WorkspaceToken = {
          instanceId: uid("tok"),
          itemId: result.id,
          xPct: Math.max(12, Math.min(88, dropX)),
          yPct: Math.max(16, Math.min(84, dropY)),
          justSpawned: true,
        };
        const merged = [...kept, spawned];
        return merged.length > MAX_WORKSPACE_TOKENS
          ? merged.slice(merged.length - MAX_WORKSPACE_TOKENS)
          : merged;
      });

      setFeedback({
        id: uid("fb"),
        kind: isNewInActiveMode ? "new" : "repeat",
        emoji: result.emoji,
        title: isNewInActiveMode ? `New Discovery: ${result.name}!` : `Crafted ${result.name}`,
        subtitle: result.description,
        itemId: result.id,
      });

      // Update Daily mode owned items & check Daily Special victory
      if (mode === "daily") {
        if (!dailyOwnedIds.includes(result.id)) {
          setDailyOwnedIds((prev) => [...prev, result.id]);
        }
        if (result.id === dailySpecial.targetItem.id && !dailySolved) {
          const finalScore = computeDailyScore(
            nextDailyMoves,
            dailySpecial.parMoves,
            nextDailySeconds,
          );
          setDailySolved(true);
          setDailyScore(finalScore);
          playChapterFanfare(feedbackOpts);

          const dailyEntry = {
            dateKey: localDateKey,
            targetItemId: dailySpecial.targetItem.id,
            moves: nextDailyMoves,
            seconds: nextDailySeconds,
            score: finalScore,
            completedAt: new Date().toISOString(),
          };

          setProgress((prev) => {
            const existing = prev.dailyCompletions[localDateKey];
            const best =
              !existing || finalScore > existing.score ? dailyEntry : existing;
            return {
              ...prev,
              dailyCompletions: { ...prev.dailyCompletions, [localDateKey]: best },
              updatedAt: new Date().toISOString(),
            };
          });

          void hubBridgeRef.current?.reportProgress({
            date: localDateKey,
            status: "solved",
            summaryNote: `Crafted ${dailySpecial.targetItem.name} in ${nextDailyMoves} moves`,
            metrics: {
              score: finalScore,
              moves: nextDailyMoves,
              solveSeconds: nextDailySeconds,
            },
            updatedAt: new Date().toISOString(),
          });
        }
      }

      // Always record discoveries & attempts into persistent Kitchen progress too
      const prevStatuses = evaluateChapters(kitchenDiscoveredSet);
      const nextDiscoveredIds = isNewInKitchen
        ? [...progress.discoveredIds, result.id]
        : progress.discoveredIds;

      setProgress((prev) => {
        const discovered = prev.discoveredIds.includes(result.id)
          ? prev.discoveredIds
          : [...prev.discoveredIds, result.id];
        const filtered = prev.attempts.filter((a) => a.pairKey !== pairKey);
        const nextAttempt: CombinationAttempt = {
          pairKey,
          itemA: itemAId,
          itemB: itemBId,
          resultId: result.id,
          timestamp: Date.now(),
        };
        return {
          ...prev,
          discoveredIds: discovered,
          attempts: [nextAttempt, ...filtered].slice(0, 500),
          updatedAt: new Date().toISOString(),
        };
      });

      // Check if a chapter just became newly completed!
      if (isNewInKitchen && mode === "kitchen") {
        const nextStatuses = evaluateChapters(new Set(nextDiscoveredIds));
        const newlyFinished = nextStatuses.find(
          (st, idx) => st.completed && !prevStatuses[idx]?.completed,
        );
        if (newlyFinished) {
          const nextChapter =
            CHAPTERS.find((c) => c.id === newlyFinished.chapter.id + 1) ?? null;
          setTimeout(() => {
            playChapterFanfare(feedbackOpts);
            setUnlockCelebration({
              completed: newlyFinished.chapter,
              next: nextChapter,
            });
          }, 320);
        }
      }
    },
    [
      activeOwnedSet,
      comboStreak,
      dailyElapsedSec,
      dailyMoves,
      dailyOwnedIds,
      dailySolved,
      dailySpecial.parMoves,
      dailySpecial.targetItem.id,
      dailySpecial.targetItem.name,
      dailyStartedAt,
      deadEndSet,
      feedbackOpts,
      kitchenDiscoveredSet,
      localDateKey,
      mode,
      progress.discoveredIds,
      spawnBurst,
      triggerWokShake,
    ],
  );

  const removeWorkspaceToken = useCallback(
    (instanceId: string) => {
      const target = tokens.find((t) => t.instanceId === instanceId);
      if (!target) return;
      const item = ITEM_BY_ID[target.itemId];
      playTapSound(feedbackOpts);
      setTokens((prev) => {
        const next = prev.filter((t) => t.instanceId !== instanceId);
        if (selectedItemId === target.itemId && !next.some((t) => t.itemId === target.itemId)) {
          setSelectedItemId(null);
        }
        return next;
      });
      if (item) {
        setTrayAnnouncement(`Returned ${item.name} to pantry.`);
      }
    },
    [feedbackOpts, selectedItemId, tokens],
  );

  // Tap/Click/Keyboard selection handler (workspace tokens + desktop pantry)
  const handleSelectOrCombine = useCallback(
    (itemId: string, instanceId?: string) => {
      if (suppressNextClickRef.current) {
        suppressNextClickRef.current = false;
        return;
      }
      if (selectedItemId === itemId) {
        playTapSound(feedbackOpts);
        setSelectedItemId(null);
        return;
      }
      if (!selectedItemId) {
        playTapSound(feedbackOpts);
        setSelectedItemId(itemId);
        return;
      }

      const firstId = selectedItemId;
      setSelectedItemId(null);

      // Find drop coordinates near target token if available
      const tok = instanceId ? tokens.find((t) => t.instanceId === instanceId) : undefined;
      const firstTok = tokens.find(
        (t) => t.itemId === firstId && t.instanceId !== instanceId,
      );
      const removeIds = [instanceId, firstTok?.instanceId].filter((id): id is string => Boolean(id));
      performCombination(firstId, itemId, {
        removeInstanceIds: removeIds.length > 0 ? removeIds : undefined,
        dropX: tok?.xPct ?? firstTok?.xPct ?? 50,
        dropY: tok?.yPct ?? firstTok?.yPct ?? 50,
      });
    },
    [feedbackOpts, performCombination, selectedItemId, tokens],
  );

  // Phone bottom tray tap-to-place & tap-to-combine handler (no dragging required)
  const handlePhoneTrayItemTap = useCallback(
    (itemId: string) => {
      const item = ITEM_BY_ID[itemId];
      if (!item) return;

      if (selectedItemId === itemId) {
        playTapSound(feedbackOpts);
        setSelectedItemId(null);
        setTrayAnnouncement(`Cleared selection of ${item.name}.`);
        return;
      }

      if (selectedItemId) {
        const firstId = selectedItemId;
        const firstTok = tokens.find((t) => t.itemId === firstId);
        setSelectedItemId(null);
        performCombination(firstId, itemId, {
          removeInstanceIds: firstTok ? [firstTok.instanceId] : undefined,
          dropX: firstTok?.xPct ?? 50,
          dropY: firstTok?.yPct ?? 46,
        });
        setMobileTrayOpen(false);
        setTrayAnnouncement("Pantry tray collapsed.");
        return;
      }

      if (tokens.length === 1 && tokens[0].itemId !== itemId) {
        const solo = tokens[0];
        performCombination(solo.itemId, itemId, {
          removeInstanceIds: [solo.instanceId],
          dropX: solo.xPct,
          dropY: solo.yPct,
        });
        setMobileTrayOpen(false);
        setTrayAnnouncement("Pantry tray collapsed.");
        return;
      }

      playTapSound(feedbackOpts);
      const slot = findNextOpenSlot(tokens);
      placeItemOnWorkspace(itemId, slot.xPct, slot.yPct);
      setSelectedItemId(itemId);
      setMobileTrayOpen(false);
      setTrayAnnouncement(`Placed ${item.name} on workspace. Pantry tray collapsed.`);
    },
    [feedbackOpts, performCombination, placeItemOnWorkspace, selectedItemId, tokens],
  );

  // Pointer drag start (desktop: pantry & workspace; phones: workspace removal drag only)
  const handleStartPointerDrag = useCallback(
    (
      e: ReactPointerEvent,
      source: "pantry" | "workspace",
      itemId: string,
      instanceId?: string,
    ) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      if (source === "pantry" && isPhoneViewport) return;
      setDragState({
        source,
        pointerType: e.pointerType,
        itemId,
        instanceId,
        startX: e.clientX,
        startY: e.clientY,
        currentX: e.clientX,
        currentY: e.clientY,
        active: false,
        hoveredTargetId: null,
        overRemovalTray: false,
      });
    },
    [isPhoneViewport],
  );

  // Global pointer move / up listeners while dragging
  useEffect(() => {
    if (!dragState) return;

    const findHitToken = (clientX: number, clientY: number, excludeId?: string): string | null => {
      let bestId: string | null = null;
      let bestDist = 56; // generous touch hit radius
      tokenRefs.current.forEach((el, id) => {
        if (id === excludeId) return;
        const rect = el.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dist = Math.hypot(clientX - cx, clientY - cy);
        if (dist < bestDist) {
          bestDist = dist;
          bestId = id;
        }
      });
      return bestId;
    };

    const isOverMobileTray = (clientX: number, clientY: number): boolean => {
      const trayRect = mobileTrayRef.current?.getBoundingClientRect();
      if (!trayRect) return false;
      return (
        clientX >= trayRect.left &&
        clientX <= trayRect.right &&
        clientY >= trayRect.top - 18 &&
        clientY <= trayRect.bottom + 24
      );
    };

    const onPointerMove = (e: PointerEvent) => {
      const dx = e.clientX - dragState.startX;
      const dy = e.clientY - dragState.startY;

      if (!dragState.active) {
        if (dragState.source === "pantry" && dragState.pointerType === "touch") {
          if (Math.abs(dy) > 8 && Math.abs(dy) >= Math.abs(dx) * 1.1) {
            setDragState(null);
            return;
          }
          if (!(Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.15)) {
            return;
          }
        } else if (Math.hypot(dx, dy) <= 7) {
          return;
        }
      }

      const phoneRemovalMode = isPhoneViewport && dragState.source === "workspace";
      if (!dragState.active && phoneRemovalMode) {
        const item = ITEM_BY_ID[dragState.itemId];
        setTrayAnnouncement(
          `Pantry tray expanded as drop target. Release over tray to return ${
            item?.name ?? "item"
          } to pantry.`,
        );
      }

      const overRemovalTray = phoneRemovalMode ? isOverMobileTray(e.clientX, e.clientY) : false;
      const hoveredTargetId = phoneRemovalMode
        ? null
        : findHitToken(e.clientX, e.clientY, dragState.instanceId);

      setDragState((prev) =>
        prev
          ? {
              ...prev,
              active: true,
              currentX: e.clientX,
              currentY: e.clientY,
              hoveredTargetId,
              overRemovalTray,
            }
          : null,
      );
    };

    const onPointerUp = (e: PointerEvent) => {
      const current = dragState;
      setDragState(null);

      // If pointer barely moved, treat as a tap/click selection!
      if (!current.active) {
        return;
      }

      suppressNextClickRef.current = true;
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 0);

      // Phone workspace drag: release over bottom tray removes item; anywhere else cancels removal
      if (isPhoneViewport && current.source === "workspace") {
        if (current.instanceId && isOverMobileTray(e.clientX, e.clientY)) {
          removeWorkspaceToken(current.instanceId);
        } else {
          const item = ITEM_BY_ID[current.itemId];
          setTrayAnnouncement(
            `Removal cancelled. ${item?.name ?? "Item"} returned to workspace.`,
          );
        }
        return;
      }

      const targetInstanceId = findHitToken(e.clientX, e.clientY, current.instanceId);
      const wsRect = workspaceRef.current?.getBoundingClientRect();

      if (targetInstanceId) {
        const targetToken = tokens.find((t) => t.instanceId === targetInstanceId);
        if (targetToken) {
          setSelectedItemId(null);
          const removeIds = current.instanceId
            ? [current.instanceId, targetToken.instanceId]
            : [targetToken.instanceId];
          performCombination(current.itemId, targetToken.itemId, {
            removeInstanceIds: removeIds,
            dropX: targetToken.xPct,
            dropY: targetToken.yPct,
          });
          return;
        }
      }

      if (wsRect) {
        const insideWorkspace =
          e.clientX >= wsRect.left &&
          e.clientX <= wsRect.right &&
          e.clientY >= wsRect.top &&
          e.clientY <= wsRect.bottom;

        if (insideWorkspace) {
          const xPct = Math.max(8, Math.min(92, ((e.clientX - wsRect.left) / wsRect.width) * 100));
          const yPct = Math.max(12, Math.min(88, ((e.clientY - wsRect.top) / wsRect.height) * 100));

          if (current.source === "workspace" && current.instanceId) {
            setTokens((prev) =>
              prev.map((t) =>
                t.instanceId === current.instanceId
                  ? { ...t, xPct, yPct, justSpawned: false }
                  : t,
              ),
            );
          } else {
            playTapSound(feedbackOpts);
            placeItemOnWorkspace(current.itemId, xPct, yPct);
          }
        }
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (dragState.active || dragState.source === "workspace") {
        e.preventDefault();
      }
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      window.removeEventListener("touchmove", onTouchMove);
    };
  }, [
    dragState,
    feedbackOpts,
    isPhoneViewport,
    performCombination,
    placeItemOnWorkspace,
    removeWorkspaceToken,
    tokens,
  ]);

  // Lock page scrolling while the crafting board is active
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevHtmlOverscroll = html.style.overscrollBehavior;
    const prevBodyOverscroll = body.style.overscrollBehavior;

    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    html.style.overscrollBehavior = "none";
    body.style.overscrollBehavior = "none";

    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      html.style.overscrollBehavior = prevHtmlOverscroll;
      body.style.overscrollBehavior = prevBodyOverscroll;
    };
  }, []);

  // Free unlimited hint handler (strictly built from owned items)
  const handleRequestHint = useCallback(() => {
    playTapSound(feedbackOpts);
    const nextCycle = activeHint ? hintCycle + 1 : 0;
    const hint = generateKitchenHint(activeOwnedIds, nextCycle);
    setHintCycle(nextCycle);
    setActiveHint(hint);

    if (hint) {
      setProgress((prev) => ({
        ...prev,
        hintsUsed: prev.hintsUsed + 1,
      }));
    } else {
      setFeedback({
        id: uid("fb"),
        kind: "info",
        emoji: "👑",
        title: "Every recipe mastered!",
        subtitle: "You have discovered every single dish in the night market.",
      });
    }
  }, [activeHint, activeOwnedIds, feedbackOpts, hintCycle]);

  // Reset progress handler (called only after Settings 2-step confirmation)
  const handleResetProgress = useCallback(() => {
    const fresh = createInitialProgress();
    setProgress(fresh);
    saveLocalProgress(fresh);
    setTokens(INITIAL_TOKENS);
    setSelectedItemId(null);
    setActiveHint(null);
    setComboStreak(0);
    setFeedback({
      id: uid("fb"),
      kind: "info",
      emoji: "🔥",
      title: "Kitchen reset",
      subtitle: "Fresh coals lit. Your 6 base ingredients are ready on the counter.",
    });

    if (user) {
      void fetch("/api/progress", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fresh),
      }).catch(() => {});
    }
  }, [user]);

  const handleUpdateSettings = useCallback((next: PlayerSettings) => {
    setSettings(next);
    saveSettings(next);
  }, []);

  const handleDisplayNameSaved = useCallback((cleanName: string) => {
    setDisplayName(cleanName);
    setDailyNameInput(cleanName);
    saveGuestDisplayName(cleanName);
  }, []);

  async function handleSubmitDailyScore() {
    const clean = sanitizeDisplayName(dailyNameInput || displayName);
    if (!clean) {
      setDailySubmitMsg("Enter a chef display name (1–24 chars) first.");
      return;
    }
    setDailySubmitState("saving");
    setDailySubmitMsg(null);
    try {
      const res = await fetch("/api/leaderboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          boardType: "daily",
          dateKey: localDateKey,
          guestId,
          displayName: clean,
          score: dailyScore,
          moves: dailyMoves,
          seconds: dailyElapsedSec,
          discoveredCount: progress.discoveredIds.length,
          chaptersCompleted: chaptersCompletedCount,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        saved?: boolean;
        configured?: boolean;
        error?: string;
      } | null;
      if (!res.ok) {
        setDailySubmitState("error");
        setDailySubmitMsg(data?.error || "Could not submit daily score.");
        return;
      }
      handleDisplayNameSaved(clean);
      setDailySubmitState("saved");
      setDailySubmitMsg(
        data?.configured === false
          ? "Saved locally! Connect DATABASE_URL for global rankings."
          : "Score posted to today's leaderboard!",
      );
    } catch {
      setDailySubmitState("error");
      setDailySubmitMsg("Network error submitting score.");
    }
  }

  // Filtered pantry items
  const pantryItems = useMemo(() => {
    const q = pantryQuery.trim().toLowerCase();
    return ITEMS.filter((item) => {
      if (!activeOwnedSet.has(item.id)) return false;
      if (categoryFilter !== "all" && item.category !== categoryFilter) return false;
      if (q && !item.name.toLowerCase().includes(q) && !item.description.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [activeOwnedSet, categoryFilter, pantryQuery]);

  const remainingUndiscovered = TOTAL_ITEMS - progress.discoveredIds.length;
  const draggedItem = dragState ? ITEM_BY_ID[dragState.itemId] : null;
  const selectedItem = selectedItemId ? ITEM_BY_ID[selectedItemId] : null;
  const isPhoneRemovalDrag =
    isPhoneViewport && Boolean(dragState?.active && dragState.source === "workspace");
  const effectiveMobileTrayExpanded = mobileTrayOpen || isPhoneRemovalDrag;

  const toggleMobileTray = useCallback(
    (next?: boolean) => {
      playTapSound(feedbackOpts);
      setMobileTrayOpen((prev) => {
        const resolved = typeof next === "boolean" ? next : !prev;
        setTrayAnnouncement(
          resolved
            ? `Pantry tray expanded. Showing ${pantryItems.length} ${
                pantryItems.length === 1 ? "ingredient" : "ingredients"
              }.`
            : "Pantry tray collapsed.",
        );
        return resolved;
      });
    },
    [feedbackOpts, pantryItems.length],
  );

  return (
    <div
      className={`flex h-dvh flex-col overflow-hidden overscroll-none bg-[#120E0C] pt-[env(safe-area-inset-top)] text-[#FAF5EE] ${
        settings.reducedMotionOverride ? "reduced-motion-active" : ""
      }`}
    >
      {/* Assistive Technology Live Announcements for Tray & Removal */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {trayAnnouncement}
      </div>
      {/* Top Compact Header */}
      <header className="z-30 shrink-0 border-b border-[#34251D] bg-[#16110E]/95 px-3 py-2 backdrop-blur-md sm:px-5">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2">
          {/* Brand + Mode Switch */}
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="flex items-center gap-2">
              <span
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EA580C] text-lg shadow-md shadow-orange-950/60"
                aria-hidden="true"
              >
                🏮
              </span>
              <div className="leading-tight">
                <h1 className="text-sm font-extrabold tracking-tight text-amber-50 sm:text-base">
                  Ember &amp; Umami
                </h1>
                <p className="hidden text-[11px] text-[#C8B6A6] sm:block">
                  Late-Night Street Food Crafting
                </p>
              </div>
            </div>

            <div
              className="flex rounded-xl border border-[#3B2B22] bg-[#1E1612] p-0.5"
              role="tablist"
              aria-label="Game mode"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === "kitchen"}
                onClick={() => {
                  setMode("kitchen");
                  setSelectedItemId(null);
                  setActiveHint(null);
                }}
                className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-amber-400 ${
                  mode === "kitchen"
                    ? "bg-[#EA580C] text-white"
                    : "text-[#C8B6A6] hover:text-amber-100"
                }`}
              >
                <Flame className="h-3.5 w-3.5" />
                <span>Kitchen</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "daily"}
                onClick={() => {
                  setMode("daily");
                  setSelectedItemId(null);
                  setActiveHint(null);
                  setTokens(INITIAL_TOKENS);
                }}
                className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-amber-400 ${
                  mode === "daily"
                    ? "bg-amber-500 text-[#1A120D]"
                    : "text-[#C8B6A6] hover:text-amber-100"
                }`}
              >
                <Calendar className="h-3.5 w-3.5" />
                <span>Daily</span>
              </button>
            </div>
          </div>

          {/* Right Action Controls */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setLogOpen(true)}
              aria-label="Open discovery log"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#3B2B22] bg-[#1E1612] px-2.5 text-xs font-semibold text-amber-100 transition hover:bg-[#2B1F18] focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <BookOpen className="h-4 w-4 text-amber-400" />
              <span className="hidden md:inline">Log</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setLeaderboardTab(mode === "daily" ? "daily" : "all_time");
                setLeaderboardOpen(true);
              }}
              aria-label="Open leaderboard"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#3B2B22] bg-[#1E1612] px-2.5 text-xs font-semibold text-amber-100 transition hover:bg-[#2B1F18] focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <Trophy className="h-4 w-4 text-amber-400" />
              <span className="hidden md:inline">Ranks</span>
            </button>

            <button
              type="button"
              onClick={() => handleUpdateSettings({ ...settings, muted: !settings.muted })}
              aria-label={settings.muted ? "Unmute sound effects" : "Mute sound effects"}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#3B2B22] bg-[#1E1612] text-amber-100 transition hover:bg-[#2B1F18] focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              {settings.muted ? (
                <VolumeX className="h-4 w-4 text-[#9C8775]" />
              ) : (
                <Volume2 className="h-4 w-4 text-orange-400" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Open kitchen settings"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#3B2B22] bg-[#1E1612] text-amber-100 transition hover:bg-[#2B1F18] focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <Settings className="h-4 w-4 text-[#D6C3B0]" />
            </button>

            {!user && (
              <Link
                href="/auth"
                className="hidden h-10 items-center gap-1.5 rounded-xl bg-[#EA580C]/90 px-3 text-xs font-bold text-white transition hover:bg-orange-500 focus-visible:outline-2 focus-visible:outline-amber-400 sm:inline-flex"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Sign in</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Main Responsive Kitchen Grid (phones: workspace + bottom slide-up tray; desktop: 2-column grid) */}
      <main className="relative mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col gap-2 overflow-hidden p-2 pb-0 sm:p-4 sm:pb-0 lg:grid lg:grid-cols-[1fr_360px] lg:gap-4 lg:pb-4">
        {/* LEFT COLUMN: Chapter/Daily Strip + Sizzling Prep Workspace */}
        <section className="flex min-h-0 min-w-0 flex-1 flex-col gap-2.5 overflow-hidden">
          {/* Active Chapter Goal Bar OR Daily Special Banner */}
          {mode === "kitchen" ? (
            <button
              type="button"
              onClick={() => setChaptersOpen(true)}
              className="group flex w-full shrink-0 items-center justify-between gap-3 rounded-2xl border border-[#3F2D23] bg-gradient-to-r from-[#231913] to-[#1A130F] px-3.5 py-2.5 text-left transition hover:border-orange-500/50 focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-orange-500/35 bg-orange-950/40 text-lg"
                  aria-hidden="true"
                >
                  {activeChapterStatus.chapter.badgeEmoji}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold tracking-wider text-orange-400 uppercase">
                      Ch.{activeChapterStatus.chapter.id} · {activeChapterStatus.chapter.title}
                    </span>
                  </div>
                  <p className="truncate text-xs text-[#D6C3B0]">
                    {activeChapterStatus.completed
                      ? "All 4 chapters mastered! Keep crafting secret dishes."
                      : `Goals: ${activeChapterStatus.goalsCompleted}/${activeChapterStatus.goalsTotal} · Signature: ${
                          activeChapterStatus.signatureCompleted ? "Crafted ✅" : "???"
                        }`}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <div className="hidden h-2 w-20 overflow-hidden rounded-full bg-[#120E0C] sm:block">
                  <div
                    className="h-full rounded-full bg-[#EA580C] transition-all duration-300"
                    style={{ width: `${activeChapterStatus.progressPercent}%` }}
                  />
                </div>
                <span className="rounded-lg border border-[#4A362A] bg-[#2B1F18] px-2 py-1 text-[11px] font-bold text-amber-200 group-hover:bg-[#3A2A20]">
                  Chapters
                </span>
              </div>
            </button>
          ) : (
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-500/45 bg-gradient-to-r from-[#2A1E13] to-[#1A130F] px-3.5 py-2.5">
              <div className="flex items-center gap-2.5">
                <span
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-950/50 text-2xl"
                  aria-hidden="true"
                >
                  {dailySpecial.targetItem.emoji}
                </span>
                <div>
                  <p className="text-[11px] font-bold tracking-wider text-amber-400 uppercase">
                    Daily Special · {localDateKey}
                  </p>
                  <p className="text-sm font-bold text-amber-50">
                    Craft: {dailySpecial.targetItem.name}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 text-xs">
                <div className="text-right font-mono">
                  <p className="font-bold text-amber-200">
                    {dailyMoves} moves <span className="text-[#9C8775]">(par {dailySpecial.parMoves})</span>
                  </p>
                  <p className="text-[11px] text-[#C8B6A6]">{dailyElapsedSec}s</p>
                </div>
                <button
                  type="button"
                  onClick={startFreshDaily}
                  aria-label="Restart daily special"
                  className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#4A362A] bg-[#261C16] px-2.5 text-xs font-semibold text-amber-100 hover:bg-[#34261E] focus-visible:outline-2 focus-visible:outline-amber-400"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset</span>
                </button>
              </div>
            </div>
          )}

          {/* Prep Table Workspace */}
          <div
            ref={workspaceRef}
            aria-label="Street food prep workspace"
            className={`relative flex min-h-0 flex-1 touch-none flex-col overflow-hidden overscroll-none rounded-3xl border border-[#3E2D23] bg-[radial-gradient(circle_at_50%_45%,rgba(234,88,12,0.14),rgba(20,15,13,0.96)_72%)] shadow-inner shadow-black/60 select-none ${
              wokShaking ? "animate-wok-shake" : ""
            }`}
          >
            {/* Subtle cast-iron wok ring decoration */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-1/2 h-48 w-48 -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-orange-500/15 sm:h-64 sm:w-64"
            />

            {/* Top Workspace Toolbar */}
            <div className="relative z-10 flex items-center justify-between gap-2 px-3 pt-2.5">
              <span className="rounded-full border border-[#3B2B22] bg-[#16110E]/85 px-2.5 py-1 text-[11px] font-medium text-[#C8B6A6]">
                <span className="lg:hidden">
                  {tokens.length === 0
                    ? "Open Pantry below to place an ingredient"
                    : "Tap two to combine · Drag down to remove"}
                </span>
                <span className="hidden lg:inline">
                  {tokens.length === 0
                    ? "Drag or tap ingredients from Pantry to cook"
                    : "Drag two items together or tap two to combine"}
                </span>
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={tidyWorkspace}
                  disabled={tokens.length === 0}
                  aria-label="Tidy workspace items"
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#3B2B22] bg-[#1C1511]/90 px-2.5 text-[11px] font-semibold text-[#D6C3B0] transition hover:bg-[#2B1F18] focus-visible:outline-2 focus-visible:outline-amber-400 disabled:opacity-40"
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Tidy</span>
                </button>
                <button
                  type="button"
                  onClick={clearWorkspace}
                  disabled={tokens.length === 0}
                  aria-label="Clear workspace"
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#3B2B22] bg-[#1C1511]/90 px-2.5 text-[11px] font-semibold text-[#D6C3B0] transition hover:bg-[#2B1F18] focus-visible:outline-2 focus-visible:outline-amber-400 disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Clear</span>
                </button>
              </div>
            </div>

            {/* Diegetic First-Move Affordance (zero text-wall tutorial!) */}
            {progress.attempts.length === 0 && mode === "kitchen" && tokens.length === 2 && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-[65%] left-1/2 z-10 -translate-x-1/2 rounded-full border border-orange-500/40 bg-[#1B130F]/90 px-3 py-1 text-[11px] font-semibold text-amber-200 shadow-lg"
              >
                🔥 Drag onto 💧 — or tap both!
              </div>
            )}

            {/* Draggable & Tappable Workspace Tokens (borderless large icon + small label below) */}
            {tokens.map((tok) => {
              const item = ITEM_BY_ID[tok.itemId];
              if (!item) return null;
              const isSelected = selectedItemId === tok.itemId;
              const isHoveredTarget = dragState?.active && dragState.hoveredTargetId === tok.instanceId;
              const isBeingDragged = dragState?.active && dragState.instanceId === tok.instanceId;
              const previewDeadEnd =
                isHoveredTarget &&
                dragState &&
                deadEndSet.has(makePairKey(dragState.itemId, tok.itemId));

              return (
                <div
                  key={tok.instanceId}
                  style={{
                    left: `${tok.xPct}%`,
                    top: `${tok.yPct}%`,
                  }}
                  className={`pointer-events-none absolute z-10 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center transition-opacity duration-150 ${
                    tok.justSpawned ? "animate-ember-pop" : ""
                  } ${isBeingDragged ? "opacity-25" : "opacity-100"}`}
                >
                  <button
                    type="button"
                    onClick={() => handleSelectOrCombine(tok.itemId, tok.instanceId)}
                    onKeyDown={(e) => {
                      if (e.key === "Backspace" || e.key === "Delete") {
                        e.preventDefault();
                        removeWorkspaceToken(tok.instanceId);
                      }
                    }}
                    aria-pressed={isSelected}
                    aria-label={`${item.name} on prep table. ${
                      isSelected
                        ? "Selected. Tap again to clear selection, or choose another item to combine."
                        : selectedItemId
                          ? `Combine with ${selectedItem?.name ?? "selected item"}.`
                          : isPhoneViewport
                            ? "Tap to select, or drag downward into the tray to remove."
                            : "Drag icon or tap to combine."
                    }`}
                    className="pointer-events-none flex flex-col items-center rounded-xl bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-400"
                  >
                    <span
                      ref={(el) => {
                        if (el) tokenRefs.current.set(tok.instanceId, el);
                        else tokenRefs.current.delete(tok.instanceId);
                      }}
                      onPointerDown={(e) =>
                        handleStartPointerDrag(e, "workspace", tok.itemId, tok.instanceId)
                      }
                      style={{ touchAction: "none" }}
                      aria-hidden="true"
                      className={`pointer-events-auto flex h-12 w-12 cursor-grab items-center justify-center rounded-2xl text-4xl leading-none transition-transform duration-150 ease-out active:scale-95 active:cursor-grabbing sm:h-14 sm:w-14 sm:text-[2.75rem] ${
                        isHoveredTarget
                          ? previewDeadEnd
                            ? "scale-95 opacity-70 grayscale-[45%]"
                            : "scale-125 drop-shadow-[0_0_20px_rgba(249,115,22,0.95)]"
                          : isSelected
                            ? "scale-110 ring-2 ring-amber-400/90 drop-shadow-[0_0_16px_rgba(251,191,36,0.95)]"
                            : "drop-shadow-[0_4px_10px_rgba(0,0,0,0.7)] hover:scale-110 hover:drop-shadow-[0_0_14px_rgba(249,115,22,0.55)]"
                      }`}
                    >
                      {item.emoji}
                    </span>
                    <span
                      className={`pointer-events-none mt-0.5 max-w-[84px] truncate text-center text-[10px] leading-tight font-semibold tracking-tight drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] sm:text-[11px] ${
                        isHoveredTarget
                          ? previewDeadEnd
                            ? "text-stone-400"
                            : "text-amber-300"
                          : isSelected
                            ? "text-amber-300"
                            : "text-amber-50/90"
                      }`}
                    >
                      {item.name}
                    </span>
                    {previewDeadEnd && (
                      <span className="pointer-events-none mt-0.5 text-[9px] font-semibold text-stone-300 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                        Dead end
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => removeWorkspaceToken(tok.instanceId)}
                    aria-label={`Remove ${item.name} from workspace`}
                    className="sr-only pointer-events-auto mt-1 rounded-lg border border-amber-400/70 bg-[#261A14] px-2 py-0.5 text-[10px] font-bold text-amber-100 shadow-md focus:not-sr-only focus:outline-2 focus:outline-amber-400"
                  >
                    Remove
                  </button>
                </div>
              );
            })}

            {/* Directional Particle Bursts */}
            {bursts.map((burst) => (
              <div
                key={burst.id}
                aria-hidden="true"
                style={{ left: `${burst.xPct}%`, top: `${burst.yPct}%` }}
                className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2"
              >
                {SPARK_OFFSETS.map((off, idx) => (
                  <span
                    key={idx}
                    style={
                      {
                        "--dx": off.dx,
                        "--dy": off.dy,
                        backgroundColor: burst.color,
                      } as CSSProperties
                    }
                    className="animate-spark-out absolute h-2 w-2 rounded-full shadow-sm"
                  />
                ))}
              </div>
            ))}

            {/* Daily Special Completion Card (overlay inside workspace) */}
            {mode === "daily" && dailySolved && (
              <div className="animate-ember-pop absolute inset-3 z-20 flex flex-col justify-between overflow-y-auto rounded-2xl border border-amber-400/60 bg-[#18110D]/95 p-4 shadow-2xl backdrop-blur-sm">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                      Daily Special Complete!
                    </span>
                    <span className="font-mono text-base font-extrabold text-amber-300">
                      {dailyScore.toLocaleString()} pts
                    </span>
                  </div>
                  <h3 className="mt-2 text-lg font-bold text-amber-50">
                    {dailySpecial.targetItem.emoji} {dailySpecial.targetItem.name}
                  </h3>
                  <p className="text-xs text-[#D6C3B0]">
                    Crafted in <strong>{dailyMoves} moves</strong> (par {dailySpecial.parMoves}) ·{" "}
                    <strong>{dailyElapsedSec}s</strong>
                  </p>

                  {/* Unfinished Momentum: Closest Meta Loop Milestone */}
                  <div className="mt-3 rounded-xl border border-[#3B2B22] bg-[#120E0C] p-2.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-amber-200">{closestMilestone.title}</span>
                      <span className="font-mono text-orange-300">{closestMilestone.percent}%</span>
                    </div>
                    <p className="text-[11px] text-[#B8A494]">{closestMilestone.detail}</p>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#261C16]">
                      <div
                        className="h-full rounded-full bg-[#EA580C]"
                        style={{ width: `${closestMilestone.percent}%` }}
                      />
                    </div>
                  </div>

                  {/* Guest/Account Daily Leaderboard Submission */}
                  <div className="mt-3 rounded-xl border border-[#3B2B22] bg-[#120E0C] p-2.5">
                    <label
                      htmlFor="daily-lb-name"
                      className="block text-[11px] font-semibold text-amber-300"
                    >
                      Post to Today&apos;s Leaderboard (no login required)
                    </label>
                    <div className="mt-1.5 flex gap-2">
                      <input
                        id="daily-lb-name"
                        type="text"
                        maxLength={24}
                        value={dailyNameInput}
                        onChange={(e) => setDailyNameInput(e.target.value)}
                        placeholder="Your chef name"
                        className="min-h-[38px] flex-1 rounded-xl border border-[#4A362A] bg-[#1C1511] px-2.5 text-xs text-amber-50 placeholder:text-[#8E7A6A] focus:border-orange-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => void handleSubmitDailyScore()}
                        disabled={dailySubmitState === "saving"}
                        className="min-h-[38px] rounded-xl bg-[#EA580C] px-3 text-xs font-bold text-white hover:bg-orange-500 focus-visible:outline-2 focus-visible:outline-amber-400 disabled:opacity-60"
                      >
                        {dailySubmitState === "saving"
                          ? "Posting…"
                          : dailySubmitState === "saved"
                            ? "Posted ✓"
                            : "Post Score"}
                      </button>
                    </div>
                    {dailySubmitMsg && (
                      <p role="status" className="mt-1.5 text-[11px] text-amber-300">
                        {dailySubmitMsg}
                      </p>
                    )}
                  </div>
                </div>

                {/* Frictionless 1-tap Play Again + Leaderboard */}
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={startFreshDaily}
                    className="min-h-[44px] flex-1 rounded-xl bg-[#EA580C] px-4 py-2 text-xs font-bold text-white transition hover:bg-orange-500 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-amber-400"
                  >
                    Play Again
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLeaderboardTab("daily");
                      setLeaderboardOpen(true);
                    }}
                    className="min-h-[44px] rounded-xl border border-[#4A362A] bg-[#261C16] px-4 py-2 text-xs font-semibold text-amber-100 hover:bg-[#34261E] focus-visible:outline-2 focus-visible:outline-amber-400"
                  >
                    View Ranks
                  </button>
                </div>
              </div>
            )}

            {/* Live Feedback Toast (Discoveries & Friendly Dead Ends) */}
            <div
              aria-live="polite"
              className="pointer-events-none relative z-10 mt-auto p-3"
            >
              {feedback && (
                <div
                  key={feedback.id}
                  className={`pointer-events-auto animate-notice-in flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 shadow-xl backdrop-blur-md ${
                    feedback.kind === "new"
                      ? "border-amber-400/60 bg-[#2A1B11]/95 text-amber-50"
                      : feedback.kind === "dead-end"
                        ? "border-[#4A362A] bg-[#1A1411]/95 text-[#D6C3B0]"
                        : "border-orange-500/40 bg-[#221712]/95 text-amber-50"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="text-2xl leading-none" aria-hidden="true">
                      {feedback.emoji}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold sm:text-sm">{feedback.title}</p>
                      <p className="line-clamp-2 text-[11px] text-[#D6C3B0]">{feedback.subtitle}</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {feedback.itemId && (
                      <button
                        type="button"
                        onClick={() => setInspectedItemId(feedback.itemId!)}
                        aria-label="Inspect dish details"
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#4A362A] bg-[#2D2018] text-amber-200 hover:bg-[#3C2B20] focus-visible:outline-2 focus-visible:outline-amber-400"
                      >
                        <Info className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setFeedback(null)}
                      aria-label="Dismiss notification"
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[#B8A494] hover:text-amber-100 focus-visible:outline-2 focus-visible:outline-amber-400"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Unlimited Free Hint Banner (Built ONLY from owned items) */}
          {activeHint && (
            <div
              role="status"
              className="animate-notice-in flex shrink-0 flex-col gap-2 rounded-2xl border border-amber-400/45 bg-amber-950/35 px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between sm:gap-2.5"
            >
              <div className="flex min-w-0 flex-1 items-start gap-2.5">
                <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <div className="min-w-0">
                  <p className="font-bold text-amber-100">
                    Chef&apos;s Nudge: Start with {activeHint.anchorEmoji} {activeHint.anchorName}
                    {activeHint.isChapterPriority ? " (Chapter Goal)" : ""}
                  </p>
                  <p className="mt-0.5 text-[#E6D5C3]">
                    {activeHint.nudgeText}{" "}
                    <span className="text-amber-300">
                      Pair it with one of your {activeHint.partnerCategoryLabel.toLowerCase()}.
                    </span>
                  </p>
                </div>
              </div>
              <div className="flex w-full shrink-0 flex-wrap items-center gap-1.5 sm:w-auto">
                <button
                  type="button"
                  onClick={() => {
                    playTapSound(feedbackOpts);
                    setSelectedItemId(activeHint.anchorItemId);
                  }}
                  className="min-h-[36px] rounded-xl bg-amber-500 px-2.5 text-[11px] font-bold text-[#1A120D] hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-amber-300"
                >
                  Select {activeHint.anchorEmoji}
                </button>
                {activeHint.availableCount > 1 && (
                  <button
                    type="button"
                    onClick={handleRequestHint}
                    className="min-h-[36px] rounded-xl border border-amber-400/40 bg-[#261B12] px-2.5 text-[11px] font-semibold text-amber-200 hover:bg-[#352518] focus-visible:outline-2 focus-visible:outline-amber-300"
                  >
                    Another Nudge
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveHint(null)}
                  aria-label="Close hint"
                  className="ml-auto flex h-8 w-8 items-center justify-center rounded-lg text-amber-200/80 hover:text-amber-50 focus-visible:outline-2 focus-visible:outline-amber-300 sm:ml-0"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </section>

        {/* RIGHT SIDEBAR: full drag-first Pantry on desktop & large screens (phones use the bottom tray) */}
        <div className="relative hidden min-h-0 lg:flex">
          <aside
            aria-label="Kitchen pantry inventory"
            className="flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden rounded-3xl border border-[#3B2B22] bg-[#1A130F] shadow-xl"
          >
            <div className="flex min-h-0 flex-1 flex-col">
              {/* Active Selection / Action Bar */}
              <div className="border-b border-[#34251D] bg-[#211712] px-3 py-2.5">
                {selectedItem ? (
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5 text-xs">
                      <span className="truncate rounded-lg bg-orange-500/25 px-2 py-1 font-bold text-amber-100">
                        {selectedItem.emoji} {selectedItem.name}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedItemId(null)}
                      className="min-h-[34px] shrink-0 rounded-lg border border-[#4A362A] bg-[#2B1F18] px-2.5 text-[11px] font-semibold text-amber-100 hover:bg-[#3A2A20] focus-visible:outline-2 focus-visible:outline-amber-400"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <div className="min-w-0">
                        <h2 className="truncate text-xs font-extrabold tracking-wide text-amber-50 uppercase">
                          {mode === "daily" ? "Daily Pantry" : "Kitchen Pantry"}
                        </h2>
                        <p className="truncate text-[11px] text-[#C8B6A6]">
                          {mode === "daily"
                            ? `${dailyOwnedIds.length} ready`
                            : `${progress.discoveredIds.length}/${TOTAL_ITEMS} · ${remainingUndiscovered} left`}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleRequestHint}
                      className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl border border-amber-400/45 bg-amber-500/15 px-2.5 text-xs font-bold text-amber-200 transition hover:bg-amber-500/25 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-amber-400"
                    >
                      <Lightbulb className="h-3.5 w-3.5 text-amber-400" />
                      <span>Hint</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Category Filter Pills & Search */}
              <div className="space-y-2 border-b border-[#30221B] px-3 py-2">
                <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                  <button
                    type="button"
                    onClick={() => setCategoryFilter("all")}
                    className={`min-h-[32px] shrink-0 rounded-lg px-2.5 text-[11px] font-semibold transition focus-visible:outline-2 focus-visible:outline-amber-400 ${
                      categoryFilter === "all"
                        ? "bg-[#EA580C] text-white"
                        : "border border-[#3B2B22] bg-[#140F0D] text-[#C8B6A6] hover:text-amber-100"
                    }`}
                  >
                    All ({activeOwnedIds.length})
                  </button>
                  {(Object.keys(CATEGORY_META) as ItemCategory[]).map((cat) => {
                    const count = activeOwnedIds.filter((id) => ITEM_BY_ID[id]?.category === cat).length;
                    if (count === 0) return null;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategoryFilter(cat)}
                        className={`min-h-[32px] shrink-0 rounded-lg px-2.5 text-[11px] font-semibold transition focus-visible:outline-2 focus-visible:outline-amber-400 ${
                          categoryFilter === cat
                            ? "bg-[#EA580C] text-white"
                            : "border border-[#3B2B22] bg-[#140F0D] text-[#C8B6A6] hover:text-amber-100"
                        }`}
                      >
                        {CATEGORY_META[cat].shortLabel} ({count})
                      </button>
                    );
                  })}
                </div>

                {activeOwnedIds.length > 8 && (
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#8E7A6A]" />
                    <input
                      type="search"
                      value={pantryQuery}
                      onChange={(e) => setPantryQuery(e.target.value)}
                      placeholder="Filter pantry…"
                      aria-label="Filter discovered ingredients"
                      className="w-full rounded-xl border border-[#3B2B22] bg-[#140F0D] py-1.5 pr-3 pl-8 text-xs text-amber-50 placeholder:text-[#8E7A6A] focus:border-orange-500 focus:outline-none"
                    />
                  </div>
                )}
              </div>

              {/* Scrollable Pantry Grid */}
              <div className="flex-1 overflow-y-auto overscroll-contain p-2.5">
                {pantryItems.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#9C8775]">
                    No discovered ingredients match this filter.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    {pantryItems.map((item) => {
                      const isSelected = selectedItemId === item.id;
                      const isKnownDeadEndWithSelected =
                        selectedItemId !== null &&
                        deadEndSet.has(makePairKey(selectedItemId, item.id));

                      return (
                        <div key={item.id} className="group relative flex">
                          <button
                            type="button"
                            onPointerDown={(e) => handleStartPointerDrag(e, "pantry", item.id)}
                            onClick={() => handleSelectOrCombine(item.id)}
                            aria-pressed={isSelected}
                            aria-label={`${item.name}. ${
                              isSelected
                                ? "Selected. Tap another item to combine."
                                : selectedItemId
                                  ? `Combine with ${selectedItem?.name ?? "selected item"}.`
                                  : "Drag to workspace or tap to select."
                            }`}
                            style={{ touchAction: "pan-y" }}
                            className={`flex min-h-[46px] w-full touch-pan-y items-center gap-2 rounded-xl border px-2.5 py-2 pr-8 text-left text-xs font-semibold select-none transition active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-amber-400 ${
                              isSelected
                                ? "border-amber-400 bg-[#3B2114] text-amber-50 ring-2 ring-amber-400/50"
                                : isKnownDeadEndWithSelected
                                  ? "border-[#32241D] bg-[#16110E] text-[#8E7A6A]"
                                  : "border-[#3B2B22] bg-[#241A14] text-amber-50 hover:border-orange-500/50 hover:bg-[#2F2119]"
                            }`}
                          >
                            <span className="shrink-0 text-lg leading-none" aria-hidden="true">
                              {item.emoji}
                            </span>
                            <span className="min-w-0 flex-1 truncate">{item.name}</span>
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setInspectedItemId(item.id);
                            }}
                            aria-label={`Inspect ${item.name}`}
                            className="absolute top-1/2 right-1 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[#9C8775] opacity-80 transition hover:bg-[#3A2A20] hover:text-amber-200 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-amber-400"
                          >
                            <Info className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Non-spoiling undiscovered count badge */}
                {mode === "kitchen" && remainingUndiscovered > 0 && (
                  <div className="mt-3 flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#3B2B22] bg-[#140F0D] px-3 py-2 text-[11px] text-[#A99584]">
                    <Sparkles className="h-3.5 w-3.5 text-orange-400" />
                    <span>
                      {remainingUndiscovered} secret{" "}
                      {remainingUndiscovered === 1 ? "recipe" : "recipes"} left
                    </span>
                  </div>
                )}
              </div>
            </div>
          </aside>
        </div>

        {/* PHONE-ONLY BOTTOM SLIDE-UP PANTRY TRAY (tap-to-place/combine; drag-down-to-remove drop target) */}
        <div
          ref={mobileTrayRef}
          className={`relative z-20 -mx-2 shrink-0 overflow-hidden rounded-t-3xl border-t border-x px-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-10px_30px_rgba(0,0,0,0.65)] transition-colors duration-150 sm:-mx-4 lg:hidden ${
            isPhoneRemovalDrag
              ? dragState?.overRemovalTray
                ? "border-amber-400 bg-[#3B1E10]"
                : "border-orange-500/80 bg-[#26160E]"
              : "border-[#3E2D23] bg-[#1A130F]"
          }`}
        >
          {/* Visible Handle & Always-Reachable Tray Controls */}
          <div className="px-3 pt-2 pb-1.5">
            <div className="mx-auto mb-1.5 h-1 w-10 rounded-full bg-[#5C4436]" aria-hidden="true" />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => toggleMobileTray()}
                aria-expanded={effectiveMobileTrayExpanded}
                aria-controls="mobile-pantry-tray-body"
                aria-label={
                  effectiveMobileTrayExpanded
                    ? "Collapse pantry tray"
                    : "Expand pantry tray to pick ingredients"
                }
                className="flex min-h-[44px] min-w-0 flex-1 items-center justify-between gap-2 rounded-2xl border border-[#3F2D23] bg-[#241A14] px-3 py-1.5 text-left transition hover:bg-[#2F2119] active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-amber-400"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EA580C]/20 text-orange-400"
                    aria-hidden="true"
                  >
                    {effectiveMobileTrayExpanded ? (
                      <ChevronDown className="h-4 w-4" />
                    ) : (
                      <ChevronUp className="h-4 w-4" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-extrabold tracking-wide text-amber-50 uppercase">
                      {isPhoneRemovalDrag
                        ? dragState?.overRemovalTray
                          ? "Release to Remove"
                          : "Drop Here to Remove"
                        : mode === "daily"
                          ? "Daily Pantry"
                          : "Pantry"}
                    </p>
                    <p className="truncate text-[11px] text-[#C8B6A6]">
                      {mode === "daily"
                        ? `${dailyOwnedIds.length} ready`
                        : `${progress.discoveredIds.length}/${TOTAL_ITEMS} · ${remainingUndiscovered} undiscovered`}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 rounded-lg border border-[#4A362A] bg-[#1A130F] px-2 py-0.5 text-[11px] font-bold text-amber-200">
                  {effectiveMobileTrayExpanded ? "Hide" : "Open"}
                </span>
              </button>

              {selectedItem && !isPhoneRemovalDrag && (
                <button
                  type="button"
                  onClick={() => {
                    playTapSound(feedbackOpts);
                    setSelectedItemId(null);
                    setTrayAnnouncement(`Cleared selection of ${selectedItem.name}.`);
                  }}
                  aria-label={`Clear selected ingredient ${selectedItem.name}`}
                  className="inline-flex min-h-[44px] max-w-[116px] shrink-0 items-center gap-1 rounded-2xl border border-amber-400/70 bg-[#3B2114] px-2.5 text-xs font-bold text-amber-100 transition active:scale-95 focus-visible:outline-2 focus-visible:outline-amber-400"
                >
                  <span aria-hidden="true">{selectedItem.emoji}</span>
                  <X className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                </button>
              )}

              <button
                type="button"
                onClick={handleRequestHint}
                aria-label="Get a free hint"
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1 rounded-2xl border border-amber-400/45 bg-amber-500/15 px-3 text-xs font-bold text-amber-200 transition hover:bg-amber-500/25 active:scale-95 focus-visible:outline-2 focus-visible:outline-amber-400"
              >
                <Lightbulb className="h-4 w-4 text-amber-400" />
                <span>Hint</span>
              </button>
            </div>
          </div>

          {/* Collapsible / Auto-Expandable Tray Body */}
          <div
            id="mobile-pantry-tray-body"
            aria-hidden={!effectiveMobileTrayExpanded}
            className={`overflow-hidden transition-[max-height,opacity] duration-200 ease-out ${
              effectiveMobileTrayExpanded
                ? "max-h-[52dvh] opacity-100"
                : "pointer-events-none max-h-0 opacity-0"
            }`}
          >
            {isPhoneRemovalDrag ? (
              <div className="px-3 pt-1 pb-3">
                <div
                  className={`flex min-h-[124px] flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed px-4 py-5 text-center transition-colors duration-150 ${
                    dragState?.overRemovalTray
                      ? "border-amber-300 bg-orange-500/25 text-amber-50"
                      : "border-orange-500/60 bg-[#16100D]/80 text-amber-100"
                  }`}
                >
                  <Trash2
                    className={`h-6 w-6 transition-transform duration-150 ${
                      dragState?.overRemovalTray
                        ? "scale-110 text-amber-300"
                        : "text-orange-400"
                    }`}
                    aria-hidden="true"
                  />
                  <p className="text-sm font-bold">
                    {dragState?.overRemovalTray
                      ? `Release to return ${draggedItem?.name ?? "item"} to pantry`
                      : `Drop ${draggedItem?.name ?? "item"} here to remove`}
                  </p>
                  <p className="text-[11px] text-[#C8B6A6]">
                    Release anywhere else to keep it on the board
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex max-h-[50dvh] flex-col border-t border-[#30221B]">
                {/* Category Filter Pills & Search */}
                <div className="space-y-2 border-b border-[#30221B] px-3 py-2">
                  <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                    <button
                      type="button"
                      tabIndex={effectiveMobileTrayExpanded ? 0 : -1}
                      onClick={() => setCategoryFilter("all")}
                      className={`min-h-[36px] shrink-0 rounded-xl px-3 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-amber-400 ${
                        categoryFilter === "all"
                          ? "bg-[#EA580C] text-white"
                          : "border border-[#3B2B22] bg-[#140F0D] text-[#C8B6A6] hover:text-amber-100"
                      }`}
                    >
                      All ({activeOwnedIds.length})
                    </button>
                    {(Object.keys(CATEGORY_META) as ItemCategory[]).map((cat) => {
                      const count = activeOwnedIds.filter(
                        (id) => ITEM_BY_ID[id]?.category === cat,
                      ).length;
                      if (count === 0) return null;
                      return (
                        <button
                          key={cat}
                          type="button"
                          tabIndex={effectiveMobileTrayExpanded ? 0 : -1}
                          onClick={() => setCategoryFilter(cat)}
                          className={`min-h-[36px] shrink-0 rounded-xl px-3 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-amber-400 ${
                            categoryFilter === cat
                              ? "bg-[#EA580C] text-white"
                              : "border border-[#3B2B22] bg-[#140F0D] text-[#C8B6A6] hover:text-amber-100"
                          }`}
                        >
                          {CATEGORY_META[cat].shortLabel} ({count})
                        </button>
                      );
                    })}
                  </div>

                  {activeOwnedIds.length > 8 && (
                    <div className="relative">
                      <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#8E7A6A]" />
                      <input
                        type="search"
                        tabIndex={effectiveMobileTrayExpanded ? 0 : -1}
                        value={pantryQuery}
                        onChange={(e) => setPantryQuery(e.target.value)}
                        placeholder="Filter pantry…"
                        aria-label="Filter discovered ingredients"
                        className="min-h-[40px] w-full rounded-xl border border-[#3B2B22] bg-[#140F0D] py-1.5 pr-3 pl-8 text-xs text-amber-50 placeholder:text-[#8E7A6A] focus:border-orange-500 focus:outline-none"
                      />
                    </div>
                  )}
                </div>

                {/* Scrollable Touch-Friendly Ingredient Grid (tap-to-place & combine, no drag) */}
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
                  {pantryItems.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[#9C8775]">
                      No discovered ingredients match this filter.
                    </p>
                  ) : (
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                      {pantryItems.map((item) => {
                        const isSelected = selectedItemId === item.id;
                        const isKnownDeadEndWithSelected =
                          selectedItemId !== null &&
                          deadEndSet.has(makePairKey(selectedItemId, item.id));

                        return (
                          <button
                            key={item.id}
                            type="button"
                            tabIndex={effectiveMobileTrayExpanded ? 0 : -1}
                            onClick={() => handlePhoneTrayItemTap(item.id)}
                            aria-pressed={isSelected}
                            aria-label={`${item.name}. ${
                              isSelected
                                ? "Selected. Tap again to clear selection."
                                : selectedItemId
                                  ? `Tap to combine with ${selectedItem?.name ?? "selected item"}.`
                                  : tokens.length === 1 && tokens[0].itemId !== item.id
                                    ? `Tap to combine with ${ITEM_BY_ID[tokens[0].itemId]?.name ?? "item on workspace"}.`
                                    : "Tap to place on workspace."
                            }`}
                            className={`flex min-h-[68px] flex-col items-center justify-center gap-1 rounded-2xl border px-2 py-2 text-center transition active:scale-95 focus-visible:outline-2 focus-visible:outline-amber-400 ${
                              isSelected
                                ? "border-amber-400 bg-[#3B2114] text-amber-50 ring-2 ring-amber-400/70 shadow-md shadow-amber-950/60"
                                : isKnownDeadEndWithSelected
                                  ? "border-[#32241D] bg-[#15100D] text-[#8E7A6A]"
                                  : "border-[#3B2B22] bg-[#241A14] text-amber-50 hover:border-orange-500/50 hover:bg-[#2F2119]"
                            }`}
                          >
                            <span className="text-2xl leading-none" aria-hidden="true">
                              {item.emoji}
                            </span>
                            <span className="w-full truncate text-[11px] leading-tight font-semibold">
                              {item.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Non-spoiling undiscovered count badge */}
                  {mode === "kitchen" && remainingUndiscovered > 0 && (
                    <div className="mt-3 flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#3B2B22] bg-[#140F0D] px-3 py-2 text-[11px] text-[#A99584]">
                      <Sparkles className="h-3.5 w-3.5 text-orange-400" />
                      <span>
                        {remainingUndiscovered} undiscovered{" "}
                        {remainingUndiscovered === 1 ? "item" : "items"} remaining
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Floating Pointer Drag Ghost (centered on the large icon) */}
      {dragState?.active && draggedItem && (
        <div
          aria-hidden="true"
          style={{
            left: dragState.currentX,
            top: dragState.currentY,
          }}
          className="pointer-events-none fixed z-50 flex -translate-x-1/2 -translate-y-[40%] scale-110 flex-col items-center"
        >
          <span className="text-4xl leading-none drop-shadow-[0_8px_18px_rgba(234,88,12,0.55)] sm:text-[2.75rem]">
            {draggedItem.emoji}
          </span>
          <span className="mt-0.5 max-w-[88px] truncate text-center text-[10px] leading-tight font-semibold text-amber-100 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] sm:text-[11px]">
            {draggedItem.name}
          </span>
        </div>
      )}

      {/* Modals */}
      <ChaptersModal
        open={chaptersOpen}
        onClose={() => setChaptersOpen(false)}
        statuses={chapterStatuses}
        discoveredSet={kitchenDiscoveredSet}
      />

      <ChapterUnlockOverlay
        completedChapter={unlockCelebration?.completed ?? null}
        nextChapter={unlockCelebration?.next ?? null}
        onDismiss={() => setUnlockCelebration(null)}
      />

      <DiscoveryLogModal
        open={logOpen}
        onClose={() => setLogOpen(false)}
        attempts={progress.attempts}
        discoveredCount={progress.discoveredIds.length}
        totalItems={TOTAL_ITEMS}
        onInspectItem={(id) => setInspectedItemId(id)}
      />

      {leaderboardOpen && (
        <LeaderboardModal
          key={`${leaderboardTab}-${displayName}`}
          open={leaderboardOpen}
          onClose={() => setLeaderboardOpen(false)}
          initialBoard={leaderboardTab}
          localDateKey={localDateKey}
          guestId={guestId}
          displayName={displayName}
          isSignedIn={Boolean(user)}
          discoveredCount={progress.discoveredIds.length}
          chaptersCompleted={chaptersCompletedCount}
          totalItems={TOTAL_ITEMS}
          onDisplayNameSaved={handleDisplayNameSaved}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          key={displayName}
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          user={user}
          displayName={displayName}
          guestId={guestId}
          onDisplayNameSaved={handleDisplayNameSaved}
          onResetProgress={handleResetProgress}
        />
      )}

      {inspectedItemId && (
        <ItemDetailModal
          key={inspectedItemId}
          itemId={inspectedItemId}
          onClose={() => setInspectedItemId(null)}
          attempts={progress.attempts}
          onPlaceOnWorkspace={(id) => {
            playTapSound(feedbackOpts);
            placeItemOnWorkspace(id);
          }}
        />
      )}
    </div>
  );
}
