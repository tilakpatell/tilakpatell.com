// How a scanned map is laid on the ground with no tile ever seen, and on a cliff with no stretch.
//
// Hex tiling (Heitz and Neyret, High-Performance By-Example Noise, 2018; Mikkelsen, Practical Real-Time
// Hex-Tiling, JCGT 2022): the plane is cut into a triangle lattice; every lattice vertex owns a copy of the
// scan, turned and moved by its own hash; a point blends the three copies of its triangle's corners by its
// barycentric weights, sharpened. No two neighbouring copies line up, so the scan's period is never seen,
// and each copy is the scan itself (turned, not stretched), so its grain stays crisp.
//
// Triplanar: a surface reads the scan along the three planes of the planet frame, each weighted by how far
// the surface faces that plane's axis, past a dead zone, so a cliff reads its side planes and never the top
// plane stretched down it.
//
// The ground's coordinates are planet-anchored and wrapped at PERIOD metres by the engine (uTileOrigin, the
// interface on #3001, 7774924042), so every scan's size is snapped to one that divides the period: then the
// wrap falls on a whole number of tiles and no seam shows.
//
//   hexTaps(u, v, seed) → three { cell, centre, offset, angle, uv, w }: the CPU twin of gsHexSample's taps
//   triplanar(n) → [wx, wy, wz]: weights of the planes facing x, y and z
//   tileSize(metres) → the nearest size that divides PERIOD
export const PERIOD = 4096;
export const TILING = Object.freeze({
  cells: 1.2, //   lattice cells across one tile of the scan
  sharp: 2.2, //   the power the barycentric weights are raised to (a narrower blend keeps more contrast)
  dead: 0.2, //    a plane whose axis the normal faces less than this reads nothing
  facing: 4, //    the power past the dead zone
});

const fract = (x) => x - Math.floor(x);
function hash(p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
const cellHash = (i, j, seed, k) => hash(i * 12.9898 + j * 78.233 + seed * 37.719 + k * 0.5);

export const tileSize = (metres) => PERIOD / Math.max(1, Math.round(PERIOD / metres));

export function hexTaps(u, v, seed) {
  const s = 2 * Math.sqrt(3) * TILING.cells;
  // into the skewed lattice: x along, y across at 60 degrees
  const x = u * s, y = v * s;
  const sx = x, sy = -0.57735027 * x + 1.15470054 * y;
  const bx = Math.floor(sx), by = Math.floor(sy), fx = sx - bx, fy = sy - by, fz = 1 - fx - fy;
  const up = fz < 0 ? 1 : 0, sg = 2 * up - 1;
  const raw = [-fz * sg, up - fy * sg, up - fx * sg];
  const corners = [[bx + up, by + up], [bx + up, by + 1 - up], [bx + 1 - up, by + up]];
  const pow = raw.map((w) => Math.max(0, w) ** TILING.sharp), sum = pow[0] + pow[1] + pow[2];
  return corners.map(([i, j], k) => {
    // the corner back in the plane, in tiles
    const cu = i / s, cv = (j + 0.57735027 * i) / 1.15470054 / s;
    const angle = 2 * Math.PI * cellHash(i, j, seed, 1);
    const offset = [cellHash(i, j, seed, 2) * 64, cellHash(i, j, seed, 3) * 64];
    const c = Math.cos(angle), n = Math.sin(angle), du = u - cu, dv = v - cv;
    return { cell: [i, j], centre: [cu, cv], offset, angle, uv: [cu + c * du - n * dv + offset[0], cv + n * du + c * dv + offset[1]], w: pow[k] / sum };
  });
}

export function triplanar(n) {
  const w = n.map((a) => Math.max(0, Math.abs(a) - TILING.dead) ** TILING.facing);
  const sum = w[0] + w[1] + w[2] || 1;
  return w.map((a) => a / sum);
}

const f = (x) => { const t = String(x); return /[.e]/.test(t) ? t : `${t}.`; };
export const tilingGLSL = /* glsl */ `
float gsHash(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float gsCellHash(vec2 c,float seed,float k){return gsHash(c.x*12.9898+c.y*78.233+seed*37.719+k*.5);}
// One layer of a scan array at uv (tiles), hex-tiled: three turned, moved copies blended (see tiling.js);
// taps 1 (Low) reads the heaviest copy alone. A normal layer (normal true) comes back as a tangent normal in
// -1..1, each copy's turned back to the plane's frame.
vec4 gsHexSample(highp sampler2DArray tex,vec2 uv,float layer,float seed,int taps,bool normal){
  float s=3.4641016*${f(TILING.cells)};
  vec2 g=uv*s,k=vec2(g.x,-.57735027*g.x+1.15470054*g.y),b=floor(k),fr=k-b;
  float fz=1.-fr.x-fr.y,up=fz<0.?1.:0.,sg=2.*up-1.;
  vec3 w=pow(max(vec3(-fz*sg,up-fr.y*sg,up-fr.x*sg),0.),vec3(${f(TILING.sharp)}));
  w/=w.x+w.y+w.z;
  vec2 dx=dFdx(uv),dy=dFdy(uv);
  if(taps==1){float m=max(w.x,max(w.y,w.z));w=vec3(w.x>=m?1.:0.,w.x<m&&w.y>=m?1.:0.,w.x<m&&w.y<m?1.:0.);}
  vec4 sum=vec4(0.);
  for(int i=0;i<3;i++){
    if(w[i]<=0.)continue;
    vec2 c=b+(i==0?vec2(up):i==1?vec2(up,1.-up):vec2(1.-up,up));
    vec2 centre=vec2(c.x,(c.y+.57735027*c.x)/1.15470054)/s;
    float a=6.2831853*gsCellHash(c,seed,1.);
    mat2 r=mat2(cos(a),sin(a),-sin(a),cos(a));
    vec2 at=centre+r*(uv-centre)+vec2(gsCellHash(c,seed,2.),gsCellHash(c,seed,3.))*64.;
    vec4 t=textureGrad(tex,vec3(at,layer),r*dx,r*dy);
    if(normal)t.xy=transpose(r)*(t.xy*2.-1.);
    sum+=w[i]*t;
  }
  return sum;
}
// Weights of the planes facing x, y and z for a surface of normal n (planet frame).
vec3 gsTriplanar(vec3 n){
  vec3 w=pow(max(abs(n)-${f(TILING.dead)},0.),vec3(${f(TILING.facing)}));
  return w/max(1e-6,w.x+w.y+w.z);
}
`;
