"use client";

import { useState } from "react";
import { BookOpen, Search, Sparkles, X } from "lucide-react";
import { ITEM_BY_ID } from "@/lib/game/recipes";
import type { CombinationAttempt } from "@/lib/game/storage";

interface DiscoveryLogModalProps {
  open: boolean;
  onClose: () => void;
  attempts: CombinationAttempt[];
  discoveredCount: number;
  totalItems: number;
  onInspectItem: (itemId: string) => void;
}

export function DiscoveryLogModal({
  open,
  onClose,
  attempts,
  discoveredCount,
  totalItems,
  onInspectItem,
}: DiscoveryLogModalProps) {
  const [filter, setFilter] = useState<"all" | "discoveries" | "dead-ends">("all");
  const [query, setQuery] = useState("");

  if (!open) return null;

  const normalizedQuery = query.trim().toLowerCase();
  const filtered = attempts.filter((attempt) => {
    if (filter === "discoveries" && !attempt.resultId) return false;
    if (filter === "dead-ends" && attempt.resultId) return false;
    if (!normalizedQuery) return true;
    const itemA = ITEM_BY_ID[attempt.itemA];
    const itemB = ITEM_BY_ID[attempt.itemB];
    const result = attempt.resultId ? ITEM_BY_ID[attempt.resultId] : null;
    const hay = `${itemA?.name ?? ""} ${itemB?.name ?? ""} ${result?.name ?? ""}`.toLowerCase();
    return hay.includes(normalizedQuery);
  });

  const discoveryCount = attempts.filter((a) => a.resultId !== null).length;
  const deadEndCount = attempts.filter((a) => a.resultId === null).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-xs sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="log-modal-title"
      onClick={onClose}
    >
      <div
        className="animate-notice-in flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#4A362A] bg-[#1A130F] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#3B2B22] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-5 w-5 text-amber-400" />
            <div>
              <h2 id="log-modal-title" className="text-lg font-bold text-amber-50">
                Discovery Log
              </h2>
              <p className="text-xs text-[#C8B6A6]">
                {discoveredCount}/{totalItems} items discovered · {deadEndCount} dead ends logged
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close discovery log"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#3B2B22] bg-[#261C16] text-amber-100 hover:bg-[#34261E] focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="border-b border-[#3B2B22] px-5 py-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ["all", `All (${attempts.length})`],
                ["discoveries", `Recipes (${discoveryCount})`],
                ["dead-ends", `Dead Ends (${deadEndCount})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`min-h-[36px] rounded-xl px-3 py-1.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-amber-400 ${
                  filter === key
                    ? "bg-[#EA580C] text-white"
                    : "border border-[#3B2B22] bg-[#241A14] text-[#D6C3B0] hover:bg-[#2F221A]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="relative mt-2.5">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#9C8775]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search ingredients or dishes…"
              aria-label="Search discovery log"
              className="w-full rounded-xl border border-[#3B2B22] bg-[#140F0D] py-2 pr-3 pl-9 text-xs text-amber-50 placeholder:text-[#8E7A6A] focus:border-orange-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {filtered.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#9C8775]">
              {attempts.length === 0
                ? "Combine two ingredients on the prep table to start your kitchen log."
                : "No combinations match that filter."}
            </p>
          ) : (
            <ul className="space-y-2">
              {filtered.map((attempt) => {
                const a = ITEM_BY_ID[attempt.itemA];
                const b = ITEM_BY_ID[attempt.itemB];
                const res = attempt.resultId ? ITEM_BY_ID[attempt.resultId] : null;
                if (!a || !b) return null;

                return (
                  <li
                    key={attempt.pairKey}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs ${
                      res
                        ? "border-emerald-500/30 bg-emerald-950/20"
                        : "border-[#36271F] bg-[#17110D]"
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-1.5 text-amber-50">
                      <span className="rounded-lg bg-[#261C16] px-2 py-1 font-medium">
                        {a.emoji} {a.name}
                      </span>
                      <span className="text-[#9C8775]">+</span>
                      <span className="rounded-lg bg-[#261C16] px-2 py-1 font-medium">
                        {b.emoji} {b.name}
                      </span>
                    </div>

                    {res ? (
                      <button
                        type="button"
                        onClick={() => {
                          onInspectItem(res.id);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-950/60 px-2.5 py-1 font-semibold text-emerald-200 transition hover:bg-emerald-900/60 focus-visible:outline-2 focus-visible:outline-amber-400"
                      >
                        <Sparkles className="h-3 w-3 text-emerald-400" />
                        <span>
                          {res.emoji} {res.name}
                        </span>
                      </button>
                    ) : (
                      <span className="rounded-lg border border-[#4A362A] bg-[#241A14] px-2.5 py-1 font-medium text-[#B8A494]">
                        ✕ Dead end
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
