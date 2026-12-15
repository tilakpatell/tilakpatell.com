// How the planets on the universe map are shaded, beyond their own maps
// (planets.js builds them and uses all of this):
// - the air: halo(radius, colour, seg, light), a halo just outside a planet's
//   edge, and airGlow(mat, colour, { night, sun }), a glow on its own rim and
//   its cities' lights on its night side, both following its sun, the halo
//   and the rim a ring of light with the sun behind it; and the night side
//   lit by the sky, never a black disc (lib/three/nightSide.js);
// - the ground: styleFor(u, T, { tier }) says what a planet's ground is given
//   (its cloud layer, its roughness, whether its detail comes up close), and
//   groundHooks(mat, style) adds it: the clouds' shadows, the detail, a sea's
//   glint;
// - the clouds: cloudShade(mat, sun), a cloud layer's own shade toward the
//   terminator;
// - the dusk: duskLight(mat, air, sun), its sun's light reddened by the air
//   it comes through toward the terminator (lib/three/scatter.js's curve,
//   the one its scattering air is drawn by);
// - the styles: celShade (C-137 as the show draws it) and ditherShade (Dot
//   Matrix in four greens);
// - variants(planets): the program variants all that makes, for the warm-up.

import * as THREE from 'three';
import { tileFbm } from '../../lib/texture';
import { NIGHT, NIGHT_GLSL, nightLight } from '../../lib/three/nightSide';
import { AIR } from './entry';
import { KEY } from './lighting';
import { scatterOf, sunThrough } from '../../lib/three/scatter';

export const LIGHT = new THREE.Vector3(-0.6, 0.62, 0.48).normalize(); // the scene's old fixed key: a planet's sun when it isn't given one

// The air round a planet, in its colour, brightest on its sunlit side: a
// halo just outside its edge (the back of a slightly bigger sphere, fading
// out from the limb) and a glow on the surface's own rim (added to the
// planet's material, below), so it's one extra draw a planet as before.
// the halo's reach, as a share of the planet's radius: the air's top, which
// the ship flies down into to land (entry.js), so what glows is what it goes into
const HALO = AIR;
// (low's air, and the pace's last steps: turned down from the tinted rim it
// was, 3 → 4.5 in its fall and 0.7 of its light, so it reads as a thin haze
// beside the scattering shell the other levels draw)
const HALO_FALL = 4.5;
const HALO_GAIN = 0.7;
const HALO_VERT = `
uniform vec3 uLight;
varying vec3 vN;
varying vec3 vV;
varying vec3 vL;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  vL = normalize((viewMatrix * vec4(uLight, 0.0)).xyz);
  gl_Position = projectionMatrix * mv;
}`;
const HALO_FRAG = `
${NIGHT_GLSL}
uniform vec3 uColor;
uniform float uStrength;
uniform float uReach;
varying vec3 vN;
varying vec3 vV;
varying vec3 vL;
void main() {
  vec3 n = normalize(vN);
  // how far out from the planet's edge this ray passes, 0 at the edge and 1
  // at the halo's, so the air thins out evenly rather than ending in a rim
  float c = -dot(n, normalize(vV));
  float x = clamp((sqrt(max(1.0 - c * c, 0.0)) * uReach - 1.0) / (uReach - 1.0), 0.0, 1.0);
  float lit = 0.12 + 0.88 * smoothstep(-0.45, 0.5, dot(n, vL));
  // (and with its sun behind it, the air lit through from behind: a ring
  // round the dark disc, brightest on the side the sun is)
  lit += ${NIGHT.rim.toFixed(2)} * backlitOf(dot(-normalize(vV), vL)) * (0.4 + 0.6 * smoothstep(-0.6, 0.6, dot(n, vL)));
  gl_FragColor = vec4(uColor * pow(1.0 - x, ${HALO_FALL.toFixed(1)}) * uStrength * ${HALO_GAIN.toFixed(2)} * lit, 1.0);
  #include <colorspace_fragment>
}`;

export const RIM = { idle: 0.5, hover: 1.3, selected: 0.95 };

export function halo(radius, color, seg, light = LIGHT) {
  const mat = new THREE.ShaderMaterial({
    vertexShader: HALO_VERT,
    fragmentShader: HALO_FRAG,
    uniforms: { uColor: { value: new THREE.Color(color) }, uStrength: { value: RIM.idle }, uLight: { value: light }, uReach: { value: HALO } },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.BackSide,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius * HALO, seg[0], seg[1]), mat);
  mesh.renderOrder = 2;
  return mesh;
}

