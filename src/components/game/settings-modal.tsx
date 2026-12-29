"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, Check, LogIn, RotateCcw, Settings, Volume2, VolumeX, X } from "lucide-react";
import { SignOutButton } from "@/components/sign-out-button";
import { sanitizeDisplayName, type PlayerSettings } from "@/lib/game/storage";
import type { AuthUserSummary } from "./types";

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: PlayerSettings;
  onUpdateSettings: (next: PlayerSettings) => void;
  user: AuthUserSummary | null;
  displayName: string;
  guestId: string;
  onDisplayNameSaved: (name: string) => void;
  onResetProgress: () => void;
}

export function SettingsModal({
  open,
  onClose,
  settings,
  onUpdateSettings,
  user,
  displayName,
  guestId,
  onDisplayNameSaved,
  onResetProgress,
}: SettingsModalProps) {
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [nameInput, setNameInput] = useState(displayName);
  const [savingName, setSavingName] = useState(false);
  const [nameStatus, setNameStatus] = useState<string | null>(null);

  if (!open) return null;

  async function handleSaveDisplayName() {
    const clean = sanitizeDisplayName(nameInput);
    if (!clean) {
      setNameStatus("Enter 1–24 characters.");
      return;
    }
    setSavingName(true);
    setNameStatus(null);
    try {
      if (user) {
        const res = await fetch("/api/profile", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ displayName: clean }),
        });
        if (!res.ok) {
          const data = (await res.json().catch(() => null)) as { error?: string } | null;
          setNameStatus(data?.error || "Could not save name.");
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
      setNameStatus("Chef display name saved!");
    } catch {
      onDisplayNameSaved(clean);
      setNameStatus("Saved locally.");
    } finally {
      setSavingName(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-xs sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={onClose}
    >
      <div
        className="animate-notice-in flex max-h-[86vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-[#4A362A] bg-[#1A130F] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#3B2B22] px-5 py-4">
          <div className="flex items-center gap-2">
            <Settings className="h-5 w-5 text-amber-400" />
            <h2 id="settings-modal-title" className="text-lg font-bold text-amber-50">
              Kitchen Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#3B2B22] bg-[#261C16] text-amber-100 hover:bg-[#34261E] focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-5">
          {/* Account & Sync */}
          <section className="rounded-2xl border border-[#3B2B22] bg-[#140F0D] p-4">
            <h3 className="text-xs font-bold tracking-wider text-amber-300 uppercase">
              Account &amp; Cloud Sync
            </h3>
            {user ? (
              <div className="mt-2 space-y-3">
                <div>
                  <p className="text-sm font-semibold text-amber-50">{displayName || user.name}</p>
                  <p className="text-xs text-[#B8A494]">{user.email}</p>
                </div>
                <SignOutButton className="min-h-[42px] w-full rounded-xl border border-[#4A362A] bg-[#261C16] px-4 py-2 text-xs font-semibold text-amber-100 transition hover:bg-[#34261E] focus-visible:outline-2 focus-visible:outline-amber-400" />
              </div>
            ) : (
              <div className="mt-2 space-y-3">
                <p className="text-xs leading-relaxed text-[#C8B6A6]">
                  Playing as a guest. Your progress is saved on this device. Sign in anytime to sync
                  your discoveries across devices.
                </p>
                <Link
                  href="/auth"
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[#EA580C] px-4 py-2 text-xs font-bold text-white transition hover:bg-orange-500 focus-visible:outline-2 focus-visible:outline-amber-400"
                >
                  <LogIn className="h-4 w-4" />
                  Sign in or Create Account
                </Link>
              </div>
            )}

            <div className="mt-4 border-t border-[#2E221B] pt-3">
              <label
                htmlFor="settings-display-name"
                className="block text-xs font-semibold text-[#E6D5C3]"
              >
                Leaderboard Display Name
              </label>
              <div className="mt-1.5 flex gap-2">
                <input
                  id="settings-display-name"
                  type="text"
                  maxLength={24}
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="Enter chef name"
                  className="min-h-[40px] flex-1 rounded-xl border border-[#4A362A] bg-[#1C1511] px-3 text-xs text-amber-50 placeholder:text-[#8E7A6A] focus:border-orange-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleSaveDisplayName()}
                  disabled={savingName}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[#4A362A] bg-[#2B1F18] px-3 text-xs font-semibold text-amber-100 hover:bg-[#3A2A20] focus-visible:outline-2 focus-visible:outline-amber-400 disabled:opacity-60"
                >
                  <Check className="h-3.5 w-3.5" />
                  Save
                </button>
              </div>
              {nameStatus && (
                <p role="status" className="mt-1.5 text-xs text-amber-300">
                  {nameStatus}
                </p>
              )}
            </div>
          </section>

          {/* Preferences */}
          <section className="space-y-2.5 rounded-2xl border border-[#3B2B22] bg-[#140F0D] p-4">
            <h3 className="text-xs font-bold tracking-wider text-amber-300 uppercase">
              Kitchen Feedback
            </h3>
            <button
              type="button"
              role="switch"
              aria-checked={!settings.muted}
              onClick={() => onUpdateSettings({ ...settings, muted: !settings.muted })}
              className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-[#32241D] bg-[#1C1511] px-3.5 py-2 text-left text-xs font-medium text-amber-50 hover:bg-[#261C16] focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <span className="flex items-center gap-2">
                {settings.muted ? (
                  <VolumeX className="h-4 w-4 text-[#9C8775]" />
                ) : (
                  <Volume2 className="h-4 w-4 text-orange-400" />
                )}
                Sound Effects
              </span>
              <span className={settings.muted ? "text-[#9C8775]" : "font-bold text-emerald-400"}>
                {settings.muted ? "Off" : "On"}
              </span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={settings.hapticsEnabled}
              onClick={() =>
                onUpdateSettings({ ...settings, hapticsEnabled: !settings.hapticsEnabled })
              }
              className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-[#32241D] bg-[#1C1511] px-3.5 py-2 text-left text-xs font-medium text-amber-50 hover:bg-[#261C16] focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <span>Haptic Vibration</span>
              <span
                className={
                  settings.hapticsEnabled ? "font-bold text-emerald-400" : "text-[#9C8775]"
                }
              >
                {settings.hapticsEnabled ? "On" : "Off"}
              </span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={settings.reducedMotionOverride}
              onClick={() =>
                onUpdateSettings({
                  ...settings,
                  reducedMotionOverride: !settings.reducedMotionOverride,
                })
              }
              className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-[#32241D] bg-[#1C1511] px-3.5 py-2 text-left text-xs font-medium text-amber-50 hover:bg-[#261C16] focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <span>Reduce Animations</span>
              <span
                className={
                  settings.reducedMotionOverride ? "font-bold text-amber-300" : "text-[#9C8775]"
                }
              >
                {settings.reducedMotionOverride ? "Reduced" : "Auto"}
              </span>
            </button>
          </section>

          {/* Reset Progress behind confirmation step */}
          <section className="rounded-2xl border border-rose-500/30 bg-rose-950/15 p-4">
            <h3 className="text-xs font-bold tracking-wider text-rose-300 uppercase">
              Reset Kitchen Progress
            </h3>
            {!confirmingReset ? (
              <div className="mt-2 space-y-2.5">
                <p className="text-xs text-[#D6C3B0]">
                  Start fresh with only the 6 base ingredients, clearing your discovered recipes,
                  chapter progress, and discovery log.
                </p>
                <button
                  type="button"
                  onClick={() => setConfirmingReset(true)}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-rose-500/50 bg-rose-950/40 px-4 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-900/50 focus-visible:outline-2 focus-visible:outline-amber-400"
                >
                  <RotateCcw className="h-4 w-4" />
                  Reset Progress…
                </button>
              </div>
            ) : (
              <div className="mt-2 space-y-3 rounded-xl border border-rose-500/50 bg-[#1B0E0E] p-3">
                <div className="flex items-start gap-2 text-xs text-rose-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                  <p>
                    Are you sure? This permanently clears all discovered dishes, chapter progress,
                    and your discovery log.
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmingReset(false)}
                    className="min-h-[42px] flex-1 rounded-xl border border-[#4A362A] bg-[#261C16] text-xs font-semibold text-amber-100 hover:bg-[#34261E] focus-visible:outline-2 focus-visible:outline-amber-400"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onResetProgress();
                      setConfirmingReset(false);
                      onClose();
                    }}
                    className="min-h-[42px] flex-1 rounded-xl bg-rose-600 text-xs font-bold text-white hover:bg-rose-500 focus-visible:outline-2 focus-visible:outline-amber-400"
                  >
                    Confirm Reset
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
