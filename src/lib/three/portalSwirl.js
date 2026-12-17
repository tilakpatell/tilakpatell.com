// Rick's portal's swirl as a surface: a sheet of glowing goo going down a
// plughole, solved in Houdini (scripts/houdini/ships/portal_swirl.py) and
// baked to a flipbook whose ends meet. Each frame carries the sheet's relief,
// its thickness and its glow (swirl-<n>.webp: R, G, B) and the way the goo
// moves (flow-<n>.webp: R, G the velocity, B the folds' curl), so the shader
// blends one frame into the next along the flow, with no doubled image
// between them.
//
// The face is a MeshPhysicalMaterial: the relief bends its normal (wet light
// runs along the folds), the glow is its own light in the face's palette
// (lib/three/rickPortal.js's RICK_PORTAL_LIGHT: cool, warm, hot, eased under
// its ceiling), and at the rim, where the goo thins, it is clear enough to
// bend what is behind it (three's transmission). Every level draws the same
// swirl, from a smaller bake on the lower ones.
//
// flipbookAt(t, { frames, rate }) → { a, b, k }: the two frames at a moment and how far between
// cellOf(i, cols, rows) → [u, v]: a frame's corner in its atlas, as three loads it
// swirlOf(level) → { size, swirl, flow, meta }: the files a level draws
// loadSwirl(level, { renderer }) → Promise<{ meta, swirl, flow, size }>
// createSwirlMaterial() → { material, uniforms, use(baked), update(t, open) }

import * as THREE from 'three';
import { loadBytes } from '../assetLoad';
import { loadTexture } from './textures';

export const SWIRL_BASE = '/portal-swirl-v1';
export const SWIRL_HALF = 1.32; // the bake's square, in lip radii from the eye (the lip at 1)
// (each level's frames, in pixels: the same solve, halved)
export const SWIRL_LEVELS = { low: 256, mid: 256, high: 512, ultra: 512 };

export function swirlOf(level) {
  const size = SWIRL_LEVELS[level] ?? SWIRL_LEVELS.mid;
  return { size, swirl: `${SWIRL_BASE}/swirl-${size}.webp`, flow: `${SWIRL_BASE}/flow-${size}.webp`, meta: `${SWIRL_BASE}/swirl.json` };
}

export function flipbookAt(t, { frames, rate }) {
  const f = (((t * rate) % frames) + frames) % frames;
  const a = Math.min(frames - 1, Math.floor(f));
  return { a, b: (a + 1) % frames, k: f - a };
}

// (an atlas left to right, top row first; three's textures are flipped, so the top row is at v near 1)
export function cellOf(i, cols, rows) {
  return [(i % cols) / cols, (rows - 1 - Math.floor(i / cols)) / rows];
}

export function loadSwirl(level, { renderer = null } = {}) {
  const s = swirlOf(level);
  const meta = loadBytes(s.meta).then((buf) => JSON.parse(new TextDecoder().decode(buf)));
  const data = (url) => loadTexture(url, { renderer, color: false });
  return Promise.all([meta, data(s.swirl), data(s.flow)]).then(([m, swirl, flow]) => ({ meta: m, swirl, flow, size: s.size }));
}

// The flipbook read along its flow. uv: the face's, 0 to 1 across the bake's square.
export const SWIRL_GLSL = /* glsl */ `
uniform sampler2D uSwirlMap;
uniform sampler2D uFlowMap;
uniform vec3 uSwirlCells; // columns, rows, the inset that keeps a cell's samples off its neighbours
uniform vec4 uSwirlFrame; // the two frames' corners in the atlas
uniform float uSwirlK; // how far from the first to the second
uniform float uSwirlFlow; // the flow's top, in face uv a frame
vec2 sw_cell(vec2 corner, vec2 uv) {
  return corner + clamp(uv, uSwirlCells.z, 1.0 - uSwirlCells.z) / uSwirlCells.xy;
}
vec3 sw_flowAt(vec2 corner, vec2 uv) {
  vec3 f = texture2D(uFlowMap, sw_cell(corner, uv)).rgb;
  return vec3((f.rg - 0.5) * 2.0 * uSwirlFlow, f.b);
}
// the goo at uv, given the two frames' flow there: each frame carried along it to the moment between
vec3 sw_goo(vec2 uv, vec2 fa, vec2 fb) {
  vec3 a = texture2D(uSwirlMap, sw_cell(uSwirlFrame.xy, uv - fa * uSwirlK)).rgb;
  vec3 b = texture2D(uSwirlMap, sw_cell(uSwirlFrame.zw, uv + fb * (1.0 - uSwirlK))).rgb;
  return mix(a, b, uSwirlK);
}
`;

