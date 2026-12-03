let ctx: AudioContext | null = null;

function getContext() {
  if (!ctx) {
    ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function tone(freq: number, start: number, duration: number, peak = 0.12) {
  const c = getContext();
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = "sine";
  osc.frequency.value = freq;
  const t0 = c.currentTime + start;
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(peak, t0 + 0.04);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

/** Two soft ascending notes — a light "notice me" cue, not an alarm. */
export function playWarningChime() {
  try {
    tone(660, 0, 0.22, 0.1);
    tone(784, 0.14, 0.26, 0.1);
  } catch {
    /* audio unsupported/blocked — fail silently */
  }
}

/** A slightly fuller three-note phrase for the intervention state. */
export function playInterventionChime() {
  try {
    tone(587, 0, 0.2, 0.12);
    tone(494, 0.15, 0.2, 0.12);
    tone(659, 0.32, 0.3, 0.12);
  } catch {
    /* audio unsupported/blocked — fail silently */
  }
}

/** A single warm note for returning to good posture. */
export function playGoodChime() {
  try {
    tone(523, 0, 0.3, 0.08);
  } catch {
    /* audio unsupported/blocked — fail silently */
  }
}
