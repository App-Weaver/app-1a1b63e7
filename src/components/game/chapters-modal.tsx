"use client";

import { CheckCircle2, Lock, Sparkles, X } from "lucide-react";
import type { Chapter, ChapterStatus } from "@/lib/game/chapters";
import { ITEM_BY_ID } from "@/lib/game/recipes";

interface ChaptersModalProps {
  open: boolean;
  onClose: () => void;
  statuses: ChapterStatus[];
  discoveredSet: Set<string>;
}

export function ChaptersModal({
  open,
  onClose,
  statuses,
  discoveredSet,
}: ChaptersModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-xs sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="chapters-modal-title"
      onClick={onClose}
    >
      <div
        className="animate-notice-in flex max-h-[86vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#4A362A] bg-[#1A130F] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#3B2B22] px-5 py-4">
          <div>
            <h2 id="chapters-modal-title" className="text-lg font-bold text-amber-50">
              Night Market Chapters
            </h2>
            <p className="text-xs text-[#C8B6A6]">
              Complete each chapter&apos;s goals and signature dish to unlock the next station.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close chapters"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#3B2B22] bg-[#261C16] text-amber-100 hover:bg-[#34261E] focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-5">
          {statuses.map((status) => {
            const { chapter, unlocked, completed, progressPercent, signatureCompleted } = status;
            const sigItem = ITEM_BY_ID[chapter.signatureDishId];

            return (
              <section
                key={chapter.id}
                className={`rounded-2xl border p-4 transition ${
                  completed
                    ? "border-emerald-500/40 bg-emerald-950/20"
                    : unlocked
                      ? "border-orange-500/45 bg-[#241A14]"
                      : "border-[#32241D] bg-[#17110E] opacity-75"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#4A362A] bg-[#140F0D] text-2xl"
                      aria-hidden="true"
                    >
                      {unlocked ? chapter.badgeEmoji : "🔒"}
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold tracking-wider text-orange-400 uppercase">
                          Chapter {chapter.id}
                        </span>
                        {completed && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" /> Complete
                          </span>
                        )}
                        {!unlocked && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#2E221B] px-2 py-0.5 text-[11px] font-medium text-[#B8A494]">
                            <Lock className="h-3 w-3" /> Locked
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-amber-50">{chapter.title}</h3>
                      <p className="text-xs text-[#B8A494]">{chapter.subtitle}</p>
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-xs font-semibold text-amber-300">
                    {progressPercent}%
                  </span>
                </div>

                <div
                  className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#120E0C]"
                  role="progressbar"
                  aria-valuenow={progressPercent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`Chapter ${chapter.id} progress`}
                >
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      completed ? "bg-emerald-500" : "bg-[#EA580C]"
                    }`}
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>

                {unlocked ? (
                  <>
                    <p className="mt-3 text-xs leading-relaxed text-[#D6C3B0]">
                      {chapter.flavorText}
                    </p>
                    <ul className="mt-3 space-y-1.5">
                      {chapter.goals.map((goal) => {
                        const done = discoveredSet.has(goal.itemId);
                        const item = ITEM_BY_ID[goal.itemId];
                        return (
                          <li
                            key={goal.itemId}
                            className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${
                              done
                                ? "border-emerald-500/30 bg-emerald-950/30 text-emerald-200"
                                : "border-[#3B2B22] bg-[#18120E] text-[#E6D5C3]"
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              <span aria-hidden="true">{done ? "✅" : "🔥"}</span>
                              <span>{goal.label}</span>
                            </span>
                            {done && item ? (
                              <span className="font-semibold text-emerald-300">
                                {item.emoji} {item.name}
                              </span>
                            ) : (
                              <span className="text-[11px] text-[#9C8775]">Undiscovered</span>
                            )}
                          </li>
                        );
                      })}
                    </ul>

                    <div
                      className={`mt-2.5 flex items-center justify-between rounded-xl border px-3 py-2.5 text-xs ${
                        signatureCompleted
                          ? "border-amber-400/50 bg-amber-950/40 text-amber-100"
                          : "border-orange-500/35 bg-orange-950/25 text-orange-100"
                      }`}
                    >
                      <span className="flex items-center gap-2 font-semibold">
                        <Sparkles className="h-4 w-4 text-amber-400" />
                        <span>Signature Dish</span>
                      </span>
                      {signatureCompleted && sigItem ? (
                        <span className="font-bold text-amber-300">
                          {sigItem.emoji} {sigItem.name}
                        </span>
                      ) : (
                        <span className="font-medium text-orange-200">
                          ??? (Craft to finish chapter)
                        </span>
                      )}
                    </div>
                  </>
                ) : (
                  <p className="mt-3 text-xs text-[#9C8775]">
                    Finish Chapter {chapter.id - 1}&apos;s goals and signature dish to open this
                    station.
                  </p>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface ChapterUnlockOverlayProps {
  completedChapter: Chapter | null;
  nextChapter: Chapter | null;
  onDismiss: () => void;
}

export function ChapterUnlockOverlay({
  completedChapter,
  nextChapter,
  onDismiss,
}: ChapterUnlockOverlayProps) {
  if (!completedChapter) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="chapter-unlock-title"
      onClick={onDismiss}
    >
      <div
        className="animate-ember-pop w-full max-w-md rounded-3xl border border-amber-500/50 bg-gradient-to-b from-[#2B1D15] to-[#17110D] p-6 text-center shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-400/40 bg-orange-500/20 text-4xl">
          {nextChapter ? nextChapter.badgeEmoji : "👑"}
        </div>
        <p className="mt-3 text-xs font-bold tracking-widest text-amber-400 uppercase">
          Chapter {completedChapter.id} Complete!
        </p>
        <h2 id="chapter-unlock-title" className="mt-1 text-2xl font-bold text-amber-50">
          {nextChapter ? `Unlocked: ${nextChapter.title}` : "Night Market Master!"}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#E6D5C3]">
          {completedChapter.unlockSummary}
        </p>

        {nextChapter && (
          <div className="mt-4 rounded-2xl border border-[#4A362A] bg-[#140F0D] p-3.5 text-left">
            <p className="text-[11px] font-semibold tracking-wider text-orange-400 uppercase">
              New Station · {nextChapter.stationName}
            </p>
            <ul className="mt-2 space-y-1 text-xs text-[#D6C3B0]">
              {nextChapter.goals.map((g) => (
                <li key={g.itemId} className="flex items-center gap-2">
                  <span aria-hidden="true">🔥</span>
                  <span>{g.label}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <button
          type="button"
          onClick={onDismiss}
          className="mt-5 min-h-[46px] w-full rounded-xl bg-[#EA580C] px-5 py-3 text-sm font-bold text-white shadow-lg shadow-orange-950/50 transition hover:bg-orange-500 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          Back to the Wok
        </button>
        <p className="mt-2 text-[11px] text-[#9C8775]">Tap anywhere to continue</p>
      </div>
    </div>
  );
}
