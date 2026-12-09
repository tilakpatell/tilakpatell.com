// What comes and goes in flight, eased: the owner’s rule (2026-12-08,
// “nothing pops in”), asked again (2026-12-09: “the random spawning in of
// the jellyfish and NPC and events”). A ship drops out of hyperspace where
// it is to be: drawn long along its way, set back behind its place and
// flashing, it settles to its size (the purrgil’s arrival, leviathans.js’s
// ARRIVE, every ship’s now). One that leaves runs it the other way: drawn
// out ahead along its way, thinning, gone in a flash. Anything else lights
// and grows in, and out. Pure: the drawing halves read these numbers.
//
// HYPER = { time, out, stretch, from, ahead, thin, flash }: seconds in and
//   seconds out, how many times its length it is drawn at first, how many
//   lengths behind its place it comes from (and ahead of it it goes), how
//   thin it is drawn at the most (of its width), and its flash at the most
// hyperIn(age, out?) → out { k, width, length, back, flash }: a ship `age`
//   seconds after it showed; k 0 … 1 (eased out, a cube), width and length
//   the scales across and along its way, back how many of its lengths it is
//   behind its place, flash how bright; at k 1, as it is
// hyperOut(age, out?) → out { k, width, length, ahead, flash, gone }: one
//   `age` seconds into leaving; k 1 … 0 (eased in, a cube), ahead how many
//   of its lengths it has gone on past where it was, gone once it’s over
// fadeIn(age, time) → 0 … 1: smooth (smoothstep) from 0 at 0 to 1 at `time`
// fadeOut(age, time) → 1 … 0, the same backward

export const HYPER = Object.freeze({ time: 1.4, out: 0.9, stretch: 4, from: 3, ahead: 6, thin: 0.3, flash: 2.5 });

const unit = (v) => (Number.isNaN(v) ? 0 : Math.min(1, Math.max(0, v)));

export const fadeIn = (age, time = 1) => {
  const k = time > 0 ? unit(age / time) : age >= 0 ? 1 : 0;
  return k * k * (3 - 2 * k);
};
export const fadeOut = (age, time = 1) => 1 - fadeIn(age, time);

export function hyperIn(age, out = {}) {
  const t = unit(age / HYPER.time);
  const late = (1 - t) ** 3;
  out.k = 1 - late;
  out.width = HYPER.thin + (1 - HYPER.thin) * out.k;
  out.length = 1 + (HYPER.stretch - 1) * late;
  out.back = late * late * HYPER.from;
  out.flash = late * HYPER.flash;
  return out;
}

export function hyperOut(age, out = {}) {
  const t = unit(age / HYPER.out);
  const gone = t ** 3;
  out.k = 1 - gone;
  out.width = 1 - (1 - HYPER.thin) * gone;
  out.length = 1 + (HYPER.stretch - 1) * gone;
  out.ahead = gone * gone * HYPER.ahead;
  out.flash = gone * HYPER.flash;
  out.gone = age >= HYPER.out;
  return out;
}
