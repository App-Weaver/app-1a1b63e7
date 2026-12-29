// Synthesized tactile kitchen audio + haptics (zero external audio files needed)

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === "suspended") {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export interface FeedbackOptions {
  muted: boolean;
  hapticsEnabled: boolean;
}

export function triggerHaptic(pattern: number | number[], enabled: boolean): void {
  if (!enabled || typeof navigator === "undefined" || typeof navigator.vibrate !== "function") {
    return;
  }
  try {
    navigator.vibrate(pattern);
  } catch {
    // Ignore unsupported platforms
  }
}

export function playTapSound(opts: FeedbackOptions): void {
  if (opts.muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(340, now);
  osc.frequency.exponentialRampToValueAtTime(520, now + 0.055);
  gain.gain.setValueAtTime(0.08, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.065);
}

/**
 * Ascending pitch-shifted chime for new discoveries & combo streaks (+1 to +2 semitones per step)
 */
export function playDiscoverySound(streak: number, isNew: boolean, opts: FeedbackOptions): void {
  triggerHaptic(isNew ? [18, 28, 26] : 14, opts.hapticsEnabled);
  if (opts.muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const semitoneShift = Math.min(streak, 10) * 1.5;
  const baseFreq = (isNew ? 440 : 370) * Math.pow(2, semitoneShift / 12);
  const notes = isNew ? [1, 1.25, 1.5] : [1, 1.25];

  notes.forEach((ratio, idx) => {
    const start = now + idx * 0.065;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(baseFreq * ratio, start);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(isNew ? 0.14 : 0.08, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.3);
  });
}

/**
 * Gentle soft sizzle-out thud for dead-end pairs (friendly, non-punishing)
 */
export function playFizzleSound(opts: FeedbackOptions): void {
  triggerHaptic(18, opts.hapticsEnabled);
  if (opts.muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(195, now);
  osc.frequency.exponentialRampToValueAtTime(115, now + 0.12);
  gain.gain.setValueAtTime(0.09, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.15);
}

/**
 * Warm lantern fanfare for completing a chapter or daily special
 */
export function playChapterFanfare(opts: FeedbackOptions): void {
  triggerHaptic([20, 40, 20, 40, 45], opts.hapticsEnabled);
  if (opts.muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  // Pentatonic warm street-market chord
  const freqs = [392, 440, 523.25, 659.25, 783.99];
  freqs.forEach((freq, idx) => {
    const start = now + idx * 0.07;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(0.13, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.45);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.48);
  });
}
