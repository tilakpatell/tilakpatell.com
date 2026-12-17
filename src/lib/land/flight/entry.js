// A ship's way into a planet's air and out of it again, as one continuous profile read by height:
// the plasma on its leading surfaces, the buffeting, the sky from black to blue, the cloud deck
// passed through, the speed bled off, and below the air's thick part the approach, the flare and
// the touchdown. Leaving is the same profile read upward. The owner, 2026-12-15: “the animation of
// it entering the atmosphere and lingering”. Pure: no three.js. Tested beside.
//
// The heights are a real Earth-like air's (a re-entry glows from about 100 km to 40 km, the heat
// peaks near 70 km, the sky is blue below about 15 km), scaled to the world's own air (`air`, the
// top of its air in metres) so a thin-aired world glows lower; the cloud deck is the world's own.
// The plasma is a lit shell shaped to the hull (the draw's), not a card: this says only how hot.
//
//   ENTRY → the profile's heights for a 100 km air
//   PHASES → the phases in order, going down
//   entryAt(height, { air, cloud: [low, high], hull, kind, leaving, ground }) → {
//     phase, plasma 0…1, buffet (m of shake at the camera), sky 0…1 (0 black, 1 the day's blue),
//     inCloud 0…1, speed m/s, flare 0…1 }
//     height: metres above the datum; ground: the ground's height under the ship (for the
//     approach, flare and touchdown); hull: metres long (a big hull shakes less, slows sooner)
//   entryProgress(height, { …entryAt's, ready }) → { phase, through 0…1, skippable }: for the game's
//     screens; ready: the world below has loaded (the loading gate passed)
//   canEnter(kind, hulls) → ['land'] for a ship that sets down itself, ['hover', 'setdown'] for a
//     hull too big for a bay (the Star Destroyer), [] for what does not fly

export const ENTRY = Object.freeze({
  air: 100000, // m: the top of the air the heights are given for
  hot: 70000, // m: where the plasma peaks
  cool: 40000, // m: where the plasma is gone
  blue: 15000, // m: below this the sky is the day's blue
  orbital: 7800, // m/s: the speed a ship comes in at
  approach: 1500, // m above the ground: the approach begins
  flare: 40, // m above the ground (for a 10 m hull): the flare begins
  cloud: Object.freeze([2000, 8000]), // m: a cloud deck when the world gives none
});

export const PHASES = Object.freeze(['space', 'interface', 'plasma', 'blackout-over', 'descent', 'cloud', 'approach', 'flare', 'touchdown']);

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// how fast a hull flies once the air has slowed it (about its cruise; a capital ship, slower)
export const cruiseOf = (hull) => (hull >= 500 ? 120 : hull >= 100 ? 160 : 220);

export function entryAt(height, { air = ENTRY.air, cloud = ENTRY.cloud, hull = 10, leaving = false, ground = 0 } = {}) {
  const k = air / ENTRY.air; // (the world's air against Earth's)
  const top = air;
  const hot = ENTRY.hot * k;
  const cool = ENTRY.cool * k;
  const blue = ENTRY.blue * k;
  const agl = Math.max(0, height - ground);
  const size = Math.max(1, hull / 10);

  // the plasma: rising from the top of the air, peaking at `hot`, gone by `cool`; a climb out is
  // slow in the thick air and fast only where it is thin, so it glows faintly (a tenth)
  const rise = smooth(top, hot, height);
  const fall = smooth(cool, hot, height);
  const plasma = clamp01(Math.min(rise, fall) * (leaving ? 0.1 : 1));

  // the sky: black above the air, the day's blue below `blue`
  const sky = 1 - smooth(blue, top, height);

  // the cloud deck, with a soft edge a tenth of its depth
  const [lo, hi] = cloud;
  const edge = Math.max(1, (hi - lo) * 0.1);
  const inCloud = Math.min(smooth(lo - edge, lo + edge, height), 1 - smooth(hi - edge, hi + edge, height));

  // the speed: orbital at the top, bled off through the plasma to the hull's cruise, slowed again
  // on the approach to a hover over the ground at touchdown
  const cruise = cruiseOf(hull);
  const bleed = smooth(cool * 0.5, top, height); // 1 at the top, 0 well under the plasma
  const approachK = smooth(0, ENTRY.approach * size, agl);
  const speed = cruise * (0.02 + 0.98 * approachK) + (ENTRY.orbital - cruise) * bleed * bleed;

  // the shake: the plasma's, and the dense air's (worst through max-q, about cool), less on a big hull
  const maxQ = Math.exp(-(((height - cool) / (cool * 0.6)) ** 2));
  const buffet = ((plasma * 0.6 + maxQ * 0.4 + inCloud * 0.25) * 0.4) / Math.sqrt(size);

  const flareAt = ENTRY.flare * size;
  const flare = 1 - smooth(0, flareAt, agl);

  let phase;
  if (height >= top) phase = 'space';
  else if (agl <= 0.5) phase = 'touchdown';
  else if (agl < flareAt) phase = 'flare';
  else if (agl < ENTRY.approach * size) phase = 'approach';
  else if (inCloud > 0.5) phase = 'cloud';
  else if (plasma > 0.5) phase = 'plasma';
  else if (height > hot) phase = 'interface';
  else if (height > cool * 0.5) phase = 'blackout-over';
  else phase = 'descent';

  return { phase, plasma, buffet, sky, inCloud, speed, flare };
}

// The way in as the game's screens show it: the phase by name (one of PHASES), how far through the whole
// way in, 0 at the top of the air and 1 at touchdown, and whether the rest may be skipped. "Through" is
// read by the height's logarithm, not the height itself: the way down the last few kilometres takes as
// long as the first ninety, so a bar that moved with the height would sit full for half of it. The rest
// may be skipped only once the world below has loaded (`ready`: the loading gate passed), the way in
// has begun and not yet set down, and only going down (a climb out is not a show).
export function entryProgress(height, { air = ENTRY.air, cloud = ENTRY.cloud, hull = 10, leaving = false, ground = 0, ready = false } = {}) {
  const { phase } = entryAt(height, { air, cloud, hull, leaving, ground });
  const span = Math.max(1, air - ground);
  const agl = Math.min(span, Math.max(0, height - ground));
  const through = 1 - Math.log1p(agl) / Math.log1p(span);
  const skippable = Boolean(ready) && !leaving && phase !== 'space' && phase !== 'touchdown';
  return { phase, through: clamp01(through), skippable };
}

// the hulls that fly (hulls.js's rows with a cruise): every one can go in; one too big for any bay
// goes in one of the two ways the owner named
export function canEnter(kind, hulls, bayOf) {
  const h = hulls[kind];
  if (!h || !(h.cruise > 0)) return [];
  return bayOf(kind) === 'none' ? ['hover', 'setdown'] : ['land'];
}

// Both ways of making a flight read the same choice from history. A crash
// or an unrelated visit never launches a fighter or parks a capital ship.
export function capitalOf(state) {
  if (state?.from !== 'universe' || state.arrival !== 'smooth') return null;
  return state.capital === 'hover' || state.capital === 'setdown' ? state.capital : null;
}
