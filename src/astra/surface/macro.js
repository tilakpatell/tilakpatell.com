// The flats' variation, so turf at 20 m reads as clumps, bare patches and the darks between them, not one
// olive with soft mottling (CRITIQUE on #3001, 7776248122, item 3). Three scales, each anchored to the
// ground (groundnoise.js, periodic at the engine's wrap):
//  - the macro, 20 and 50 m: the cover's tone wanders (a lusher sweep, a paler one) and, with the ground's
//    moisture, dries toward straw. It is a field, not a texture, so it never repeats and has no tile to hide;
//  - the clumps, 1.6 m with the scan's own height: tussocks stand up, and the low parts between them are in
//    their own shade (darker, seeing less sky), the cavity the critique asks of the scan's height;
//  - bare patches, 3.2 and 12.8 m: where the clumps thin out on drier ground, the cover gives way to the soil under it
//    (the composite moves that share of the cover's weight to the soil layer), with soft, round edges.
// Under the pixel, each fades to its mean: the clumps' darks keep their average, so far turf is not
// brighter than near turf, and the bare patches become the share of the ground that is bare. Geometry grass
// near the eye (the climate and biomes lane's) stands on top of this and is not drawn here.
//
//   macroAt(tile, scan, moisture, foot) → { macro, dry, cavity, ao, bare }
//     macro multiplies the cover's albedo (mean 1); dry 0..1 is how far it is toward straw; cavity multiplies
//     its albedo and ao its sky (both 0..1); bare 0..1 is the share of the cover that is bare soil
//   macroGLSL: mcMacro(tile, scan, moisture, foot, out bare) → vec4(macro, dry, cavity, ao); after
//     groundnoise.js's chunk
import { PERIOD, gradient } from './groundnoise.js';

const { min, max } = Math;

export const MACRO = Object.freeze({
  scales: [20.48, 51.2], // metres: the macro's octaves (4096 over each is a whole number)
  weights: [0.6, 0.4],
  amp: 0.3, //   the macro's swing of the cover's tone, either way
  wetDry: 1.2, // how far the ground's moisture moves the turf to straw
  macroDry: 0.8, // and how far the macro's paler sweeps do
  clump: 1.6, //  metres: the clumps
  scanShare: 0.8, // the share of a clump's height that is the scan's own (the rest the clumps' noise)
  dark: 0.75, //  a full low between the clumps is this much darker
  sky: 0.5, //    and sees this much less sky
  patch: [3.2, 12.8], // metres: the bare patches' two octaves, so they come in clusters of all sizes, not one
  //                     size of blob over the whole field (that reads as camouflage from 200 m)
  patchWeights: [0.55, 0.45],
  bareBase: 0.34, // the patch threshold at middling moisture
  bareDry: 0.5, //   how much more bare ground drier ground opens
  bareMacro: 0.7, // and the macro's paler sweeps: the bare ground gathers in them and is rare in the lush
  edge: 0.1, //   half-width of a patch's edge, in the noise: soil shows through thinning turf, not a cut-out
  bareMost: 0.75, // a bare patch keeps this little of its cover at most: a few blades and litter stay
});

const sat = (x) => min(1, max(0, x));
const smooth = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const keepOf = (scale, foot) => 1 - smooth(0.5, 2, foot / scale);
const unit = (n) => sat(0.5 + 0.85 * n);

