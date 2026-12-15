// Light that finds what it hits, traced in the finish's fragment shader on
// the classic renderer (lib/three/light/finish.js hangs it on three's lit
// materials). Both are true ray casts, against spheres, worked out in closed
// form; neither is hardware ray tracing, which no browser has
// (docs/research/2026-12-14-what-a-browser-can-trace.md,
// docs/decisions/2026-12-14-light-is-traced-against-the-worlds-as-spheres.md).
//
// The shadow: from each lit point, the cone to the key star's disc against
// the nearest worlds' discs (`cover`, eclipse.js's overlap of two discs,
// proved in proofs/Proofs/Shadow.lean), so a world's shadow falls where it
// falls: a station or a rock behind a moon goes dark though the ship is in
// the sun, and one in the sun stays lit though the ship is in a moon's
// shadow. The scene already dims the one key light by the shadow at the
// ship (components/universe/keyShade.js); the point's own shadow takes that
// back (`keyFix`: the key over the shadow this trace finds at the ship) and
// lays its own on, so nothing is shadowed twice. A world with air bends
// `ring` of the star's light round its limb in its sunset's colour, as
// worldShadow.js's shadowLight has it.
//
// The reflection: the reflected ray of a glossy face against the same
// worlds, its lobe a cone as wide as the roughness makes it (`lobeOf`), each
// world's disc covering a share of it (`cover` again: the blur by the
// roughness, worked out rather than sampled, so no noise and nothing to
// crawl); the world's lit or night side where the ray meets it, in place of
// that share of what the probe round the ship saw. A world shows in a hull
// though it is off the screen. The hull does not hide a world from itself
// (no self-occlusion: that is a tree of its triangles, not traced here).
//
//   TRACE                   the cost knobs, in one table (the casters a point is traced against at most and
//                           by level, touch and pace step, the lobe, the roughness past which no world is
//                           traced, the night side's share, the most the key is raised by)
//   castersFor(detail, { touch, step }) → how many worlds a point is traced against: at least one, always
//   TRACED                  the uniforms every taught material shares (view space; set once a frame)
//   cover(a, b, d)          the share of a disc of angular radius a another of b hides, d apart: the GLSL's
//   shadeAt(p, star, casters) → [r, g, b]: the key's light still reaching p, of its whole (the GLSL's slEclipse)
//   keyFix(shade) → [r, g, b]: what undoes the shadow already on the key at the ship, each at most TRACE.most
//   lobeOf(roughness)       radians: the half-angle of the reflection's cone
//   reflectAt(env, p, r, roughness, worlds) → [r, g, b]: the radiance along r with the worlds traced in (slTraced)
//   TRACE_PARS, TRACE_DIRECT, TRACE_REFLECT, DIRECT_FROM, REFLECT_FROM   the GLSL and the lines it hangs on
//
// A caster: { at: [x, y, z], r, air: [r, g, b] (its sunset, a tint) | null, ring }; a world as reflected adds
// { sun: [x, y, z] (unit, toward its star), tone: [r, g, b] (its albedo × the light on its day side, / π) }.

import * as THREE from "three";

export const TRACE = Object.freeze({
  casters: 3, // the worlds a point is traced against, nearest first
  lobe: Object.freeze({ least: 0.004, k: 1.1 }), // radians: least + k · roughness²
  rough: 0.7, // above this roughness the probe's blur is all a face reflects
  night: 0.015, // a world's night side in a hull, of its lit side
  most: 20, // the key raised at most this much to undo a shadow at the ship
  // the worlds traced against, by the level of detail, on a touch screen, and as the pace steps down: every
  // level traces, a weaker one against fewer worlds; the pace takes a world off at its first and second
  // steps, never the last one (the owner, 2026-12-14: "give low everything too … just increase performance")
  tier: Object.freeze({ low: 1, mid: 2, high: 3, ultra: 3 }),
  touch: 1,
  shedAt: Object.freeze([1, 2]),
});

