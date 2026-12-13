// The listening post’s dial (Contact’s things to do: “tune the dish to each
// world’s signal”): a band the dial turns along, a signal a world somewhere
// on it, how clear a world’s signal comes in where the dial stands, and when
// it is locked. The sheet that turns it is contactSheets.jsx’s Dish. Pure;
// the clarity’s bounds and shape are proved in proofs/Proofs/ContactDial.lean.
//
//   BAND: the dial’s ends in megahertz; a dial’s place is 0…1 along it
//   STEP: one turn of the fine knob, a share of the band; LOCK: how near a signal locks it (over half a step,
//     so the fine knob always lands on one); WIDTH: how far off a signal is still heard
//   signalsOf(ids) → { [id]: 0…1 }   each world’s place on the band: a slot each, dealt by its name, never
//     within twice WIDTH of another, the same every visit
//   clarity(d, f) → 0…1   (1 − |d − f| / WIDTH)², nought from WIDTH out
//   locked(d, f): |d − f| ≤ LOCK
//   turn(d, n) → the dial n fine steps on, kept on the band
//   mhz(d) → the dial’s reading, “97.48”

export const BAND = Object.freeze([88, 108]);
export const STEP = 0.004;
export const LOCK = STEP * 0.6;
export const WIDTH = 0.03;

// (a name’s hash, FNV-1a: deals the worlds round the band in an order of their own)
const hash = (s) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

export function signalsOf(ids) {
  const n = ids.length;
  const dealt = [...ids].sort((a, b) => hash(a) - hash(b) || (a < b ? -1 : 1));
  // (a slot each, nudged within it by its hash, never nearer its edge than WIDTH)
  const slot = 1 / n;
  const room = Math.max(0, slot / 2 - WIDTH * 1.05);
  return Object.fromEntries(dealt.map((id, k) => [id, (k + 0.5) * slot + (((hash(`${id}~`) % 1000) / 1000) * 2 - 1) * room]));
}

export const clarity = (d, f) => Math.max(0, 1 - Math.abs(d - f) / WIDTH) ** 2;
export const locked = (d, f) => Math.abs(d - f) <= LOCK;
export const turn = (d, n) => Math.min(1, Math.max(0, d + n * STEP));
export const mhz = (d) => (BAND[0] + d * (BAND[1] - BAND[0])).toFixed(2);
