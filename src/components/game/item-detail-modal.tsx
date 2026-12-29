"use client";

import { useState } from "react";
import Link from "next/link";
import { ChefHat, Sparkles, X } from "lucide-react";
import { CATEGORY_META, ITEM_BY_ID, type GameItem } from "@/lib/game/recipes";
import type { CombinationAttempt } from "@/lib/game/storage";

interface ItemDetailModalProps {
  itemId: string | null;
  onClose: () => void;
  attempts: CombinationAttempt[];
  onPlaceOnWorkspace: (itemId: string) => void;
}

export function ItemDetailModal({
  itemId,
  onClose,
  attempts,
  onPlaceOnWorkspace,
}: ItemDetailModalProps) {
  const [aiNote, setAiNote] = useState<string | null>(null);
  const [aiError, setAiError] = useState<{ code?: string; message: string } | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  if (!itemId) return null;
  const item: GameItem | undefined = ITEM_BY_ID[itemId];
  if (!item) return null;

  const discoveredVia = attempts.filter((a) => a.resultId === item.id);
  const catMeta = CATEGORY_META[item.category];

  async function handleChefNote() {
    if (!item) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch("/api/chef-note", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId: item.id }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        note?: string;
        code?: string;
        message?: string;
      } | null;
      if (res.ok && data?.ok && typeof data.note === "string") {
        setAiNote(data.note);
      } else {
        setAiError({
          code: data?.code,
          message: data?.message || "Chef's note is unavailable right now.",
        });
      }
    } catch {
      setAiError({ message: "Could not fetch chef's tasting note." });
    } finally {
      setAiLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-xs sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="item-detail-title"
      onClick={onClose}
    >
      <div
        className="animate-ember-pop w-full max-w-md rounded-2xl border border-[#4A362A] bg-[#1C1511] p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span
              className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#4A362A] bg-[#140F0D] text-3xl"
              aria-hidden="true"
            >
              {item.emoji}
            </span>
            <div>
              <span
                className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold ${catMeta.accentClass}`}
              >
                {catMeta.label}
              </span>
              <h2 id="item-detail-title" className="mt-1 text-lg font-bold text-amber-50">
                {item.name}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close item details"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#3B2B22] bg-[#261C16] text-amber-100 hover:bg-[#34261E] focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-[#E6D5C3]">{item.description}</p>

        {discoveredVia.length > 0 && (
          <div className="mt-4 rounded-xl border border-[#3B2B22] bg-[#140F0D] p-3">
            <p className="text-[11px] font-semibold tracking-wider text-amber-300 uppercase">
              Your Discovered Recipe
            </p>
            <ul className="mt-1.5 space-y-1">
              {discoveredVia.map((attempt) => {
                const a = ITEM_BY_ID[attempt.itemA];
                const b = ITEM_BY_ID[attempt.itemB];
                if (!a || !b) return null;
                return (
                  <li key={attempt.pairKey} className="text-xs text-[#D6C3B0]">
                    {a.emoji} {a.name} + {b.emoji} {b.name}
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {/* Optional AI Chef's Tasting Note (uses runAppAi server-side) */}
        <div className="mt-4 rounded-xl border border-[#3B2B22] bg-[#140F0D] p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-200">
              <ChefHat className="h-4 w-4 text-orange-400" />
              Chef&apos;s Tasting Note
            </span>
            <button
              type="button"
              onClick={() => void handleChefNote()}
              disabled={aiLoading}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-orange-500/40 bg-orange-950/40 px-2.5 py-1 text-[11px] font-semibold text-orange-200 hover:bg-orange-900/50 focus-visible:outline-2 focus-visible:outline-amber-400 disabled:opacity-60"
            >
              <Sparkles className="h-3 w-3" />
              {aiLoading ? "Simmering…" : aiNote ? "Refresh" : "Ask Chef AI"}
            </button>
          </div>
          {aiNote && <p className="mt-2 text-xs italic text-amber-100">&ldquo;{aiNote}&rdquo;</p>}
          {aiError && (
            <div role="status" className="mt-2 text-xs text-[#C8B6A6]">
              <p>{aiError.message}</p>
              {aiError.code === "unauthenticated" && (
                <Link
                  href="/auth"
                  className="mt-1 inline-block font-semibold text-amber-300 underline underline-offset-2"
                >
                  Sign in to unlock Chef AI notes →
                </Link>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            onPlaceOnWorkspace(item.id);
            onClose();
          }}
          className="mt-4 min-h-[44px] w-full rounded-xl bg-[#EA580C] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-orange-500 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          Place on Prep Table
        </button>
      </div>
    </div>
  );
}