// The glow on a planet's own rim, in its material, and (for Earth) its
// cities' lights on the night side: both follow the sun. The rim lights up
// round the whole limb as the sun comes round behind the planet (its air lit
// from behind), and the night side takes the sky's light: its ground's own
// colours at a fiftieth of the full sun's (the key's over π, as three's Lambert
// has it), all but neutral: dark, as a camera exposed for the day side has it
// (lib/three/nightSide.js). The rim keeps a thirtieth of itself on the night
// side, the air's own glow, where it kept a fifth. Not under Dot Matrix's four greens (ditherShade, already
// on it): its dark side is the darkest green, as a Game Boy draws it.
export const NIGHT_LIGHT = nightLight(KEY / Math.PI);
// (`lift`: false where the light on its night side is its ground's own, lib/three/bodyLight.js's `night`)
export function airGlow(mat, color, { night = null, sun = LIGHT, lift = !mat.userData.dither } = {}) {
  const u = {
    uRimColor: { value: new THREE.Color(color) },
    uRimStrength: { value: RIM.idle * 0.8 },
    uSunW: { value: sun },
    uNight: { value: night },
    uNightLight: { value: new THREE.Vector3(...NIGHT_LIGHT) },
  };
  mat.userData.air = u;
  // (after any hook the planet's builder gave it, such as Cybertron's skin)
  const prev = mat.onBeforeCompile;
  // (a key someone set, not three's default, which is the hook's own source)
  const prevKey = Object.hasOwn(mat, 'customProgramCacheKey') ? mat.customProgramCacheKey : null;
  mat.onBeforeCompile = (shader, renderer) => {
    prev?.call(mat, shader, renderer);
    Object.assign(shader.uniforms, u);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform vec3 uRimColor;\nuniform float uRimStrength;\nuniform vec3 uSunW;\nuniform sampler2D uNight;\nuniform vec3 uNightLight;\n${NIGHT_GLSL}`)
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          // (the sphere's own normal, not the relief's: a steep slope in the
          // normal map isn't the planet's edge)
          vec3 sunV = normalize((viewMatrix * vec4(uSunW, 0.0)).xyz);
          float day = dot(nonPerturbedNormal, sunV);
          float rim = pow(1.0 - saturate(dot(nonPerturbedNormal, normalize(vViewPosition))), 3.0);
          float behind = backlitOf(dot(-normalize(vViewPosition), sunV));
          totalEmissiveRadiance += uRimColor * rim * uRimStrength * (0.03 + 0.97 * smoothstep(-0.3, 0.6, day) + ${NIGHT.rim.toFixed(2)} * behind);
          ${lift ? 'totalEmissiveRadiance += diffuseColor.rgb * uNightLight * nightOf(day);' : ''}
          ${night ? 'totalEmissiveRadiance += texture2D(uNight, vMapUv).rgb * 1.5 * smoothstep(0.12, -0.3, day);' : ''}
        }`,
      );
  };
  mat.customProgramCacheKey = () => `${night ? 'air-night' : 'air'}${lift ? '-dusk' : ''}${prevKey ? `-${prevKey.call(mat)}` : ''}`;
  return mat;
}

