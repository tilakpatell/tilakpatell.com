// The site's mix, as numbers (pure): how loud each bus is under the master,
// how far the effects and the engines dip under a voice, the ceiling nothing
// passes, and how often a sound may repeat before it wears. lib/audio.js
// builds the buses from it; the players ask the guard. The owner, 2026-12-16:
// “it sounds so annoying and same with the audio”.
//
//   MIX.bus       each bus's level under the master: the voice on top, the
//                 effects under it, the engines (a bus inside the effects)
//                 under those, the music as the settings set it
//   MIX.duck      under a voice: its level (RMS) where the dip starts and
//                 where it is whole, each bus's depth, and how quickly it
//                 comes down and goes back (seconds, setTargetAtTime's)
//   MIX.ceiling   the last stage's ceiling, of full scale (clipCurve)
//   MIX.limiter   the compressor before it, set as a limiter
//   MIX.repeat    { name: { gap, perMinute } }: a sound waits `gap` seconds
//                 after it last played, and plays no more than `perMinute`
//                 times in any minute
//
// heldLevel(held, rms, dt) → the voice's level held through the gaps between
//   its words (falling to a third in MIX.duck.hold seconds), for duckOf
// duckOf(rms, bus) → the bus's gain under a voice this loud (1: none)
// clipCurve(n) → a WaveShaper's curve: the input below about half scale,
//   bent smoothly toward the ceiling above it, never past it
// createRepeatGuard(rules) → { allow(name, now) }: whether it may play now
//   (and, if so, counted as played)

export const MIX = Object.freeze({
  bus: Object.freeze({ voice: 1, effects: 0.85, engines: 0.8 }),
  duck: Object.freeze({ from: 0.006, full: 0.03, depth: Object.freeze({ effects: 0.55, engines: 0.42 }), attack: 0.06, release: 0.45, hold: 0.35, every: 0.05 }),
  ceiling: 0.94,
  limiter: Object.freeze({ threshold: -3, knee: 0, ratio: 20, attack: 0.002, release: 0.15 }),
  repeat: Object.freeze({
    boost: Object.freeze({ gap: 8, perMinute: 4 }),
    flyby: Object.freeze({ gap: 2.5, perMinute: 8 }),
    tieScream: Object.freeze({ gap: 4, perMinute: 6 }),
  }),
});

export function heldLevel(held, rms, dt) {
  const now = Number.isFinite(rms) ? Math.max(0, rms) : 0;
  const was = Number.isFinite(held) ? held * Math.exp(-Math.max(0, dt) / MIX.duck.hold) : 0;
  const level = Math.max(now, was);
  return level < 1e-4 ? 0 : level;
}

export function duckOf(rms, bus) {
  const depth = MIX.duck.depth[bus] ?? 1;
  if (!(rms > MIX.duck.from)) return 1;
  const k = Math.min(1, (rms - MIX.duck.from) / (MIX.duck.full - MIX.duck.from));
  return 1 + (depth - 1) * k;
}

// (straight up to the knee, then a tanh bend that meets the ceiling without a corner)
export function clipCurve(n = 2049) {
  const c = MIX.ceiling;
  const knee = 0.5;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (2 * i) / (n - 1) - 1;
    const a = Math.abs(x);
    const y = a <= knee ? a : knee + (c - knee) * Math.tanh((a - knee) / (c - knee));
    out[i] = Math.sign(x) * Math.min(c, y);
  }
  return out;
}

export function createRepeatGuard(rules = MIX.repeat) {
  const played = new Map();
  return {
    allow(name, now) {
      const rule = rules[name];
      if (!rule) return true;
      const times = (played.get(name) ?? []).filter((t) => now - t < 60);
      if (times.length && now - times.at(-1) < rule.gap) return false;
      if (times.length >= rule.perMinute) return false;
      times.push(now);
      played.set(name, times);
      return true;
    },
  };
}
