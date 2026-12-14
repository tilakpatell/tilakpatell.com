// Astra's terrain.js supplies the same 3D value noise for the observer
// sky and every photosphere. One repeatable 512² RG texture per scene,
// independent of the number of stars loaded as sectors come and go.
import * as THREE from 'three';

let noise;
// Red and green are consecutive slices of Astra terrain.js's 512² field.
// The other two channels are used only for terrain erosion.
export function starNoise() {
  if (noise) return noise;
  const n = 512;
  const data = new Uint8Array(n * n * 2);
  let state = 118009;
  for (let i = 0; i < data.length; i += 2) {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    data[i] = state >>> 24;
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    data[(y * n + x) * 2 + 1] = data[2 * (((y + 17) % n) * n + (x + 37) % n)];
  }
  const tex = new THREE.DataTexture(data, n, n, THREE.RGFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  noise = tex;
  return tex;
}

// From Astra's shader.js. Filter each octave with the angular footprint
// of the surface pixel, before the fine field can alias into the larger
// structures. The sampler's explicit LOD also works inside the shell's
// non-uniform branch, where implicit derivatives are undefined.
const GRANULES = /* glsl */ `
uniform sampler2D uTerrainNoise;
float astraNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec2 uv = (i.xy + vec2(37.0, 17.0) * mod(i.z, 512.0) + f.xy + 0.5) / 512.0;
  vec2 rg = textureLod(uTerrainNoise, uv, 0.0).rg;
  return mix(rg.x, rg.y, f.z) * 2.0 - 1.0;
}
float astraGranules(vec3 n, float footprint) {
  float result = 0.0, w = 0.53;
  for (int i = 0; i < 5; i++) {
    if (footprint >= 1.2) break;
    result += w * (1.0 - smoothstep(0.35, 1.2, footprint)) * astraNoise(n);
    w *= 0.54;
    n = n.yzx * 2.07;
    footprint *= 2.07;
  }
  return result;
}
`;

// A mapped star uses the warm solar continuum modulated by the red band
// of the supplied map. Other stars retain the colour of their spectral
// class. The map supplies linear colour, so undo its gamma before applying
// Astra's tint law. Seed offsets change the pattern without changing scale.
export const ASTRA_FUSION = /* glsl */ `${GRANULES}
vec3 astraFusion(vec3 n, float mu, float foot, float time, vec3 seed, vec3 colour, float solar) {
  vec3 q = n + vec3(0.00033 * time, 0.0, 0.0);
  float fine = astraGranules(q * 254.0 + seed, foot * 254.0);
  float curl = astraGranules(n * 12.0 + seed + fine * 0.32, foot * 12.0);
  float cells = astraGranules(n * 43.0 + seed + curl * 2.6, foot * 43.0);
  float faculae = smoothstep(0.23, 0.63, curl + 0.3 * fine);
  float spots = smoothstep(0.52, 0.71, curl - 0.29 * abs(cells));
  float limb = pow(max(0.001, mu), 0.38);
  float brightness = (0.78 + 0.42 * cells + 0.48 * fine + 0.76 * faculae)
    * (0.18 + 0.82 * limb) * (1.0 - 0.94 * spots);
  if (solar >= 0.0) {
    vec3 warm = mix(vec3(1.5, 0.32, 0.045), vec3(2.0, 1.12, 0.36),
                    clamp(0.55 + cells + fine * 0.55, 0.0, 1.0));
    return brightness * warm * (0.59 + solar * 0.7);
  }
  vec3 tint = sqrt(max(colour, vec3(0.0)));
  return brightness * mix(tint * tint, tint, 0.33) * 1.5;
}
`;

// The same height law runs on the home sun's billboard, the named suns,
// and the generated stars' ray-intersected shells. On low tiers a shell
// can keep the same radial profile while skipping the streamers.
export const ASTRA_FLARE = /* glsl */ `
vec3 astraFlare(float field, float alt, vec3 tint) {
  return tint * (1.0 + 0.63 * field) *
    (0.21 * exp(-alt * 4.0) + 0.057 * exp(-alt * 0.77)
    + 0.46 * exp(-alt * (34.0 - 22.0 * field)) + 0.56 * exp(-alt * 120.0));
}
vec3 astraCorona(vec3 n, float alt, vec3 tint, float time) {
  float field = astraGranules(n * 11.0 + 0.018 * time, 0.0);
  return astraFlare(field, alt, tint);
}
`;

export const ASTRA_CORONA = GRANULES + ASTRA_FLARE;
