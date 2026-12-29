"use client";

import { useCallback, useEffect, useState } from "react";
import { Award, Check, RefreshCw, Trophy, X } from "lucide-react";
import type { LeaderboardRow } from "@/app/api/leaderboard/route";
import { sanitizeDisplayName } from "@/lib/game/storage";

interface LeaderboardModalProps {
  open: boolean;
  onClose: () => void;
  initialBoard?: "daily" | "all_time";
  localDateKey: string;
  guestId: string;
  displayName: string;
  isSignedIn: boolean;
  discoveredCount: number;
  chaptersCompleted: number;
  totalItems: number;
  onDisplayNameSaved: (name: string) => void;
}

export function LeaderboardModal({
  open,
  onClose,
  initialBoard = "daily",
  localDateKey,
  guestId,
  displayName,
  isSignedIn,
  discoveredCount,
  chaptersCompleted,
  totalItems,
  onDisplayNameSaved,
}: LeaderboardModalProps) {
  const [board, setBoard] = useState<"daily" | "all_time">(initialBoard);
  const [rows, setRows] = useState<LeaderboardRow[]>([]);
  const [configured, setConfigured] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState(displayName);
  const [savingName, setSavingName] = useState(false);
  const [submittingAllTime, setSubmittingAllTime] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const triggerReload = useCallback(() => {
    setLoading(true);
    setReloadNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    void (async () => {
      try {
        const params = new URLSearchParams({
          board,
          date: localDateKey,
          guestId,
        });
        const res = await fetch(`/api/leaderboard?${params.toString()}`, { cache: "no-store" });
        const data = (await res.json()) as {
          configured?: boolean;
          entries?: LeaderboardRow[];
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok) {
          setError(data.error || "Could not load leaderboard.");
          setLoading(false);
          return;
        }
        setError(null);
        setConfigured(data.configured !== false);
        setRows(Array.isArray(data.entries) ? data.entries : []);
      } catch {
        if (!cancelled) setError("Could not reach leaderboard.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, board, localDateKey, guestId, reloadNonce]);

  if (!open) return null;

  async function handleSaveName() {
    const clean = sanitizeDisplayName(nameInput);
    if (!clean) {
      setStatusMsg("Enter 1–24 characters for your chef name.");
      return;
    }
    setSavingName(true);
    setStatusMsg(null);
    try {
      if (isSignedIn) {
        const res = await fetch("/api/profile", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ displayName: clean }),
        });
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        if (!res.ok) {
          setStatusMsg(data?.error || "Could not update name.");
          return;
        }
      } else {
        await fetch("/api/leaderboard", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ guestId, displayName: clean }),
        });
      }
      onDisplayNameSaved(clean);
      setStatusMsg("Chef name updated!");
      triggerReload();
    } catch {
      setStatusMsg("Saved locally. Cloud sync unavailable right now.");
      onDisplayNameSaved(clean);
    } finally {
      setSavingName(false);
    }
  }

  async function handlePostAllTime() {
    const clean = sanitizeDisplayName(nameInput || displayName);
    if (!clean) {
      setStatusMsg("Enter a chef display name above first.");
      return;
    }
    setSubmittingAllTime(true);
    setStatusMsg(null);
    try {
      const score = discoveredCount * 100 + chaptersCompleted * 400;
      const res = await fetch("/api/leaderboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          boardType: "all_time",
          guestId,
          displayName: clean,
          score,
          discoveredCount,
          chaptersCompleted,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        saved?: boolean;
        configured?: boolean;
        error?: string;
      } | null;
      if (!res.ok) {
        setStatusMsg(data?.error || "Could not post rank.");
        return;
      }
      onDisplayNameSaved(clean);
      if (data?.configured === false) {
        setStatusMsg("Leaderboard database is not configured yet.");
      } else {
        setStatusMsg("Posted to Master Chefs leaderboard!");
        triggerReload();
      }
    } catch {
      setStatusMsg("Network error posting score.");
    } finally {
      setSubmittingAllTime(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-xs sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="leaderboard-modal-title"
      onClick={onClose}
    >
      <div
        className="animate-notice-in flex max-h-[86vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#4A362A] bg-[#1A130F] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#3B2B22] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Trophy className="h-5 w-5 text-amber-400" />
            <div>
              <h2 id="leaderboard-modal-title" className="text-lg font-bold text-amber-50">
                Night Market Rankings
              </h2>
              <p className="text-xs text-[#C8B6A6]">
                {board === "daily"
                  ? `Daily Special · ${localDateKey} (local midnight reset)`
                  : "All-Time Master Chefs"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close leaderboard"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#3B2B22] bg-[#261C16] text-amber-100 hover:bg-[#34261E] focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="border-b border-[#3B2B22] px-5 py-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setBoard("daily")}
                className={`min-h-[38px] rounded-xl px-3.5 py-1.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-amber-400 ${
                  board === "daily"
                    ? "bg-[#EA580C] text-white"
                    : "border border-[#3B2B22] bg-[#241A14] text-[#D6C3B0] hover:bg-[#2F221A]"
                }`}
              >
                Today&apos;s Daily
              </button>
              <button
                type="button"
                onClick={() => setBoard("all_time")}
                className={`min-h-[38px] rounded-xl px-3.5 py-1.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-amber-400 ${
                  board === "all_time"
                    ? "bg-[#EA580C] text-white"
                    : "border border-[#3B2B22] bg-[#241A14] text-[#D6C3B0] hover:bg-[#2F221A]"
                }`}
              >
                All-Time Chefs
              </button>
            </div>
            <button
              type="button"
              onClick={triggerReload}
              aria-label="Refresh leaderboard"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#3B2B22] bg-[#241A14] text-[#D6C3B0] hover:bg-[#32241C] focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>

          <div className="mt-3 rounded-xl border border-[#3B2B22] bg-[#140F0D] p-3">
            <label htmlFor="lb-display-name" className="block text-[11px] font-semibold text-amber-300">
              {isSignedIn ? "Your Chef Display Name (Account)" : "Guest Display Name (no sign-in needed)"}
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                id="lb-display-name"
                type="text"
                maxLength={24}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="e.g. MidnightWok"
                className="min-h-[40px] flex-1 rounded-xl border border-[#4A362A] bg-[#1C1511] px-3 text-xs text-amber-50 placeholder:text-[#8E7A6A] focus:border-orange-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void handleSaveName()}
                disabled={savingName}
                className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[#4A362A] bg-[#2B1F18] px-3 text-xs font-semibold text-amber-100 hover:bg-[#3A2A20] focus-visible:outline-2 focus-visible:outline-amber-400 disabled:opacity-60"
              >
                <Check className="h-3.5 w-3.5" />
                {savingName ? "Saving…" : "Save"}
              </button>
            </div>
            {board === "all_time" && (
              <button
                type="button"
                onClick={() => void handlePostAllTime()}
                disabled={submittingAllTime}
                className="mt-2.5 inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#EA580C] px-3 text-xs font-bold text-white transition hover:bg-orange-500 focus-visible:outline-2 focus-visible:outline-amber-400 disabled:opacity-60"
              >
                <Award className="h-4 w-4" />
                {submittingAllTime
                  ? "Posting…"
                  : `Post My Progress (${discoveredCount}/${totalItems} recipes · ${chaptersCompleted}/4 chapters)`}
              </button>
            )}
            {statusMsg && (
              <p role="status" className="mt-2 text-xs text-amber-300">
                {statusMsg}
              </p>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {!configured ? (
            <p className="py-8 text-center text-sm text-[#B8A494]">
              Leaderboard storage will activate once DATABASE_URL is configured.
            </p>
          ) : error ? (
            <p role="alert" className="py-8 text-center text-sm text-rose-400">
              {error}
            </p>
          ) : loading && rows.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#B8A494]">Loading rankings…</p>
          ) : rows.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#B8A494]">
              {board === "daily"
                ? "No chefs on today's board yet. Complete the Daily Special to claim #1!"
                : "No chefs posted yet. Post your kitchen progress above to claim #1!"}
            </p>
          ) : (
            <ol className="space-y-2">
              {rows.map((row) => (
                <li
                  key={row.playerKey}
                  className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs ${
                    row.isCurrentPlayer
                      ? "border-orange-500/60 bg-orange-950/35 text-amber-50"
                      : "border-[#36271F] bg-[#17110D] text-[#E6D5C3]"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`flex h-7 w-7 items-center justify-center rounded-lg font-mono text-xs font-bold ${
                        row.rank === 1
                          ? "bg-amber-500/25 text-amber-300"
                          : row.rank === 2
                            ? "bg-slate-400/20 text-slate-200"
                            : row.rank === 3
                              ? "bg-orange-700/30 text-orange-300"
                              : "bg-[#261C16] text-[#B8A494]"
                      }`}
                    >
                      #{row.rank}
                    </span>
                    <div>
                      <p className="font-semibold text-amber-50">
                        {row.displayName}{" "}
                        {row.isCurrentPlayer && (
                          <span className="ml-1 rounded bg-orange-500/25 px-1.5 py-0.5 text-[10px] font-bold text-orange-200">
                            YOU
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-[#B8A494]">
                        {board === "daily"
                          ? `${row.moves} moves · ${row.seconds}s`
                          : `${row.discoveredCount}/${totalItems} recipes · ${row.chaptersCompleted}/4 chapters`}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-sm font-bold text-amber-300">
                    {row.score.toLocaleString()}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}