// The face, read into a MeshPhysicalMaterial's own steps (three's meshphysical chunks)
const PARS = /* glsl */ `
${SWIRL_GLSL}
uniform float uSwirlOpen; // the face's size, 0 shut to 1 open
uniform float uSwirlHalf;
uniform float uSwirlTexel; // a texel, in face uv
uniform float uSwirlBump; // the relief's height, in face uv
uniform float uSwirlLight; // its glow's strength
uniform float uSwirlT;
uniform float uBlue;
vec3 sw_palette(vec3 c) { return mix(c, c.brg, uBlue); }
`;

// after map_fragment: where the goo is, how thick, its colour; and the rim, clear enough to see through
const READ = /* glsl */ `
  // opening: the goo spills out from the eye (its front at uSwirlOpen lip radii), the swirl itself growing
  // less than the front does, so it reads as goo running outward and not a picture scaled up
  float swOpen = max(uSwirlOpen, 1e-3);
  vec2 swP = (vUv * 2.0 - 1.0) * uSwirlHalf;
  vec2 swO = swP / mix(0.45, 1.0, smoothstep(0.0, 1.0, min(swOpen, 1.0)));
  vec2 swUv = swO / (2.0 * uSwirlHalf) + 0.5;
  float swR = length(swO);
  float swFront = length(swP) / (swOpen * 1.04);
  vec3 swFa = sw_flowAt(uSwirlFrame.xy, swUv);
  vec3 swFb = sw_flowAt(uSwirlFrame.zw, swUv);
  vec3 swG = sw_goo(swUv, swFa.xy, swFb.xy);
  float swThick = swG.g;
  float swGlow = swG.b;
  float swCurl = mix(swFa.z, swFb.z, uSwirlK);
  // solid within the lip (a gap in the goo shows the throat, not space); ragged where the goo runs over it
  float swInner = smoothstep(0.99, 0.9, swR);
  float swCover = clamp(max(swInner, smoothstep(0.02, 0.22, swThick)), 0.0, 1.0) * step(swR, uSwirlHalf * 0.995);
  // (the spilling front, ragged with the goo's own thickness: thick goo runs ahead)
  float swEdge = 1.0 - smoothstep(0.9 + 0.12 * swThick, 1.0 + 0.12 * swThick, swFront);
  swCover *= swEdge;
  if (swCover < 0.003) discard;
  // the goo's own colour, a deep green, paler where it is thick
  diffuseColor.rgb = sw_palette(mix(vec3(0.004, 0.035, 0.006), vec3(0.03, 0.2, 0.025), swThick));
  diffuseColor.a = swCover;
  // the rim: thin goo over the lip, which what is behind it shows through, bent
  float swRim = smoothstep(0.72, 0.97, swR) * (1.0 - 0.6 * smoothstep(0.35, 0.8, swThick));
`;

// after roughnessmap_fragment: wet, a little duller where it is thin and tearing
const ROUGH = /* glsl */ `
  roughnessFactor = mix(0.28, 0.07, smoothstep(0.05, 0.6, swThick));
`;

// after normal_fragment_maps: the relief's slope, in the plane's own frame
const NORMAL = /* glsl */ `
  {
    float e = uSwirlTexel * 1.5;
    float hx = sw_goo(swUv + vec2(e, 0.0), swFa.xy, swFb.xy).r - sw_goo(swUv - vec2(e, 0.0), swFa.xy, swFb.xy).r;
    float hy = sw_goo(swUv + vec2(0.0, e), swFa.xy, swFb.xy).r - sw_goo(swUv - vec2(0.0, e), swFa.xy, swFb.xy).r;
    vec3 q0 = dFdx(-vViewPosition);
    vec3 q1 = dFdy(-vViewPosition);
    vec2 st0 = dFdx(vUv);
    vec2 st1 = dFdy(vUv);
    vec3 n0 = normal;
    vec3 q1p = cross(q1, n0);
    vec3 q0p = cross(n0, q0);
    vec3 T = q1p * st0.x + q0p * st1.x;
    vec3 B = q1p * st0.y + q0p * st1.y;
    float det = max(dot(T, T), dot(B, B));
    float sc = det == 0.0 ? 0.0 : inversesqrt(det);
    vec3 slope = vec3(-hx, -hy, 0.0) * uSwirlBump / (2.0 * e);
    normal = normalize(T * sc * slope.x + B * sc * slope.y + n0);
  }
`;