const many = (make) => Array.from({ length: TRACE.casters }, make);
export const TRACED = {
  uSlTrace: { value: new THREE.Vector2(0, 0) }, // (shadows, reflections): 1 on, 0 off
  uSlStar: { value: new THREE.Vector4() }, // the key star: centre, radius
  uSlKeyDir: { value: new THREE.Vector3(0, 1, 0) }, // the way to the key light, as three hands it to the shader
  uSlKeyFix: { value: new THREE.Vector3(1, 1, 1) },
  uSlWorld: { value: many(() => new THREE.Vector4()) }, // centre, radius (0: none)
  uSlWorldAir: { value: many(() => new THREE.Vector4(1, 1, 1, 0)) }, // sunset, ring
  uSlWorldSun: { value: many(() => new THREE.Vector3(0, 1, 0)) },
  uSlWorldTone: { value: many(() => new THREE.Vector3()) },
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (v) => Math.sqrt(dot(v, v));
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
// (the angle between two ways, sure at a hair's breadth where acos of a dot is not)
const apartOf = (a, b) => Math.atan2(len(cross(a, b)), dot(a, b));

export function cover(a, b, d) {
  if (d >= a + b) return 0;
  if (d <= b - a) return 1;
  if (d <= a - b) return (b * b) / (a * a);
  const a2 = a * a;
  const b2 = b * b;
  const al = Math.acos(clamp((d * d + a2 - b2) / (2 * d * a), -1, 1));
  const be = Math.acos(clamp((d * d + b2 - a2) / (2 * d * b), -1, 1));
  const lens =
    a2 * al +
    b2 * be -
    0.5 *
      Math.sqrt(
        Math.max(0, (-d + a + b) * (d + a - b) * (d - a + b) * (d + a + b)),
      );
  return clamp(lens / (Math.PI * a2), 0, 1);
}

export function shadeAt(p, star, casters) {
  const s = sub(star.at, p);
  const ds = len(s);
  if (ds <= star.r) return [1, 1, 1];
  const as = Math.asin(Math.min(1, star.r / ds));
  let best = 0;
  let air = null;
  let ring = 0;
  for (const w of casters) {
    if (!w || !(w.r > 0)) continue;
    const b = sub(w.at, p);
    const db = len(b);
    if (db >= ds || db <= w.r || dot(b, s) <= 0) continue;
    const ab = Math.asin(w.r / db);
    const apart = apartOf(b, s);
    if (apart >= as + ab) continue;
    const k = cover(as, ab, apart);
    if (k > best) {
      best = k;
      air = w.air ?? null;
      ring = air ? (w.ring ?? 0) : 0;
    }
  }
  const direct = 1 - best;
  return [0, 1, 2].map(
    (i) => direct + ring * best * clamp(air?.[i] ?? 1, 0, 1),
  );
}

export function castersFor(detail, { touch = false, step = 0 } = {}) {
  let n = TRACE.tier[detail] ?? TRACE.tier.low;
  if (touch) n = Math.min(n, TRACE.touch);
  for (const at of TRACE.shedAt) if (step >= at) n -= 1;
  return Math.max(1, Math.min(TRACE.casters, n));
}

export const keyFix = (shade) =>
  shade.map((c) => 1 / Math.max(c, 1 / TRACE.most));

export const lobeOf = (roughness) =>
  TRACE.lobe.least + TRACE.lobe.k * roughness * roughness;

export function reflectAt(env, p, r, roughness, worlds) {
  if (roughness > TRACE.rough) return env;
  const lobe = lobeOf(roughness);
  let seen = env;
  // (the furthest first, so a nearer world is laid over it)
  for (let i = worlds.length - 1; i >= 0; i--) {
    const w = worlds[i];
    if (!w || !(w.r > 0)) continue;
    const b = sub(w.at, p);
    const db = len(b);
    if (db <= w.r) continue;
    const c = cover(lobe, Math.asin(w.r / db), apartOf(b, r));
    if (c <= 0) continue;
    // (where the ray meets it, or, passing by, the face nearest the ray)
    const t = Math.max(dot(b, r), 0);
    const q = sub([p[0] + r[0] * t, p[1] + r[1] * t, p[2] + r[2] * t], w.at);
    const h = w.r * w.r - dot(q, q);
    const hit =
      h > 0
        ? sub(
            [
              p[0] + r[0] * (t - Math.sqrt(h)),
              p[1] + r[1] * (t - Math.sqrt(h)),
              p[2] + r[2] * (t - Math.sqrt(h)),
            ],
            w.at,
          )
        : q;
    const n = len(hit) > 0 ? hit.map((x) => x / len(hit)) : [0, 0, 0];
    const lit = Math.max(dot(n, w.sun), 0) + TRACE.night;
    seen = seen.map((e, j) => e + (w.tone[j] * lit - e) * c);
  }
  return seen;
}

// The GLSL, its numbers TRACE's. After three's common chunk (PI) and before the lights.
export const TRACE_PARS = `
#define SL_CASTERS ${TRACE.casters}
uniform vec2 uSlTrace;
uniform vec4 uSlStar;
uniform vec3 uSlKeyDir;
uniform vec3 uSlKeyFix;
uniform vec4 uSlWorld[ SL_CASTERS ];
uniform vec4 uSlWorldAir[ SL_CASTERS ];
uniform vec3 uSlWorldSun[ SL_CASTERS ];
uniform vec3 uSlWorldTone[ SL_CASTERS ];
float slApart( vec3 a, vec3 b ) { return atan( length( cross( a, b ) ), dot( a, b ) ); }
float slCover( float a, float b, float d ) {
  if ( d >= a + b ) return 0.0;
  if ( d <= b - a ) return 1.0;
  if ( d <= a - b ) return ( b * b ) / ( a * a );
  float a2 = a * a;
  float b2 = b * b;
  float al = acos( clamp( ( d * d + a2 - b2 ) / ( 2.0 * d * a ), -1.0, 1.0 ) );
  float be = acos( clamp( ( d * d + b2 - a2 ) / ( 2.0 * d * b ), -1.0, 1.0 ) );
  float lens = a2 * al + b2 * be - 0.5 * sqrt( max( 0.0, ( - d + a + b ) * ( d + a - b ) * ( d - a + b ) * ( d + a + b ) ) );
  return clamp( lens / ( PI * a2 ), 0.0, 1.0 );
}
// the key's light still reaching p (view space), of its whole: the star's disc against the worlds'
vec3 slEclipse( vec3 p ) {
  vec3 s = uSlStar.xyz - p;
  float ds = length( s );
  if ( ds <= uSlStar.w ) return vec3( 1.0 );
  float sa = asin( min( 1.0, uSlStar.w / ds ) );
  float best = 0.0;
  vec4 air = vec4( 1.0, 1.0, 1.0, 0.0 );
  for ( int i = 0; i < SL_CASTERS; i ++ ) {
    vec4 w = uSlWorld[ i ];
    if ( w.w <= 0.0 ) continue;
    vec3 b = w.xyz - p;
    float db = length( b );
    if ( db >= ds || db <= w.w || dot( b, s ) <= 0.0 ) continue;
    float ab = asin( w.w / db );
    float apart = slApart( b, s );
    if ( apart >= sa + ab ) continue;
    float k = slCover( sa, ab, apart );
    if ( k > best ) { best = k; air = uSlWorldAir[ i ]; }
  }
  return vec3( 1.0 - best ) + air.w * best * clamp( air.rgb, 0.0, 1.0 );
}
// the radiance along r from p: what the probe saw, the worlds the ray's cone meets laid over it
vec3 slTraced( vec3 env, vec3 p, vec3 r, float rough ) {
  if ( uSlTrace.y <= 0.0 || rough > ${TRACE.rough.toFixed(3)} ) return env;
  float lobe = ${TRACE.lobe.least.toFixed(4)} + ${TRACE.lobe.k.toFixed(3)} * rough * rough;
  vec3 seen = env;
  for ( int j = 0; j < SL_CASTERS; j ++ ) {
    int i = SL_CASTERS - 1 - j;
    vec4 w = uSlWorld[ i ];
    if ( w.w <= 0.0 ) continue;
    vec3 b = w.xyz - p;
    float db = length( b );
    if ( db <= w.w ) continue;
    float c = slCover( lobe, asin( w.w / db ), slApart( b, r ) );
    if ( c <= 0.0 ) continue;
    float t = max( dot( b, r ), 0.0 );
    vec3 q = p + r * t - w.xyz;
    float h = w.w * w.w - dot( q, q );
    vec3 hit = h > 0.0 ? p + r * ( t - sqrt( h ) ) - w.xyz : q;
    float lit = max( dot( normalize( hit ), uSlWorldSun[ i ] ), 0.0 ) + ${TRACE.night.toFixed(4)};
    seen = mix( seen, uSlWorldTone[ i ] * lit, c );
  }
  return seen;
}`;

// (three r186's lines: the key's light as each point gets it, and the probe's reflection added)
export const DIRECT_FROM =
  "getDirectionalLightInfo( directionalLight, directLight );";
export const TRACE_DIRECT = `${DIRECT_FROM}
		if ( uSlTrace.x > 0.0 && dot( directLight.direction, uSlKeyDir ) > 0.999 ) directLight.color *= uSlKeyFix * slEclipse( geometryPosition );`;
export const REFLECT_FROM = "radiance += iblRadiance;";
export const TRACE_REFLECT =
  "radiance += slTraced( iblRadiance, geometryPosition, reflect( - geometryViewDir, geometryNormal ), material.roughness );";