// The dusk on a planet's ground: its sun's direct light reddened by the air
// it comes through, as its scattering shell reddens the sun in the air above
// (scatter.js's sunThrough), against noon's, so the day side keeps its
// brightness and only the terminator warms. Faded out past the terminator,
// where the only direct light is the scene's fill. For a world with real air
// on mid and up, not one drawn in flat colour (its bands would smear).
export function duskLight(mat, air, sun = LIGHT) {
  const s = scatterOf(air);
  const noon = sunThrough(s, 1);
  const u = {
    uDuskExt: { value: new THREE.Vector3(...s.extinction.map((e) => e * s.H)) },
    uDuskMie: { value: 1.1 * s.mie * (s.H / 3) },
    uDuskG: { value: new THREE.Vector2(s.g, s.gM) },
    uDuskNoon: { value: new THREE.Vector3(...noon) },
    uDuskSun: { value: sun },
  };
  mat.userData.dusk = u;
  const prev = mat.onBeforeCompile;
  const prevKey = Object.hasOwn(mat, 'customProgramCacheKey') ? mat.customProgramCacheKey : null;
  mat.onBeforeCompile = (shader, renderer) => {
    prev?.call(mat, shader, renderer);
    Object.assign(shader.uniforms, u);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform vec3 uDuskExt;\nuniform float uDuskMie;\nuniform vec2 uDuskG;\nuniform vec3 uDuskNoon;\nuniform vec3 uDuskSun;\nfloat duskAirmass(float mu, float g) { return 2.0 / (mu + sqrt(mu * mu + 4.0 * g * g)); }`)
      .replace(
        '#include <aomap_fragment>',
        `{
          float mu = dot(nonPerturbedNormal, normalize((viewMatrix * vec4(uDuskSun, 0.0)).xyz));
          vec3 through = exp(-(uDuskExt * duskAirmass(mu, uDuskG.x) + uDuskMie * duskAirmass(mu, uDuskG.y))) / uDuskNoon;
          vec3 dusk = mix(vec3(1.0), min(through, vec3(1.0)), smoothstep(-0.3, 0.0, mu));
          reflectedLight.directDiffuse *= dusk;
          reflectedLight.directSpecular *= dusk;
        }
        #include <aomap_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => `dusk${prevKey ? `-${prevKey.call(mat)}` : ''}`;
  return u;
}
// (its curve, as numbers: what the shader multiplies the sun by at `mu`)
export const duskOf = (air, mu) => {
  const s = scatterOf(air);
  const noon = sunThrough(s, 1);
  const w = Math.min(1, Math.max(0, (mu + 0.3) / 0.3));
  const k = w * w * (3 - 2 * w);
  return sunThrough(s, mu).map((t, i) => 1 + (Math.min(1, t / noon[i]) - 1) * k);
};
// What a planet's ground is given beyond its own maps (groundHooks): its
// cloud layer's texture, and whether that's an alpha map (read from its
// green) or a picture (read from its alpha); its roughness map; and whether
// the ground comes up in detail as you come in (not on low, not a station).
const CLOUDS = { middleearth: ['middleearth-clouds', false], breakingbad: ['breakingbad-clouds', true], rickmorty: ['rickmorty-clouds', false], caribbean: ['caribbean-clouds', true], invincible: ['invincible-clouds', true], potter: ['potter-clouds', true], travel: ['earth-clouds', true] };
const ROUGH = { travel: 'earth-rough' };
// (drawn in flat colour, cel or dithered: a mottle would undo it)
const FLAT = new Set(['rickmorty', 'gaming', 'marvel']);
// A cloud layer's own shade: thick cloud darkens toward the terminator, the
// sun coming through more of it on the slant (a third at most, by its own
// alpha, from the sun's height 0.5 down), so a deck of cloud has a lit top
// and a grey edge on the night side of it rather than lying on the world as
// white paint. With duskLight on it too, it warms there as its ground does.
export const CLOUD_SHADE = 0.35;
export function cloudShade(mat, sun = LIGHT) {
  const u = { uCloudSun: { value: sun } };
  mat.userData.cloudShade = u;
  const prev = mat.onBeforeCompile;
  const prevKey = Object.hasOwn(mat, 'customProgramCacheKey') ? mat.customProgramCacheKey : null;
  mat.onBeforeCompile = (shader, renderer) => {
    prev?.call(mat, shader, renderer);
    Object.assign(shader.uniforms, u);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uCloudSun;').replace(
      '#include <aomap_fragment>',
      `{
          float mu = dot(nonPerturbedNormal, normalize((viewMatrix * vec4(uCloudSun, 0.0)).xyz));
          reflectedLight.directDiffuse *= 1.0 - ${CLOUD_SHADE.toFixed(2)} * diffuseColor.a * (1.0 - smoothstep(0.0, 0.5, mu));
        }
        #include <aomap_fragment>`,
    );
  };
  mat.customProgramCacheKey = () => `cloud-shade${prevKey ? `-${prevKey.call(mat)}` : ''}`;
  return u;
}

// whether a world's ground takes the dusk (duskLight): real air, not drawn in flat colour
export const takesDusk = (u) => Boolean(u.air && !u.air.flat && !FLAT.has(u.id));
export function styleFor(u, T = {}, { tier = 'high' } = {}) {
  const [name, alpha] = CLOUDS[u.id] ?? [null, false];
  return { clouds: (name && tier !== 'low' && T[name]) || null, alpha, rough: T[ROUGH[u.id] ?? `${u.id}-rough`] ?? null, detail: u.kind !== 'core' && !u.portal && !FLAT.has(u.id) && tier !== 'low' };
}

