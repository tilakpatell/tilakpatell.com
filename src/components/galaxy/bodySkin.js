// The game's planet skins (src/data/planetSkins.json, made by
// scripts/bf2017-planets.mjs) on the galaxy's bodies: the shader's part, and
// the rule for how much of the skin shows. From orbit a skinned world wears
// the game's colour, relief and clouds; as the ship comes down into its air
// the skin gives way to the procedural ground and the scans, so the close
// ground stays the site's. A body without a skin compiles exactly the shader
// it did before: withSkin is only spliced in for one with a skin.
//
// The game lays its planet maps on as three lays a map on a sphere: its
// planet meshes (levels/space/*/planet/planet_*_mesh, objects/planets/
// _planetmeshes/planet_01_mesh) carry UVs once round (u) and pole to pole once
// (v), and the maps, though stored square, are seamless round the planet. So
// the shader works out those UVs on the unit sphere itself (no mesh UVs:
// the site's sphere is its own), `tiles` times round for a gas giant's bands.

// The same chunk wears a generated planet's or moon's orbit map: the planet
// flight's bake of its own ground, colour and relief, so what shows from
// orbit is the ground you'd walk on (bodies.js's `orbit`). Its rows run from
// the north pole and its alpha is 0 under water, so it is turned over for
// the skin (skinBytes, skinRelief); its relief is already a normal map's
// tilt, which SKIN_NORMAL's decode turns into the height's own gradient.
//
// skinMixAt(dist, atmoTop) → 0..1: 1 from atmoTop × 1.5 radii out, 0 at atmoTop
// withSkin(frag, { glow }) → the surface shader with the SKIN chunk and its
//   two calls; with glow a number, the wet part glows in its own colour that
//   many times over (an orbit map's lava), and without, the text it always was
// skinFile(stem, tier, kind) → the tier's file for a map's stem, or null (low: none)
// SKIN_FRAG: the chunk (#ifdef SKIN; SKIN_NORMAL, SKIN_CLOUDS, SKIN_SEAS)
// ORBIT_SKIN: an orbit map's fade in (seconds), relief strength, the alpha
//   it is wet over, and its lava's glow
// skinBytes(map) → Uint8Array: an orbit map's colour as the skin's texture
// skinRelief(map) → Uint8Array | null: its relief the same way, or null with none

// (smoothstep: no step where the skin starts to give way)
export function skinMixAt(dist, atmoTop = 1.05) {
  const t = Math.min(1, Math.max(0, (dist - atmoTop) / (atmoTop * 0.5)));
  return t * t * (3 - 2 * t);
}

// the tiers the import writes (scripts/lib/bf2017-planets.mjs's sizesFor): the
// ultra colour and normal UASTC, everything else WebP; rings one size
const TIERS = ['mid', 'high', 'ultra'];
export function skinFile(stem, tier, kind = 'color') {
  if (!stem || !TIERS.includes(tier)) return null;
  if (kind === 'rings') return `${stem}-mid.webp`;
  return `${stem}-${tier}.${tier === 'ultra' && (kind === 'color' || kind === 'normal') ? 'ktx2' : 'webp'}`;
}

// uSkinK = (times round, normal strength, the normal's green sign, the
// colour's alpha at which the ground is water); uSkinC = (the clouds' times
// round, the coverage under which there's no cloud, -, -)
export const SKIN_FRAG = /* glsl */ `
#ifdef SKIN
uniform sampler2D uSkinColor;
uniform sampler2D uSkinNormal;
uniform sampler2D uSkinClouds;
uniform float uSkinMix; // 1 from orbit .. 0 in the air (and 0 until the colour's in)
uniform vec4 uSkinK;
uniform vec4 uSkinC;
// three's sphere UVs for a point on the unit sphere (u from the seam at -x,
// v up), and their slopes across the pixel: the u that doesn't jump at the
// seam lends its slope, so the seam's pixels take the mip their neighbours
// do (worked out before any branch: a derivative needs every pixel to reach it)
vec2 gSkinUv;
vec2 gSkinDx;
vec2 gSkinDy;
vec2 skinUv(vec3 P) {
  return vec2(atan(P.z, -P.x) / 6.2831853, 1.0 - acos(clamp(P.y, -1.0, 1.0)) / 3.14159265);
}
void skinUvs(vec3 P) {
  gSkinUv = skinUv(P);
  float a = gSkinUv.x;
  float b = fract(a + 0.5);
  vec2 ua = vec2(dFdx(a), dFdy(a));
  vec2 ub = vec2(dFdx(b), dFdy(b));
  vec2 du = dot(ua, ua) < dot(ub, ub) ? ua : ub;
  gSkinDx = vec2(du.x, dFdx(gSkinUv.y));
  gSkinDy = vec2(du.y, dFdy(gSkinUv.y));
}
// a map at uv, n times round, turned that much of the way round
vec4 skinAt(sampler2D t, vec2 uv, float turn, float n) {
  vec2 k = vec2(n, 1.0);
  return textureGrad(t, (uv + vec2(turn, 0.0)) * k, gSkinDx * k, gSkinDy * k);
}
void skin(vec3 P, inout Surf s) {
  skinUvs(P);
  float k = uSkinMix;
  if (k <= 0.0) return;
  vec4 c = skinAt(uSkinColor, gSkinUv, 0.0, uSkinK.x);
  s.alb = mix(s.alb, c.rgb, k);
  #ifdef SKIN_SEAS
  // (the game's smoothness, kept in the alpha: its seas are the smooth part)
  s.wet = mix(s.wet, smoothstep(uSkinK.w - 0.06, uSkinK.w + 0.06, c.a), k);
  #else
  s.wet *= 1.0 - k;
  #endif
  s.emit *= 1.0 - k;
  vec3 g = vec3(0.0);
  #ifdef SKIN_NORMAL
  // the map's tilt along the map's east and north (east: the way u grows)
  vec3 n = skinAt(uSkinNormal, gSkinUv, 0.0, uSkinK.x).xyz * 2.0 - 1.0;
  vec3 east = normalize(vec3(P.z, 0.0, -P.x) + vec3(1e-5, 0.0, 0.0));
  g = -(east * n.x + cross(P, east) * n.y * uSkinK.z) * uSkinK.y;
  #endif
  s.grad = mix(s.grad, g, k);
}
// the game's clouds as the cover (their light stays the site's), drifting
// at the look's own rate, and their shadow a little toward the sun
void skinClouds(vec3 P, inout Surf s, inout float thick) {
  #ifdef SKIN_CLOUDS
  float k = uSkinMix;
  if (k <= 0.0) return;
  float turn = uTime * uCloud.z / 6.2831853;
  float cov = smoothstep(uSkinC.y, 1.0, skinAt(uSkinClouds, gSkinUv, turn, uSkinC.x).r);
  s.cloud = mix(s.cloud, cov, k);
  s.shade = mix(s.shade, smoothstep(uSkinC.y, 1.0, skinAt(uSkinClouds, skinUv(normalize(P + gSunObj * 0.015)), turn, uSkinC.x).r) * 0.7, k);
  thick = mix(thick, cov, k);
  #endif
}
#endif`;

