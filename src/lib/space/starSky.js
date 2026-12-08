// A star that is a place, as a sky shows it. Every world with a sky of
// stars reads this: the universe map's far stars are the Expanse's own
// systems (components/universe/sky/), the Star Wars galaxy's are its atlas's
// (components/galaxy/skyStars.js), and one rule says how bright and how big
// each is from where you are, how it shimmers and which of them the nose is
// on. Nothing here is a picture: a star's light is its own (its class's, by
// its size) falling with the square of how far it is, so most are faint and
// a few are bright, the count a real sky has, and flying at one brings it
// on. Pure numbers, no three.js: lib/three/starLook.js draws by them.
//
// STAR_LUM → { class: how much light, a sun like ours near 1 }
// lumOf(class, share = 1) → a star's light: its class's, by the square of `share` (its size over its class's usual)
// SKY_STAR → the numbers the shaders and starSeen share
// starStops(lum, dist, light) → how many doublings of light arrive: log2(lum × light / dist²); `light` is the sky's own
//   exposure, in its own units of distance squared (a doubling of it is a stop on every star)
// starSeen(stops) → { bright (0 … SKY_STAR.bright[2]), size (pixels), big (0 … 1: how much of a halo and spikes) }
// starTint(hex) → linear [r, g, b], its brightest channel 1, its tint told apart (a blue star bluer, a gold one more gold)
// starHue(tint, bright) → the colour a star is drawn in: its tint toward white by how faint it is (SKY_STAR.sat), as
//   the eye sees a faint star white and a bright one coloured; never the whole of the told-apart tint
// SHIMMER → { amp, rate, hue }: how far a star's light wavers, how fast, and how far its colour leans as it does
// shimmerAt(seed, t) → { light: 1 ± amp, lean: −1 … 1 }: a star's waver at a time (the shader's own sums; seed 0 … 1)
// pickSeen(nose, stars, { within, keep, stick, hold }) → { id, angle } | null: the star the nose is on, of
//   [{ id, dir: [x, y, z] (unit), seen (its brightness) }]: within the cone, the one that stands out most for
//   how near the nose it is (a bright star takes the aim from a faint one beside it); `keep`, the one it had,
//   is `stick` radians nearer than it is; with none in the cone, `keep` is still it out to `hold`

export const STAR_LUM = Object.freeze({ O: 16, B: 8, A: 4, F: 2, G: 1.2, K: 0.7, M: 0.35, D: 0.22, 'white dwarf': 0.22, neutron: 0.3 });

export const lumOf = (cls, share = 1) => (STAR_LUM[cls] ?? 1) * share * share;

export const SKY_STAR = Object.freeze({
  // brightness and size from the light that arrives: each a floor and a gain a doubling, and a most
  bright: [0.24, 0.18, 1.15],
  size: [0.8, 0.42, 3.6],
  // the size a star has a halo and spikes from, and has them whole by
  big: [2.3, 3.4],
  // the least light worked with (under it a star is not there)
  least: 1e-4,
  // how much of its tint a star shows: the faintest, and the brightest (at bright[2]). The told-apart tints, whole,
  // made a sky of saturated orange and blue pinpoints, most stars being the cool ones
  sat: [0.22, 0.68],
});

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export const starStops = (lum, dist, light) => Math.log2(Math.max((lum * light) / Math.max(dist * dist, 1e-12), SKY_STAR.least));

export function starSeen(stops) {
  const L = SKY_STAR;
  const size = clamp(L.size[0] + L.size[1] * Math.max(stops, 0), L.size[0], L.size[2]);
  return { bright: clamp(L.bright[0] + L.bright[1] * stops, 0, L.bright[2]), size, big: smooth(L.big[0], L.big[1], size) };
}

const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const tints = new Map();
export function starTint(hex) {
  let c = tints.get(hex);
  if (c) return c;
  const v = parseInt(String(hex).replace('#', ''), 16) || 0xffffff;
  const rgb = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((n) => toLinear(n / 255));
  // (their tints told apart, as the sky's stars always were: by 1.7 round their own grey)
  const grey = (rgb[0] + rgb[1] + rgb[2]) / 3;
  const told = rgb.map((n) => Math.max(0, grey + (n - grey) * 1.7));
  const top = Math.max(...told, 1e-6);
  c = Object.freeze(told.map((n) => n / top));
  tints.set(hex, c);
  return c;
}

export function starHue(tint, bright) {
  const k = smooth(0, SKY_STAR.bright[2], bright);
  const sat = SKY_STAR.sat[0] + (SKY_STAR.sat[1] - SKY_STAR.sat[0]) * k;
  const grey = (tint[0] + tint[1] + tint[2]) / 3;
  return [0, 1, 2].map((i) => grey + (tint[i] - grey) * sat);
}

// (a waver of an eighth either way at most, two slow sines of the star's own so no two keep time and none
// repeats soon; there is no air out here to make a star dance, so this is the slow breath of a far light,
// not a flicker)
export const SHIMMER = Object.freeze({ amp: 0.13, rate: [0.9, 2.3], hue: 0.07 });

const fract = (v) => v - Math.floor(v);
export function shimmerAt(seed, t) {
  const a = fract(seed * 7.31 + 0.17);
  const b = fract(seed * 13.7 + 0.61);
  const w1 = SHIMMER.rate[0] + (SHIMMER.rate[1] - SHIMMER.rate[0]) * a;
  const w2 = w1 * (1.618 + 0.4 * b);
  const lean = 0.6 * Math.sin(t * w1 + seed * 40) + 0.4 * Math.sin(t * w2 + b * 40);
  return { light: 1 + SHIMMER.amp * lean, lean };
}

// how much a star's brightness draws the aim: its angle off the nose counts for less the brighter it is
const DRAW = 0.35;
export function pickSeen(nose, stars, { within = 0.06, keep = null, stick = 0.012, hold = 0 } = {}) {
  const cosIn = Math.cos(within);
  let best = null;
  let bestAngle = 0;
  let bestScore = Infinity;
  let keepAngle = Infinity;
  for (let i = 0; i < stars.length; i++) {
    const s = stars[i];
    const c = s.dir[0] * nose[0] + s.dir[1] * nose[1] + s.dir[2] * nose[2];
    const mine = s.id === keep;
    if (c < cosIn && !mine) continue;
    const angle = Math.acos(clamp(c, -1, 1));
    if (mine) keepAngle = angle;
    if (angle > within) continue;
    const score = (mine ? angle - stick : angle) / (DRAW + Math.max(0, s.seen ?? 0));
    if (score < bestScore) {
      best = s.id;
      bestAngle = angle;
      bestScore = score;
    }
  }
  if (best === null) return keep !== null && keepAngle <= hold ? { id: keep, angle: keepAngle } : null;
  return { id: best, angle: bestAngle };
}
