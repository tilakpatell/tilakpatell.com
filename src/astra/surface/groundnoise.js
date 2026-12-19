// A gradient noise anchored to the ground, for the ground's material (src/astra/surface/): Perlin's, on an
// integer lattice hashed in 32 bits, the same here and in the GLSL's uint. Every lattice is a whole number of
// cells to the engine's wrap (PERIOD, 4096 m), so the tile coordinate's seam is never seen. Smooth everywhere
// (a quintic fade), so a level line of it (a thaw's edge, a clump's) runs every way and never along the lattice.
//
//   gradient([x, y, z], cells) → about −1..1, one octave of `cells` to the period
//   groundNoiseGLSL: gnGradient(vec3 p, int cells), the same
const { floor, imul } = Math;

export const PERIOD = 4096;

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
export function gradient(p, cells) {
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

const f = (x) => { const t = String(x); return /[.e]/.test(t) ? t : `${t}.`; };
export const groundNoiseGLSL = /* glsl */ `
uint gnHash(ivec3 c){
  uint h=uint(c.x)*0x8da6b343u^uint(c.y)*0xd8163841u^uint(c.z)*0xcb1ab31fu;
  h=(h^(h>>16))*0x7feb352du;h=(h^(h>>15))*0x846ca68bu;return h^(h>>16);
}
vec3 gnGrad(uint h){
  int k=int(h%12u);
  return k<4?vec3(k==0||k==2?1.:-1.,k<2?1.:-1.,0.):k<8?vec3(k==4||k==6?1.:-1.,0.,k<6?1.:-1.):vec3(0.,k==8||k==10?1.:-1.,k<10?1.:-1.);
}
float gnGradient(vec3 p,int cells){
  vec3 q=p*(float(cells)/${f(PERIOD)}),i=floor(q),fr=q-i,u=fr*fr*fr*(fr*(fr*6.-15.)+10.);
  ivec3 b=ivec3(i);float n=0.;
  for(int c=0;c<8;c++){
    ivec3 o=ivec3(c&1,(c>>1)&1,(c>>2)&1);
    ivec3 w=((b+o)%cells+cells)%cells;
    vec3 g=gnGrad(gnHash(w));
    vec3 ov=vec3(o);
    n+=dot(fr-ov,g)*mix(1.-u.x,u.x,ov.x)*mix(1.-u.y,u.y,ov.y)*mix(1.-u.z,u.z,ov.z);
  }
  return n;
}
`;
