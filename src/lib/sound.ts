/**
 * Web Audio API utility for offline rhythmic alerts
 */

let audioCtx: AudioContext | null = null;

function getContext() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
  }
  return audioCtx;
}

/**
 * Plays a pulsed emergency alarm locally.
 * Works 100% offline using browser-generated oscillators.
 */
export async function playEmergencyAlarm(durationSeconds = 3) {
  const ctx = getContext();
  if (ctx.state === 'suspended') {
    await ctx.resume();
  }

  const startTime = ctx.currentTime;
  const pulseDuration = 0.2;
  const gapDuration = 0.1;
  const totalCycles = Math.floor(durationSeconds / (pulseDuration + gapDuration));

  for (let i = 0; i < totalCycles; i++) {
    const cycleStartTime = startTime + i * (pulseDuration + gapDuration);
    
    // Create two oscillators for a discordant, urgent sound
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc1.type = "sawtooth";
    osc1.frequency.setValueAtTime(880, cycleStartTime); // A5
    osc1.frequency.exponentialRampToValueAtTime(440, cycleStartTime + pulseDuration);

    osc2.type = "square";
    osc2.frequency.setValueAtTime(990, cycleStartTime); 
    osc2.frequency.exponentialRampToValueAtTime(495, cycleStartTime + pulseDuration);

    gain.gain.setValueAtTime(0, cycleStartTime);
    gain.gain.linearRampToValueAtTime(0.2, cycleStartTime + 0.05);
    gain.gain.linearRampToValueAtTime(0, cycleStartTime + pulseDuration);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);

    osc1.start(cycleStartTime);
    osc2.start(cycleStartTime);
    osc1.stop(cycleStartTime + pulseDuration);
    osc2.stop(cycleStartTime + pulseDuration);
  }
}

/**
 * Native vibration SOS pattern (... --- ...)
 */
export function vibrateSOS() {
  if (typeof navigator !== 'undefined' && navigator.vibrate) {
    // pattern: dot(200), gap(100), dot(200), gap(100), dot(200), gap(300), 
    // dash(600), gap(100), dash(600), gap(100), dash(600), gap(300),
    // dot(200), gap(100), dot(200), gap(100), dot(200)
    navigator.vibrate([200, 100, 200, 100, 200, 300, 600, 100, 600, 100, 600, 300, 200, 100, 200, 100, 200]);
  }
}
