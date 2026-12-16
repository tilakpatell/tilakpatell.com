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
const { floor, min, max, imul } = Math;

export const PERIOD = 4096;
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

// An integer hash (three primes, then a murmur finish), the same in 32 bits here and in the GLSL's uint.
function hash(x, y, z) {
  let h = (imul(x, 0x8da6b343) ^ imul(y, 0xd8163841) ^ imul(z, 0xcb1ab31f)) >>> 0;
  h = imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  h = imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}
// the twelve edges of a cube: Perlin's gradients
const G = [[1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0], [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1], [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1]];
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const wrap = (i, n) => ((i % n) + n) % n;

// Gradient noise of one octave, about −1..1, its lattice of `cells` to the period.
function gradient(p, cells) {
  const s = cells / PERIOD, q = p.map((c) => c * s), i = q.map(floor), f = q.map((c, k) => c - i[k]);
  const u = f.map(fade);
  let out = 0;
  for (let c = 0; c < 8; c += 1) {
    const o = [c & 1, (c >> 1) & 1, (c >> 2) & 1];
    const g = G[hash(wrap(i[0] + o[0], cells), wrap(i[1] + o[1], cells), wrap(i[2] + o[2], cells)) % 12];
    const d = (f[0] - o[0]) * g[0] + (f[1] - o[1]) * g[1] + (f[2] - o[2]) * g[2];
    out += d * (o[0] ? u[0] : 1 - u[0]) * (o[1] ? u[1] : 1 - u[1]) * (o[2] ? u[2] : 1 - u[2]);
  }
  return out;
}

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
export const thawGLSL = /* glsl */ `
uint twHash(ivec3 c){
  uint h=uint(c.x)*0x8da6b343u^uint(c.y)*0xd8163841u^uint(c.z)*0xcb1ab31fu;
  h=(h^(h>>16))*0x7feb352du;h=(h^(h>>15))*0x846ca68bu;return h^(h>>16);
}
vec3 twGrad(uint h){
  int k=int(h%12u);
  return k<4?vec3(k==0||k==2?1.:-1.,k<2?1.:-1.,0.):k<8?vec3(k==4||k==6?1.:-1.,0.,k<6?1.:-1.):vec3(0.,k==8||k==10?1.:-1.,k<10?1.:-1.);
}
float twGradient(vec3 p,int cells){
  vec3 q=p*(float(cells)/${f(PERIOD)}),i=floor(q),fr=q-i,u=fr*fr*fr*(fr*(fr*6.-15.)+10.);
  ivec3 b=ivec3(i);float n=0.;
  for(int c=0;c<8;c++){
    ivec3 o=ivec3(c&1,(c>>1)&1,(c>>2)&1);
    ivec3 w=((b+o)%cells+cells)%cells;
    vec3 g=twGrad(twHash(w));
    vec3 ov=vec3(o);
    n+=dot(fr-ov,g)*mix(1.-u.x,u.x,ov.x)*mix(1.-u.y,u.y,ov.y)*mix(1.-u.z,u.z,ov.z);
  }
  return n;
}
// The thaw's noise, 0..1, ground-anchored (p: the engine's tile coordinate), its octaves finer than the
// pixel faded to the mean; spread: what they no longer show.
float twNoiseAt(vec3 p,float foot,out float spread){
  const float sc[3]=float[3](${THAW.scales.map(f).join(',')}),wt[3]=float[3](${THAW.weights.map(f).join(',')});
  float n=0.;spread=0.;
  for(int k=0;k<3;k++){
    float keep=1.-smoothstep(.5,2.,foot/sc[k]);
    n+=wt[k]*keep*twGradient(p,int(${f(PERIOD)}/sc[k]+.5));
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
