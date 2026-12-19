// The Falcon's engineering station, worked: three alignments in turn (the coolant's flow, the power's routing, the
// hyperdrive motivator), each a needle turned into its band and locked there. The needles start where the ship is (the
// coolant at the shields' charge, the power at what is left of the hull), so a hurt ship reads hurt; a lock outside the
// band is a fault (the band moves); the third lock sends the shields to full and mends some of the hull's wear, on the
// live ship, by the caller. Pure: a state in, a new state out.
//
//   STEPS: [{ id, name }] the three, in order
//   DIAG: { band (half its width), rate (a second, the needle turned), drift (the needle's own wander), patch (the
//     most hull wear one cycle mends), flash (s, a fault's red) }
//   newDiagnostic({ shield 0…100, wear 0…1, seed }) → state { step, dial, targets, locked, faults, done, shield, wear, seed, t, flash }
//   needle(state) → 0…1, the needle as drawn and as locked (the dial and its wander)
//   inBand(state) → whether the needle is in the step's band
//   turn(state, dir, dt) → the needle turned (dir −1…1), the clock on
//   tick(state, dt) → the clock on (the wander, a fault's flash)
//   lock(state) → { state, event: 'locked' | 'fault' | 'done' | null, repair: { shield, wear } | null }
//   lights(state) → per step: 'set' (locked), 'near' (now, in its band), 'hunt' (now, out of it), 'fault' (now, just
//     faulted), 'wait' (not yet)

export const STEPS = Object.freeze([
  Object.freeze({ id: 'coolant', name: 'Coolant flow' }),
  Object.freeze({ id: 'power', name: 'Power routing' }),
  Object.freeze({ id: 'motivator', name: 'Hyperdrive motivator' }),
]);
export const DIAG = Object.freeze({ band: 0.07, rate: 0.5, drift: 0.02, patch: 0.15, flash: 0.6 });

const clamp01 = (v) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);
const rnd = (seed, i) => ((Math.imul((seed >>> 0) ^ Math.imul(i + 1, 0x9e3779b1), 0x85ebca6b) >>> 0) / 4294967296);
// (a target well inside the dial, and away from where its needle starts, so every step is a turn)
const targetOf = (seed, i, from) => {
  for (let k = 0; k < 8; k++) {
    const t = 0.18 + 0.64 * rnd(seed, i * 8 + k);
    if (Math.abs(t - from) > 3 * DIAG.band) return t;
  }
  return from > 0.5 ? 0.22 : 0.78;
};
const startOf = (i, shield, wear) => (i === 0 ? clamp01(shield / 100) : i === 1 ? clamp01(1 - wear) : 0.5);

export function newDiagnostic({ shield = 100, wear = 0, seed = 1 } = {}) {
  const s = Number.isFinite(shield) ? Math.min(100, Math.max(0, shield)) : 100;
  const w = clamp01(wear);
  const starts = STEPS.map((_, i) => startOf(i, s, w));
  return { step: 0, dial: starts[0], starts, targets: starts.map((f, i) => targetOf(seed, i, f)), locked: STEPS.map(() => false), faults: 0, done: false, shield: s, wear: w, seed: seed >>> 0 || 1, t: 0, flash: 0 };
}

export const needle = (st) => clamp01(st.dial + (st.done ? 0 : DIAG.drift * Math.sin(st.t * 1.9 + st.step * 2.1)));
export const inBand = (st) => !st.done && Math.abs(needle(st) - st.targets[st.step]) <= DIAG.band;

export const tick = (st, dt) => ({ ...st, t: st.t + Math.max(0, dt || 0), flash: Math.max(0, st.flash - Math.max(0, dt || 0)) });

export function turn(st, dir, dt) {
  if (st.done) return tick(st, dt);
  const d = Math.max(-1, Math.min(1, dir || 0));
  return { ...tick(st, dt), dial: clamp01(st.dial + d * DIAG.rate * Math.max(0, dt || 0)) };
}

export function lock(st) {
  if (st.done) return { state: st, event: null, repair: null };
  if (!inBand(st)) {
    const targets = st.targets.slice();
    targets[st.step] = targetOf(st.seed + st.faults + 1, st.step, needle(st));
    return { state: { ...st, targets, faults: st.faults + 1, flash: DIAG.flash }, event: 'fault', repair: null };
  }
  const locked = st.locked.slice();
  locked[st.step] = true;
  if (st.step + 1 < STEPS.length) {
    const step = st.step + 1;
    return { state: { ...st, locked, step, dial: st.starts[step] }, event: 'locked', repair: null };
  }
  const repair = { shield: Math.max(0, 100 - st.shield), wear: Math.min(st.wear, DIAG.patch) };
  return { state: { ...st, locked, done: true, dial: st.targets[st.step] }, event: 'done', repair };
}

export function lights(st) {
  return STEPS.map((_, i) => {
    if (st.locked[i]) return 'set';
    if (i !== st.step || st.done) return 'wait';
    if (st.flash > 0) return 'fault';
    return inBand(st) ? 'near' : 'hunt';
  });
}