// A fine noise tile, made once, for the ground's detail coming up close
let detailTex = null;
function detailTile() {
  if (detailTex) return detailTex;
  const N = 256;
  const f = tileFbm(7, { base: 4, octaves: 5 });
  const data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) data.fill(Math.round(f(x / N, y / N) * 255), (y * N + x) * 4, (y * N + x) * 4 + 4);
  detailTex = new THREE.DataTexture(data, N, N);
  detailTex.wrapS = detailTex.wrapT = THREE.RepeatWrapping;
  detailTex.magFilter = THREE.LinearFilter;
  detailTex.minFilter = THREE.LinearMipmapLinearFilter;
  detailTex.generateMipmaps = true;
  detailTex.needsUpdate = true;
  return detailTex;
}

// The ground's hooks, after airGlow's (and any the builder gave it), each
// with its own part of the cache key: the clouds' shadows on it (darkening
// the ground by up to 0.55 under them, their texture read where they've
// turned to over it, so it wraps: planetMaps.js's wrapRound), the ground's
// own detail fading in from three radii to 1.3 (so it mottles rather than
// blurs as you come in), in its colour and as relief (the same tile as a
// height, bumped by its screen-space slope: DETAIL_BUMP, so the relief the
// maps run out of carries on in the light, where the normal maps were pushed
// past 1 to fake it), and a floor on how glossy it can be (GLOSS_FLOOR: a
// sea's glint, small and bright, not a white disc; the baked roughness first
// raised to GLOSS_POW, so the seas the bakers left at 0.23 come down to it).
export const DETAIL_BUMP = 1.6;
export const GLOSS_FLOOR = 0.16;
// (the baked roughness raised to this: a sea at 0.23 goes to the floor, its glint small and bright; land at 0.9 stays 0.85)
export const GLOSS_POW = 1.5;
export function groundHooks(mat, { clouds, alpha, detail, rough }) {
  if (!clouds && !detail && !rough) return null;
  const u = {
    uClouds: { value: clouds },
    uCloudAlpha: { value: alpha ? 1 : 0 },
    uCloudTurn: { value: 0 },
    uDetail: { value: detail ? detailTile() : null },
    uCamDist: { value: 1e9 },
    uCloudOn: { value: 1 }, // (0 from the pace's step 3: no new shader)
  };
  mat.userData.ground = u;
  const prev = mat.onBeforeCompile;
  // (a key someone set, not three's default, which is the hook's own source)
  const prevKey = Object.hasOwn(mat, 'customProgramCacheKey') ? mat.customProgramCacheKey : null;
  mat.onBeforeCompile = (shader, renderer) => {
    prev?.call(mat, shader, renderer);
    Object.assign(shader.uniforms, u);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D uClouds;\nuniform float uCloudAlpha;\nuniform float uCloudTurn;\nuniform sampler2D uDetail;\nuniform float uCamDist;\nuniform float uCloudOn;`)
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        #ifdef USE_MAP
        ${clouds ? '{ vec4 cl = texture2D(uClouds, vec2(vMapUv.x - uCloudTurn, vMapUv.y)); diffuseColor.rgb *= 1.0 - 0.55 * uCloudOn * mix(cl.a, cl.g, uCloudAlpha); }' : ''}
        ${detail ? '{ float k = smoothstep(3.0, 1.3, uCamDist); diffuseColor.rgb *= mix(1.0, 0.82 + 0.36 * texture2D(uDetail, vMapUv * vec2(96.0, 48.0)).r, k); }' : ''}
        #endif`,
      )
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${rough ? `roughnessFactor = max(pow(roughnessFactor, ${GLOSS_POW.toFixed(2)}), ${GLOSS_FLOOR.toFixed(2)});` : ''}`)
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        ${
          detail
            ? `#ifdef USE_MAP
        {
          float k = smoothstep(3.0, 1.3, uCamDist);
          float hd = texture2D(uDetail, vMapUv * vec2(96.0, 48.0)).r;
          vec2 dH = vec2(dFdx(hd), dFdy(hd)) * ${DETAIL_BUMP.toFixed(2)} * k;
          vec3 sx = dFdx(-vViewPosition);
          vec3 sy = dFdy(-vViewPosition);
          vec3 r1 = cross(sy, normal);
          vec3 r2 = cross(normal, sx);
          float det = dot(sx, r1);
          normal = normalize(abs(det) * normal - sign(det) * (dH.x * r1 + dH.y * r2));
        }
        #endif`
            : ''
        }`,
      );
  };
  const parts = [clouds && 'clouds', detail && 'detail', rough && 'rough'].filter(Boolean).join('-');
  mat.customProgramCacheKey = () => `${parts}${prevKey ? `-${prevKey.call(mat)}` : ''}`;
  return u;
}

// C-137 as the show draws it: its sun's light in three flat bands (full
// above 0.55 of n·l, 0.72 down to 0.15, 0.45 to the terminator, night past
// it; any other light, the fill, a soft wash under them), each edge two pixels soft (from how fast the normal turns on the
// screen) so it doesn't crawl as the planet turns; no specular but a flat
// glint where it's glossy (its seas), as the show draws one; and, with `ink`,
// its limb inked: darkened by pow(1 − n·v, ink) × 0.8, so it's outlined like
// everything else in the show. Composes after any hook already on it.
// `light: false` (2026-12-14, the owner: the show's worlds keep their drawn design, “cartoon doesn't mean there
// isn't proper PBR textures or lighting”): the drawing is the surface's, its flat colours and its ink, and the
// light is the scene's. The bands are left out and three's own light loop stays, for a world lit by its own
// star (lib/three/bodyLight.js, hooked after this: a terminator by the star's size, a night side by the sky,
// a highlight where the surface is glossy); only the ink at its limb is kept.
export function celShade(mat, { bands = [0.55, 0.15], levels = [1, 0.72, 0.45], ink = 8, light = true } = {}) {
  const f = (v) => v.toFixed(3);
  const prev = mat.onBeforeCompile;
  const prevKey = Object.hasOwn(mat, 'customProgramCacheKey') ? mat.customProgramCacheKey : null;
  const inked = `${ink ? `outgoingLight *= 1.0 - 0.8 * pow(1.0 - saturate(dot(nonPerturbedNormal, normalize(vViewPosition))), ${f(ink)});` : ''}\n#include <opaque_fragment>`;
  if (!light) {
    mat.onBeforeCompile = (shader, renderer) => {
      prev?.call(mat, shader, renderer);
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', inked);
    };
    mat.customProgramCacheKey = () => `cel-art${ink ? `-ink${ink}` : ''}${prevKey ? `-${prevKey.call(mat)}` : ''}`;
    return mat;
  }
  mat.onBeforeCompile = (shader, renderer) => {
    prev?.call(mat, shader, renderer);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <lights_physical_pars_fragment>',
        `#include <lights_physical_pars_fragment>
        float celEdge;
        void RE_Direct_Cel(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
          float ndl = dot(geometryNormal, directLight.direction);
          float lit = ${f(levels[2])} * smoothstep(-celEdge, celEdge, ndl);
          lit = mix(lit, ${f(levels[1])}, smoothstep(${f(bands[1])} - celEdge, ${f(bands[1])} + celEdge, ndl));
          lit = mix(lit, ${f(levels[0])}, smoothstep(${f(bands[0])} - celEdge, ${f(bands[0])} + celEdge, ndl));
          // (only its own sun is drawn in bands, and glints, the show's one
          // light: the scene's cool fill, banded too, ruled three hard lines
          // across a plain sea and put a second sun in it, so it's a soft wash)
          float celKey = 1.0;
          #ifdef KEY_SUN
          celKey = step(0.9999, dot(directLight.direction, normalize((viewMatrix * vec4(uKeySunW, 0.0)).xyz)));
          lit = mix(0.6 * smoothstep(-0.2, 0.8, ndl), lit, celKey);
          #endif
          reflectedLight.directDiffuse += lit * directLight.color * BRDF_Lambert(material.diffuseContribution);
          float gloss = 1.0 - smoothstep(0.3, 0.6, material.roughness);
          float h = dot(geometryNormal, normalize(directLight.direction + geometryViewDir));
          reflectedLight.directSpecular += directLight.color * 0.35 * gloss * celKey * smoothstep(0.985 - celEdge, 0.985 + celEdge, h) * step(0.0, ndl);
        }
        // (the sky's light on it stays, flat; its reflection goes)
        void RE_IndirectSpecular_Cel(const in vec3 radiance, const in vec3 irradiance, const in vec3 clearcoatRadiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
          reflectedLight.indirectDiffuse += material.diffuseContribution * irradiance * RECIPROCAL_PI;
        }
        #undef RE_Direct
        #define RE_Direct RE_Direct_Cel
        #undef RE_IndirectSpecular
        #define RE_IndirectSpecular RE_IndirectSpecular_Cel`,
      )
      .replace('#include <lights_fragment_begin>', 'celEdge = max(length(fwidth(normal)), 1e-4) * 2.0;\n#include <lights_fragment_begin>')
      .replace('#include <opaque_fragment>', inked);
  };
  mat.customProgramCacheKey = () => `cel${ink ? `-ink${ink}` : ''}${prevKey ? `-${prevKey.call(mat)}` : ''}`;
  return mat;
}

