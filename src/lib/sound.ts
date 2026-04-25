/**
 * Web Audio API utility for offline rhythmic alerts.
 * Works 100% offline — generates sound via oscillators, no audio files needed.
 *
 * BROWSER POLICY: AudioContext must be resumed DURING a user gesture (tap/click).
 * Call unlockAudio() on any user click BEFORE you need to play the alarm.
 */

let audioCtx: AudioContext | null = null;

function getContext() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
  }
  return audioCtx;
}

/**
 * Call this inside a click/tap handler to pre-warm the AudioContext.
 * Must be called DURING a user gesture event to satisfy browser autoplay policy.
 */
export async function unlockAudio() {
  try {
    const ctx = getContext();
    if (ctx.state === "suspended") {
      await ctx.resume();
    }
    // Play a silent 0-volume blip to keep context alive
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.001);
  } catch {
    // ignore — audio may not be available on this device
  }
}

/**
 * Plays a pulsed emergency alarm.
 * Requires unlockAudio() to have been called first during a user gesture.
 */
export async function playEmergencyAlarm(durationSeconds = 3) {
  try {
    const ctx = getContext();

    // One more attempt to resume — works if context was already unlocked
    if (ctx.state === "suspended") {
      await ctx.resume();
    }
    if (ctx.state !== "running") return; // still blocked — bail silently

    const startTime = ctx.currentTime;
    const pulseDuration = 0.18;
    const gapDuration = 0.1;
    const totalCycles = Math.floor(durationSeconds / (pulseDuration + gapDuration));

    for (let i = 0; i < totalCycles; i++) {
      const t = startTime + i * (pulseDuration + gapDuration);

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      osc1.type = "sawtooth";
      osc1.frequency.setValueAtTime(880, t);
      osc1.frequency.exponentialRampToValueAtTime(440, t + pulseDuration);

      osc2.type = "square";
      osc2.frequency.setValueAtTime(990, t);
      osc2.frequency.exponentialRampToValueAtTime(495, t + pulseDuration);

      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.25, t + 0.04);
      gain.gain.linearRampToValueAtTime(0, t + pulseDuration);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);

      osc1.start(t);
      osc2.start(t);
      osc1.stop(t + pulseDuration);
      osc2.stop(t + pulseDuration);
    }
  } catch {
    // Silently ignore — audio blocked on this device
  }
}

/**
 * Vibrates phone in SOS Morse pattern (... --- ...)
 */
export function vibrateSOS() {
  if (typeof navigator !== "undefined" && navigator.vibrate) {
    navigator.vibrate([
      200, 100, 200, 100, 200, // S
      300,
      600, 100, 600, 100, 600, // O
      300,
      200, 100, 200, 100, 200, // S
    ]);
  }
}
