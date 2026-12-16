// Where a thinning snow pack opens: round stones and sun-facing bumps first, never in squares (CRITIQUE on
// #3001, 7776248122, item 4: the slab's thaw holes were the texels of a 7 m cell hash).
//
// The snow's local depth (snowlie.js: the budget's pack, slid off faces and drifted into hollows) is cut
// against three things, and the snow lies where what is left of it clears them:
//  - a ground-anchored gradient noise of three octaves (8, 2.56 and 0.8 m), smooth everywhere, so a patch's
//    edge is a level line of a smooth field and runs every way;
//  - the scan's own height (0..1, a half its mean): a stone or a hummock stands through first, the snow
//    stays in the low parts between;
//  - the bump's turn to the sun (the scan's normal against the ground's, along the sun: −1..1): a bump facing
//    the sun melts ahead of one facing away, the more so as the pack thins.
// Its edge is the snow's own few centimetres, widened to the pixel; an octave finer than the pixel fades to
// its mean and widens the edge by its spread instead, so far off a thaw is the share of the ground still
// white, not a speckle.
//
//   PERIOD: the engine's wrap (4096 m); every octave's lattice divides it, so the tile seam is never seen
//   noiseAt([x, y, z], foot) → 0..1
//   thawShare(depth, tile, scan, sunward, foot) → 0..1, the share of the pixel under snow
//   thawGLSL: twNoise(p), twNoiseAt(p, foot, out spread), twThaw(depth, tile, scan, sunward, foot)
import { PERIOD, gradient } from './groundnoise.js';

const { min, max } = Math;

export { PERIOD };
export const THAW = Object.freeze({
  scales: [8, 2.56, 0.8], // metres: the noise's octaves (4096 over each is a whole number)
  weights: [0.55, 0.3, 0.15], // their shares
  stone: 0.6, //   how far a full stone (scan height 1) is ahead of the mean in the thaw, in depth
  sunBump: 0.35, // how far a bump facing the sun is ahead, at a thin pack
  deep: 1.6, //    the depth at which every patch has closed, as a share of the pack (snowlie.js's)
  edge: 0.04, //   half-width of a patch's edge, in depth
});

const sat = (x) => min(1, max(0, x));
const smooth = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// The noise, 0..1, and the spread its faded octaves no longer show (added to the thaw's edge).
export function noiseSpread(p, foot = 0) {
  let n = 0, spread = 0;
  THAW.scales.forEach((scale, k) => {
    const keep = 1 - smooth(0.5, 2, foot / scale);
    n += THAW.weights[k] * keep * gradient(p, PERIOD / scale);
    spread += THAW.weights[k] * (1 - keep);
  });
  return { n: sat(0.5 + 0.85 * n), spread: 0.5 * spread };
}
export const noiseAt = (p, foot = 0) => noiseSpread(p, foot).n;

export function thawShare(depth, tile, scan, sunward, foot = 0) {
  if (!(depth > 0)) return 0;
  if (depth >= 1) return 1;
  const { n, spread } = noiseSpread(tile, foot);
  const left = depth * THAW.deep - THAW.stone * (scan - 0.5) - THAW.sunBump * max(0, sunward) * (1 - depth);
  const e = THAW.edge + spread;
  return smooth(n - e, n + e, left);
}

const f = (x) => { const t = String(x); return /[.e]/.test(t) ? t : `${t}.`; };
// Placed after groundnoise.js's chunk (groundNoiseGLSL, included once by the composite), whose gnGradient it calls.
export const thawGLSL = /* glsl */ `
// The thaw's noise, 0..1, ground-anchored (p: the engine's tile coordinate), its octaves finer than the
// pixel faded to the mean; spread: what they no longer show.
float twNoiseAt(vec3 p,float foot,out float spread){
  const float sc[3]=float[3](${THAW.scales.map(f).join(',')}),wt[3]=float[3](${THAW.weights.map(f).join(',')});
  float n=0.;spread=0.;
  for(int k=0;k<3;k++){
    float keep=1.-smoothstep(.5,2.,foot/sc[k]);
    n+=wt[k]*keep*gnGradient(p,int(${f(PERIOD)}/sc[k]+.5));
    spread+=wt[k]*(1.-keep);
  }
  spread*=.5;
  return clamp(.5+.85*n,0.,1.);
}
float twNoise(vec3 p){float s;return twNoiseAt(p,0.,s);}
// The share of the pixel under snow: depth the snow's local depth (snowlie.js), tile the ground-anchored
// position, scan the scan's height there (0..1), sunward how far its bump faces the sun (-1..1), foot the
// metres a pixel spans.
float twThaw(float depth,vec3 tile,float scan,float sunward,float foot){
  if(depth<=0.)return 0.;
  if(depth>=1.)return 1.;
  float spread,n=twNoiseAt(tile,foot,spread);
  float left=depth*${f(THAW.deep)}-${f(THAW.stone)}*(scan-.5)-${f(THAW.sunBump)}*max(0.,sunward)*(1.-depth);
  float e=${f(THAW.edge)}+spread;
  return smoothstep(n-e,n+e,left);
}
`;