// Dot Matrix as a Game Boy shows it: each pixel one of the four greens,
// picked by its own tone (the nearest of the four) stepped down by how lit
// it is against a 4 × 4 ordered dither, so the terminator is a Bayer pattern.
// The dither's cells are two of the page's pixels (gl_FragCoord over the
// ratio it's drawn at, `dpr`, a uniform the scene sets), so they're the same
// size on every screen and every pace step. With `outline`, the limb's last
// pixel in the lightest green, the screen's own edge to the world.
const BAYER = '0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0';
// (how lit a pixel in the full sun is, against its own colour: the key's
// strength over π, with the sky's; read in whichever of its colours it has
// most of, so an orange star on its greens isn't taken for a dim one)
const DITHER_FULL = 0.75;
export function ditherShade(mat, { palette, dpr = { value: 1 }, outline = false } = {}) {
  const u = { uPalette: { value: palette.map((c) => new THREE.Color(c)) }, uDpr: dpr };
  const prev = mat.onBeforeCompile;
  const prevKey = Object.hasOwn(mat, 'customProgramCacheKey') ? mat.customProgramCacheKey : null;
  mat.onBeforeCompile = (shader, renderer) => {
    prev?.call(mat, shader, renderer);
    Object.assign(shader.uniforms, u);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uPalette[4];\nuniform float uDpr;').replace(
      '#include <opaque_fragment>',
      `{
        const float bayer[16] = float[16](${BAYER});
        float own = 0.0;
        float best = 1e9;
        for (int i = 0; i < 4; i++) {
          float d = distance(diffuseColor.rgb, uPalette[i]);
          if (d < best) { best = d; own = float(i); }
        }
        vec3 has = step(vec3(0.02), diffuseColor.rgb);
        vec3 by = outgoingLight / max(diffuseColor.rgb, vec3(1e-3)) * has;
        float lit = clamp(max(by.r, max(by.g, by.b)) / ${DITHER_FULL.toFixed(2)}, 0.0, 1.0);
        vec2 cell = mod(floor(gl_FragCoord.xy / (uDpr * 2.0)), 4.0);
        float th = (bayer[int(cell.x) + int(cell.y) * 4] + 0.5) / 16.0;
        int tone = int(clamp(floor(own * lit + th), 0.0, 3.0));
        outgoingLight = uPalette[tone] * ${DITHER_FULL.toFixed(2)};
        ${outline ? 'float nv = dot(nonPerturbedNormal, normalize(vViewPosition));\n        if (nv < fwidth(nv) * 1.5) outgoingLight = uPalette[3] * ' + DITHER_FULL.toFixed(2) + ';' : ''}
      }
      #include <opaque_fragment>`,
    );
  };
  mat.customProgramCacheKey = () => `dither${outline ? '-outline' : ''}${prevKey ? `-${prevKey.call(mat)}` : ''}`;
  mat.userData.dither = u;
  return u;
}

// The shader variants the planets' own hooks make (the air's rim, the
// ground's, the styles'): each one a program the warm-up compiles before the
// first frame, so a count to keep an eye on. A variant is the material's kind,
// its hooks' key and which of its maps it has (each changes the program).
const SLOTS = ['map', 'normalMap', 'roughnessMap', 'emissiveMap', 'alphaMap', 'metalnessMap'];
export function variants(planets) {
  const out = new Set();
  for (const p of planets) {
    p.group.traverse((o) => {
      for (const m of [].concat(o.material ?? [])) {
        if (!Object.hasOwn(m, 'customProgramCacheKey')) continue;
        out.add([m.type, m.customProgramCacheKey(), SLOTS.map((s) => (m[s] ? 1 : 0)).join(''), o.isInstancedMesh ? 'instanced' : '', m.transparent ? 'blend' : ''].join('|'));
      }
    });
  }
  return out;
}