// after emissivemap_fragment: the goo's own light, hottest fresh at the lip and deep in the throat
const GLOW = /* glsl */ `
  {
    float d = swR;
    float fall = 1.0 - smoothstep(0.12, 1.0, d);
    float heat = swThick * (0.22 + 0.75 * swGlow + 1.25 * fall) + 0.18 * swCurl * swThick;
    // the front, while it is still spilling, is fresh goo: hot
    float front = exp(-pow((swFront - 0.95) / 0.06, 2.0)) * (1.0 - smoothstep(0.85, 1.0, uSwirlOpen));
    heat += front * (0.5 + swThick);
    vec3 cool = vec3(0.012, 0.16, 0.02);
    vec3 warm = vec3(0.13, 1.0, 0.09);
    vec3 hot = vec3(0.72, 1.0, 0.42);
    vec3 c = mix(mix(cool, warm, smoothstep(0.0, 0.45, heat)), hot, smoothstep(0.45, 1.5, heat));
    vec3 light = c * (0.025 + 1.35 * heat);
    // the throat between the arms, lit from further down
    light += warm * exp(-d * d / 0.07) * 0.6 * (1.0 - 0.5 * swThick);
    float peak = max(light.r, max(light.g, light.b));
    light *= 1.3 * (1.0 - exp(-peak / 1.3)) / max(peak, 1e-4);
    // the light at the bottom: a point
    float eye = d / 0.05;
    light += vec3(0.8, 1.0, 0.58) * exp(-eye * eye) * 6.0;
    totalEmissiveRadiance = sw_palette(light) * uSwirlLight * swCover;
  }
`;

const inject = (src) =>
  src
    .replace('#include <common>', `#include <common>\n${PARS}`)
    .replace('#include <map_fragment>', `#include <map_fragment>\n${READ}`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${ROUGH}`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${NORMAL}`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${GLOW}`)
    .replace(
      '#include <transmission_fragment>',
      THREE.ShaderChunk.transmission_fragment
        .replace('material.transmission = transmission;', 'material.transmission = transmission * swRim;')
        .replace('material.thickness = thickness;', 'material.thickness = thickness * (0.3 + swThick);'),
    );

export function createSwirlMaterial() {
  const uniforms = {
    uSwirlMap: { value: null },
    uFlowMap: { value: null },
    uSwirlCells: { value: new THREE.Vector3(8, 8, 0.5 / 512) },
    uSwirlFrame: { value: new THREE.Vector4() },
    uSwirlK: { value: 0 },
    uSwirlFlow: { value: 0 },
    uSwirlOpen: { value: 1 },
    uSwirlHalf: { value: SWIRL_HALF },
    uSwirlTexel: { value: 1 / 512 },
    uSwirlBump: { value: 0.006 },
    uSwirlLight: { value: 1 },
    uSwirlT: { value: 0 },
    uBlue: { value: 0 },
  };
  const material = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.12,
    metalness: 0,
    ior: 1.34,
    specularIntensity: 1,
    transmission: 0.9,
    thickness: 0.12,
    attenuationColor: new THREE.Color(0.25, 1, 0.3),
    attenuationDistance: 0.35,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  material.defines = { ...material.defines, USE_UV: '' }; // (keeping its own PHYSICAL and STANDARD)
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = inject(shader.fragmentShader);
  };
  material.customProgramCacheKey = () => 'portal-swirl-1';

  let book = null;
  const corner = [0, 0];
  return {
    material,
    uniforms,
    get ready() {
      return !!book;
    },
    use({ meta, swirl, flow, size }) {
      book = { frames: meta.frames, rate: meta.fps, cols: meta.cols, rows: meta.rows };
      uniforms.uSwirlMap.value = swirl;
      uniforms.uFlowMap.value = flow;
      uniforms.uSwirlCells.value.set(meta.cols, meta.rows, 0.5 / size);
      uniforms.uSwirlTexel.value = 1 / size;
      uniforms.uSwirlFlow.value = meta.flowTop / (2 * meta.half);
    },
    update(t, open) {
      uniforms.uSwirlT.value = t;
      uniforms.uSwirlOpen.value = Math.max(0.001, open);
      if (!book) return;
      const f = flipbookAt(t, book);
      corner.splice(0, 2, ...cellOf(f.a, book.cols, book.rows));
      uniforms.uSwirlFrame.value.set(...corner, ...cellOf(f.b, book.cols, book.rows));
      uniforms.uSwirlK.value = f.k;
    },
    dispose() {
      material.dispose();
    },
  };
}
