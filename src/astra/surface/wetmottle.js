// Wet ground mottled, not a sheen over the whole slope (CRITIQUE on #3001, 7776248122, item 6): in a
// photograph of wet rock the high spots dry first, the hollows stay dark and wet, and it glints only where
// the surface is smooth. The ground clock says how wet the place is (look.js's gsCavity already adds the
// crest's hollows to it); this says where on the scan, below a metre, the water still is:
//  - the water stands to a level on the scan's own height, which rises with the wetness: a soaking covers
//    it all, and as it dries the bumps come out first;
//  - a fine ground-anchored noise (0.8 and 0.32 m) breaks the level, so the wet and dry spots are not the
//    scan's tile over and over;
//  - a steeper slope sheds water, as if its surface stood higher above the level;
//  - the film that makes it glint is the water times how smooth the scan is there: a rough grain stays
//    matt when wet, a smooth face shines.
// Under the pixel the noise and the scan's relief fade and widen the level's edge instead, so far off it is
// the share of the ground that is wet.
//
//   mottleAt(wet, tile, scan, steep, smoothness, foot) → { water, film }, both 0..1
//   mottleGLSL: wmMottle(...) → vec2(water, film); after groundnoise.js's chunk
import { PERIOD, gradient } from './groundnoise.js';

const { min, max } = Math;

export const MOTTLE = Object.freeze({
  lift: 0.5, //    how far past the scan's span the level runs, so a soaking covers its tops and a trace its lows
  noise: 0.3, //   the fine noise's swing of the level, in the scan's height
  scales: [0.8, 0.32], // metres: its octaves (4096 over each is a whole number)
  weights: [0.65, 0.35],
  shed: 0.3, //    how far a slope (rise over run) stands its surface above the water
  edge: 0.04, //   half-width of a wet patch's edge
  relief: 1, //    metres: the scan's relief, which fades to its mean under the pixel
  spread: 0.3, //  and widens the edge by this when it has
  glint: 0.08, //  the scan's smoothness (1 − roughness) under which wet stays matt: Astra's rock scan runs
  //               0.09 to 0.26 (5th to 95th percentile), so its roughest grain stays matt and its smoothest shines
  glintFull: 0.3, // and over which it shines fully
});

const sat = (x) => min(1, max(0, x));
const smooth = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const keepOf = (scale, foot) => 1 - smooth(0.5, 2, foot / scale);

export function mottleAt(wet, tile, scan, steep, smoothness, foot = 0) {
  if (!(wet > 0)) return { water: 0, film: 0 };
  let n = 0, lost = 0;
  MOTTLE.scales.forEach((s, k) => { const keep = keepOf(s, foot); n += MOTTLE.weights[k] * keep * gradient(tile, PERIOD / s); lost += MOTTLE.weights[k] * (1 - keep); });
  const q = scan + MOTTLE.noise * 0.85 * n + MOTTLE.shed * steep;
  const level = wet * (1 + MOTTLE.lift) - MOTTLE.lift / 2;
  const e = MOTTLE.edge + 0.5 * MOTTLE.noise * lost + MOTTLE.spread * (1 - keepOf(MOTTLE.relief, foot));
  const water = smooth(level + e, level - e, q);
  return { water, film: water * smooth(MOTTLE.glint, MOTTLE.glintFull, smoothness) };
}

const f = (x) => { const t = String(x); return /[.e]/.test(t) ? t : `${t}.`; };
export const mottleGLSL = /* glsl */ `
// Where the water still is on wet ground: wet the place's wetness (0..1), tile the ground-anchored position,
// scan the scan's height (0..1), steep the slope (rise over run), smoothness the scan's (1 - roughness), foot
// the metres a pixel spans. vec2(water, film): the share wet (darken by it) and the share that glints
// (smooth by it). See wetmottle.js.
vec2 wmMottle(float wet,vec3 tile,float scan,float steep,float smoothness,float foot){
  if(wet<=0.)return vec2(0.);
  float k0=1.-smoothstep(.5,2.,foot/${f(MOTTLE.scales[0])}),k1=1.-smoothstep(.5,2.,foot/${f(MOTTLE.scales[1])});
  float n=${f(MOTTLE.weights[0])}*k0*gnGradient(tile,${Math.round(PERIOD / MOTTLE.scales[0])})+${f(MOTTLE.weights[1])}*k1*gnGradient(tile,${Math.round(PERIOD / MOTTLE.scales[1])});
  float lost=${f(MOTTLE.weights[0])}*(1.-k0)+${f(MOTTLE.weights[1])}*(1.-k1);
  float q=scan+${f(MOTTLE.noise * 0.85)}*n+${f(MOTTLE.shed)}*steep;
  float level=wet*${f(1 + MOTTLE.lift)}-${f(MOTTLE.lift / 2)};
  float e=${f(MOTTLE.edge)}+${f(0.5 * MOTTLE.noise)}*lost+${f(MOTTLE.spread)}*smoothstep(.5,2.,foot/${f(MOTTLE.relief)});
  float water=smoothstep(level+e,level-e,q);
  return vec2(water,water*smoothstep(${f(MOTTLE.glint)},${f(MOTTLE.glintFull)},smoothness));
}
`;