export function macroAt(tile, scan, moisture, foot = 0) {
  let n = 0;
  MACRO.scales.forEach((s, k) => { n += MACRO.weights[k] * keepOf(s, foot) * gradient(tile, PERIOD / s); });
  const m = unit(n);
  const macro = 1 + 2 * MACRO.amp * (m - 0.5);
  const dry = sat(0.5 + MACRO.wetDry * (0.5 - moisture) + MACRO.macroDry * (0.5 - m));
  // the clumps: near, a tussock's height; far, the mean of its square, so the darks keep their average
  const keepC = keepOf(MACRO.clump, foot), c = 0.5 + keepC * (unit(gradient(tile, PERIOD / MACRO.clump)) - 0.5);
  const a = 1 - (1 - MACRO.scanShare) * c, s = MACRO.scanShare;
  const nearLow = (1 - s * scan - (1 - s) * c) ** 2, farLow = a * a - s * a + (s * s) / 3;
  const low = keepC * nearLow + (1 - keepC) * farLow;
  // the bare patches, their edge widened by what the pixel no longer resolves
  let pn = 0, lostP = 0;
  MACRO.patch.forEach((s, k) => { const keep = keepOf(s, foot); pn += MACRO.patchWeights[k] * keep * gradient(tile, PERIOD / s); lostP += MACRO.patchWeights[k] * (1 - keep); });
  const p = unit(pn);
  const b = MACRO.bareBase + MACRO.bareDry * (0.5 - moisture) + MACRO.bareMacro * (0.5 - m);
  const e = MACRO.edge + 0.25 * lostP;
  return { macro, dry, cavity: 1 - MACRO.dark * low, ao: 1 - MACRO.sky * low, bare: MACRO.bareMost * smooth(p - e, p + e, b) };
}

const f = (x) => { const t = String(x); return /[.e]/.test(t) ? t : `${t}.`; };
export const macroGLSL = /* glsl */ `
// The flats' variation at a ground-anchored point (tile), from the scan's height there (0..1), the ground's
// moisture and the metres a pixel spans: vec4(macro tone, dry, cavity, ao), and the share of the cover that is
// bare soil (bare). See macro.js.
vec4 mcMacro(vec3 tile,float scan,float moisture,float foot,out float bare){
  float n=${f(MACRO.weights[0])}*(1.-smoothstep(.5,2.,foot/${f(MACRO.scales[0])}))*gnGradient(tile,${Math.round(PERIOD / MACRO.scales[0])})
         +${f(MACRO.weights[1])}*(1.-smoothstep(.5,2.,foot/${f(MACRO.scales[1])}))*gnGradient(tile,${Math.round(PERIOD / MACRO.scales[1])});
  float m=clamp(.5+.85*n,0.,1.);
  float tone=1.+${f(2 * MACRO.amp)}*(m-.5);
  float dry=clamp(.5+${f(MACRO.wetDry)}*(.5-moisture)+${f(MACRO.macroDry)}*(.5-m),0.,1.);
  float keepC=1.-smoothstep(.5,2.,foot/${f(MACRO.clump)});
  float c=.5+keepC*(clamp(.5+.85*gnGradient(tile,${Math.round(PERIOD / MACRO.clump)}),0.,1.)-.5);
  const float s=${f(MACRO.scanShare)};
  float a=1.-(1.-s)*c,nearLow=1.-s*scan-(1.-s)*c;
  float low=mix(a*a-s*a+s*s/3.,nearLow*nearLow,keepC);
  float kp0=1.-smoothstep(.5,2.,foot/${f(MACRO.patch[0])}),kp1=1.-smoothstep(.5,2.,foot/${f(MACRO.patch[1])});
  float p=clamp(.5+.85*(${f(MACRO.patchWeights[0])}*kp0*gnGradient(tile,${Math.round(PERIOD / MACRO.patch[0])})+${f(MACRO.patchWeights[1])}*kp1*gnGradient(tile,${Math.round(PERIOD / MACRO.patch[1])})),0.,1.);
  float lostP=${f(MACRO.patchWeights[0])}*(1.-kp0)+${f(MACRO.patchWeights[1])}*(1.-kp1);
  float b=${f(MACRO.bareBase)}+${f(MACRO.bareDry)}*(.5-moisture)+${f(MACRO.bareMacro)}*(.5-m);
  float e=${f(MACRO.edge)}+.25*lostP;
  bare=${f(MACRO.bareMost)}*smoothstep(p-e,p+e,b);
  return vec4(tone,dry,1.-${f(MACRO.dark)}*low,1.-${f(MACRO.sky)}*low);
}
`;
