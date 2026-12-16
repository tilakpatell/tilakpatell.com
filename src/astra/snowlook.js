// The look of snow lying on an Astra world: what a pale colour does not have.
// GLSL for the ground's `snow` layer (cover.js, Astra ground up close's file,
// calls it; the layer's scan, albedo and where it lies are theirs), the same
// rules as the flight's own snow ground (src/lib/three/ground/snow.js):
//
//   - glints: snow is ice crystals, and the few faces turned just between the
//     sun and the eye flash. One crystal a cell, at a random spot with a
//     random tilt; cells anchored to the ground and sized to about three
//     pixels, two sizes blended, so a glint is never under a pixel, never
//     pops and never crawls: it twinkles only as the eye or the sun moves.
//     Only near the sun's mirror direction, as in a photograph.
//   - wind-carved relief: drifts, sastrugi (flat-topped ridges along the
//     wind, sharp-edged) and ripples across it, as a slope to tilt the
//     normal by, each fading by the pixel's size on the ground rather than
//     by distance, so a 4K frame holds them further.
//
// Pure strings, no texture: a value noise and a hash of their own, every
// name prefixed `snl` so nothing in the layer's program collides.
//
//   SNOW_LOOK: the GLSL (functions only), placed before the caller's main:
//     vec2  snlTilt(vec2 p, vec2 wind, float foot, float level)
//           p: metres on the ground; wind: a unit direction in the same frame; foot: metres a
//           pixel covers there; level: 0…1, how level the ground is. → the height's gradient
//           (rise per metre along p.x and p.y): tilt the normal by it (n -= gradient).
//     float snlGlint(vec2 p, vec3 n, vec3 h, float foot)
//           n: the ground's normal, h: the half-vector of the light and the eye, both in the
//           frame whose y is up from p's plane. → 0… the flash's weight; multiply by the light's
//           radiance and GLINT.strength, and by 0 where the light does not reach.
//   GLINT: { strength, lobe, cell, spread, held }  the rules' numbers (the GLSL's own)
//   glintCell(foot) → { size, next, blend }: the two cells a pixel of that footprint draws (m), as the GLSL picks them

export const GLINT = Object.freeze({
  // a flash against the snow's own diffuse light (the flight's measured choice: 16 × its sparkle of 0.7)
  strength: 11,
  // exp((cos − 1) × lobe): about 3 degrees about the mirror direction
  lobe: 900,
  // half the finest cell (m: the finest is 1 cm) and how many pixels a cell spans at least
  cell: 0.005,
  pixels: 3,
  // the crystals' tilt (rad, Rayleigh) and the share of cells that hold one
  spread: 0.34,
  held: 0.5,
});

export function glintCell(foot) {
  const level = Math.max(0, Math.log2((Math.max(foot, 1e-6) * GLINT.pixels) / GLINT.cell));
  // (one level up from the footprint's: a cell spans three to six pixels, the next six to twelve)
  const l0 = Math.floor(level) + 1;
  const size = GLINT.cell * 2 ** l0;
  return { size, next: size * 2, blend: level - (l0 - 1) };
}

const f = (x) => (Number.isInteger(x) ? `${x}.0` : String(x));

export const SNOW_LOOK = /* glsl */ `
float snlHash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float snlNoise(vec2 p){
  vec2 i=floor(p), u=fract(p); u=u*u*(3.0-2.0*u);
  return mix(mix(snlHash(i),snlHash(i+vec2(1.0,0.0)),u.x),mix(snlHash(i+vec2(0.0,1.0)),snlHash(i+vec2(1.0,1.0)),u.x),u.y);
}
// height (m) of the wind's relief at p, its layers weighted by what the pixel can hold
float snlHeight(vec2 p, vec2 wind, vec3 k){
  vec2 w=vec2(dot(p,wind),dot(p,vec2(-wind.y,wind.x)));
  float d=smoothstep(0.38,0.72,snlNoise(w/vec2(21.0,1.6)))*0.34;
  float n=snlNoise(w/vec2(6.5,0.7))*0.7+snlNoise(w/vec2(2.1,0.26))*0.3;
  float s=smoothstep(0.5,0.6,n)*0.13;
  float ph=6.2831853*(w.x/0.21+snlNoise(w/vec2(0.4,0.55))*3.0);
  float r=(sin(ph)+0.35*sin(2.0*ph))*0.005*(1.0-smoothstep(0.55,0.65,n));
  return d*k.x+s*k.y+r*k.z;
}
vec2 snlTilt(vec2 p, vec2 wind, float foot, float level){
  // drifts to 0.9 m a pixel, sastrugi to 0.3 m, ripples to 6 cm: each gone before it shimmers
  vec3 k=vec3(1.0-smoothstep(0.12,0.9,foot),1.0-smoothstep(0.03,0.3,foot),1.0-smoothstep(0.008,0.06,foot))*level;
  float e=0.05, h0=snlHeight(p,wind,k);
  return vec2(snlHeight(p+vec2(e,0.0),wind,k)-h0,snlHeight(p+vec2(0.0,e),wind,k)-h0)/e;
}
float snlGlint(vec2 p, vec3 n, vec3 h, float foot){
  float level=max(0.0,log2(max(foot,1e-6)*${f(GLINT.pixels)}/${f(GLINT.cell)}));
  float l0=floor(level)+1.0, lt=fract(level), g=0.0;
  for(int k=0;k<2;k++){
    float size=${f(GLINT.cell)}*exp2(l0+float(k));
    vec2 q=p/size, id=floor(q)+float(k)*157.0+l0*311.0;
    vec2 spot=vec2(snlHash(id+1.7),snlHash(id+5.3))*0.6+0.2;
    float aa=foot/size;
    float pin=1.0-smoothstep(0.2-aa,0.2+aa,length(fract(q)-spot));
    float held=step(${f(1 - GLINT.held)},snlHash(id+9.1));
    float tilt=sqrt(-2.0*log(max(snlHash(id+13.9),1e-4)))*${f(GLINT.spread)};
    float az=6.2831853*snlHash(id+21.4);
    vec3 facet=normalize(vec3(cos(az)*sin(tilt),cos(tilt),sin(az)*sin(tilt))+(normalize(n)-vec3(0.0,1.0,0.0)));
    float w=(k==0?1.0-lt:lt)*pin*held*(1.0-0.7*smoothstep(0.08,1.5,foot));
    g+=w*exp((max(dot(normalize(h),facet),0.0)-1.0)*${f(GLINT.lobe)});
  }
  return g;
}
`;