// where the two calls go in the surface shader's main (bodyShaders.js)
const AFTER_SURFACE = '  surface(P, s);\n';
const BEFORE_LIGHT = '  vec3 Gt = s.grad - P * dot(s.grad, P);\n  vec3 N = normalize';
const MAIN = 'void main() {\n  vec3 P = normalize(vObj);';

// the skin's emission line, and the one an orbit map's lava glows by: the
// wet part (alpha over uSkinK.w) in its own colour, `glow` times over
const EMIT = '  s.emit *= 1.0 - k;\n';
const glowing = (glow) => `  s.emit = mix(s.emit, c.rgb * smoothstep(uSkinK.w - 0.06, uSkinK.w + 0.06, c.a) * ${Number.isInteger(glow) ? glow.toFixed(1) : String(glow)}, k);\n`;

export function withSkin(frag, { glow = null } = {}) {
  for (const at of [AFTER_SURFACE, BEFORE_LIGHT, MAIN]) if (frag.split(at).length !== 2) throw new Error(`the surface shader has moved: no one place for ${JSON.stringify(at.slice(0, 24))}`);
  const chunk = typeof glow === 'number' ? SKIN_FRAG.replace(EMIT, glowing(glow)) : SKIN_FRAG;
  return frag
    .replace(MAIN, `${chunk}\n${MAIN}`)
    .replace(AFTER_SURFACE, `${AFTER_SURFACE}  #ifdef SKIN\n  skin(P, s);\n  #endif\n`)
    .replace(BEFORE_LIGHT, `  #ifdef SKIN\n  skinClouds(P, s, thick);\n  #endif\n${BEFORE_LIGHT}`);
}

// An orbit map's own numbers. It fades in over `fade` seconds once it is in
// and never gives way with distance: the procedural ground under it isn't
// the planet's. Its relief is drawn at `normal` strength, it is wet where
// its alpha is over `seas` (skinBytes turns the bake's water to 255), and a
// lava planet's lava glows `glow` times its colour: a bake writes every
// lava at 0.672 red in linear light, so 3.5 puts it at 2.35, over the
// universe's bloom threshold (1.7), as the lava family's own melt is
export const ORBIT_SKIN = Object.freeze({ fade: 0.6, normal: 0.35, seas: 0.5, glow: 3.5 });

// a map's rows turned over: the bake's row 0 is the north pole, a texture's
// the bottom, which skinUv's v = 0 (the south pole) reads
const turnedOver = (bytes, width, height) => {
  const out = new Uint8Array(width * height * 4);
  const row = width * 4;
  for (let j = 0; j < height; j++) out.set(bytes.subarray(j * row, (j + 1) * row), (height - 1 - j) * row);
  return out;
};

// the planet flight's baked orbit map as the skin's colour: turned over, and
// its alpha (0 under water) turned round, so water is 255 and SKIN_SEAS
// reads it as wet
export function skinBytes(map) {
  const out = turnedOver(map.rgba, map.width, map.height);
  for (let k = 3; k < out.length; k += 4) out[k] = 255 - out[k];
  return out;
}

// its relief as the skin's normal map: turned over the same way (the bytes
// are already a tilt the skin decodes), or null for a map with none
export const skinRelief = (map) => (map.relief ? turnedOver(map.relief, map.width, map.height) : null);
