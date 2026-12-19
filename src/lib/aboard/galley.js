// The RV's galley bench, worked: E lights the hob under the pressure pot, its gauge climbs, and E again lets it off,
// right when the needle is in the green; too soon and it is not ready, too late and it is let off anyway, past the
// red and it blows its valve on its own. Then it rests and is cold again. Pure: a state in, a new state out; the
// steam, the hob's glow and the needle are drawn from it (src/components/universe/aboard/rvBench.js).
//
//   GALLEY: { rise (a second, the pressure heating), fall (cooling), band [lo, hi] (the green), blow (the valve),
//     rest (s after a batch or a blow before it is cold) }
//   newGalley() → state { phase: 'cold' | 'heating' | 'done' | 'late' | 'blown', pressure 0…1, since, batches }
//   stepGalley(state, dt) → { state, events }: 'ready' (into the green), 'blown' (past the valve), 'cold' (rested)
//   pressGalley(state) → { state, event: 'lit' | 'early' | 'done' | 'late' | null }
//   steamOf(state) → 0…1, how much steam is off it; hobOf(state) → 0…1, the burner's glow

export const GALLEY = Object.freeze({ rise: 0.14, fall: 0.25, band: Object.freeze([0.62, 0.78]), blow: 0.95, rest: 3 });

const inGreen = (p) => p >= GALLEY.band[0] && p <= GALLEY.band[1];

export const newGalley = () => ({ phase: 'cold', pressure: 0, since: 0, batches: 0 });

export function stepGalley(st, dt) {
  const h = Math.max(0, dt || 0);
  const events = [];
  const since = st.since + h;
  if (st.phase === 'heating') {
    // (a little slower as it nears the top, as a pot's does)
    const pressure = Math.min(1, st.pressure + GALLEY.rise * h * (1 - 0.35 * st.pressure));
    if (!inGreen(st.pressure) && inGreen(pressure) && st.pressure < GALLEY.band[0]) events.push('ready');
    if (pressure >= GALLEY.blow) {
      events.push('blown');
      return { state: { ...st, phase: 'blown', pressure, since: 0 }, events };
    }
    return { state: { ...st, pressure, since }, events };
  }
  const pressure = Math.max(0, st.pressure - GALLEY.fall * h);
  if (st.phase !== 'cold' && since >= GALLEY.rest) {
    events.push('cold');
    return { state: { ...st, phase: 'cold', pressure, since: 0 }, events };
  }
  return { state: { ...st, pressure, since }, events };
}

export function pressGalley(st) {
  if (st.phase === 'cold') return { state: { ...st, phase: 'heating', since: 0 }, event: 'lit' };
  if (st.phase !== 'heating') return { state: st, event: null };
  if (st.pressure < GALLEY.band[0]) return { state: st, event: 'early' };
  if (inGreen(st.pressure)) return { state: { ...st, phase: 'done', since: 0, batches: st.batches + 1 }, event: 'done' };
  return { state: { ...st, phase: 'late', since: 0 }, event: 'late' };
}

export function steamOf(st) {
  if (st.phase === 'heating') return Math.max(0, st.pressure - 0.45) * 0.5;
  if (st.phase === 'cold') return 0;
  // (let off: a burst that dies away, a blown valve's the strongest)
  const burst = st.phase === 'blown' ? 1 : st.phase === 'done' ? 0.8 : 0.6;
  return burst * Math.exp(-st.since * 1.4);
}

export const hobOf = (st) => (st.phase === 'heating' ? 1 : Math.max(0, 1 - st.since / 1.5) * (st.phase === 'cold' ? 0 : 1));
