// What keeps a world standing on its floor instead of floating over it,
// without a shadow map: three layers, after Bruno Simon's folio.
// Pure helpers and blob instancing live in ./groundingCore.js so
// groundingNodes.js reaches no GLSL.

import * as THREE from 'three';
import { BOUNCE, SHADE_TINT, blobPlacement, clamp01, createBlobShadowsBase, loadFloorShadow, maskWeights, shadeTint } from './groundingCore';

export { BOUNCE, SHADE_TINT, blobPlacement, loadFloorShadow, maskWeights, shadeTint };

function groundVertex(vs, { normal = false, base = false } = {}) {
  let out = vs;
  const decl = [];
  if (!out.includes('varying vec3 vGroundPos;')) decl.push('varying vec3 vGroundPos;');
  if (normal && !out.includes('varying vec3 vGroundN;')) decl.push('varying vec3 vGroundN;');
  if (base && !out.includes('varying float vGroundBase;')) decl.push('varying float vGroundBase;');
  if (!decl.length) return out;
  out = out.replace('#include <common>', `#include <common>\n${decl.join('\n')}`);
  const nrm = out.includes('#include <beginnormal_vertex>') ? 'objectNormal' : 'normal';
  const body = [];
  if (decl.includes('varying vec3 vGroundPos;')) body.push('vGroundPos = (modelMatrix * gp).xyz;');
  if (decl.includes('varying vec3 vGroundN;')) body.push(`{ vec3 gn = ${nrm};\n  #ifdef USE_INSTANCING\n  gn = mat3(instanceMatrix) * gn;\n  #endif\n  vGroundN = mat3(modelMatrix) * gn; }`);
  if (decl.includes('varying float vGroundBase;')) body.push('vGroundBase = (modelMatrix * gb).y;');
  const at = out.includes('#include <worldpos_vertex>') ? '#include <worldpos_vertex>' : '#include <project_vertex>';
  return out.replace(
    at,
    `${at}
    {
      vec4 gp = vec4(transformed, 1.0);
      vec4 gb = vec4(0.0, 0.0, 0.0, 1.0);
      #ifdef USE_INSTANCING
        gp = instanceMatrix * gp;
        gb = instanceMatrix * gb;
      #endif
      ${body.join('\n      ')}
    }`,
  );
}

const SUN_LINE = 'getDirectionalLightInfo( directionalLight, directLight );';

export function floorShadowShader({ vertexShader, fragmentShader }, { areas = 1, mover = false } = {}, chunks = THREE.ShaderChunk) {
  const n = Math.max(1, Math.floor(areas));
  const vs = groundVertex(vertexShader);
  const reads = Array.from(
    { length: n },
    (_, i) => `
    {
      vec2 uv = (p.xz - uMaskRect[${i}].xy) * uMaskRect[${i}].zw;
      if (uv.x > 0.0 && uv.y > 0.0 && uv.x < 1.0 && uv.y < 1.0) {
        vec4 m = texture2D(uMask[${i}], uv);
        v = vec2(mix(gPick(m, uMaskMix.x), gPick(m, uMaskMix.y), uMaskMix.z), m.a);
      }
    }`,
  ).join('');
  const pars = /* glsl */ `
${fragmentShader.includes('varying vec3 vGroundPos;') ? '' : 'varying vec3 vGroundPos;'}
${mover ? 'uniform vec2 uMoverRange;' : ''}
uniform sampler2D uMask[${n}];
uniform vec4 uMaskRect[${n}];
uniform vec3 uMaskMix;
uniform vec3 uShadeTint;
uniform float uShadeMix;
uniform float uSunFloor;
float gPick(vec4 m, float c) { return c < 0.5 ? m.r : c < 1.5 ? m.g : c < 2.5 ? m.b : 1.0; }
vec2 gRead(vec3 p) {
  vec2 v = vec2(1.0);${reads}
  return v;
}
`;
  const lights = chunks.lights_fragment_begin;
  const cut = mover ? 'mix(0.45, 1.0, gSun)' : 'mix(uSunFloor, 1.0, gSun)';
  const sun = typeof lights === 'string' && lights.includes(SUN_LINE) ? lights.replace(SUN_LINE, `${SUN_LINE}\n\t\tdirectLight.color *= ${cut};`) : null;
  const swapped = { sun: false, sky: false, shade: false };
  let fs = fragmentShader.replace('#include <common>', `#include <common>\n${pars}`).replace(
    '#include <clipping_planes_fragment>',
    `#include <clipping_planes_fragment>
    vec2 gV = gRead(vGroundPos);${mover ? '\n    if (vGroundPos.y < uMoverRange.x || vGroundPos.y > uMoverRange.y) gV = vec2(1.0);' : ''}
    float gSun = gV.x;
    float gSky = ${mover ? 'mix(0.7, 1.0, gV.y)' : 'mix(0.35, 1.0, gV.y)'};`,
  );
  if (sun && fs.includes('#include <lights_fragment_begin>')) {
    fs = fs.replace('#include <lights_fragment_begin>', sun);
    swapped.sun = true;
  }
  if (fs.includes('#include <aomap_fragment>')) {
    fs = fs.replace('#include <aomap_fragment>', '#include <aomap_fragment>\n\treflectedLight.indirectDiffuse *= gSky;\n\treflectedLight.indirectSpecular *= gSky;');
    swapped.sky = true;
  }
  if (!mover && fs.includes('#include <opaque_fragment>')) {
    fs = fs.replace('#include <opaque_fragment>', 'outgoingLight *= mix(vec3(1.0), uShadeTint, uShadeMix * (1.0 - min(gSun, gV.y)));\n#include <opaque_fragment>');
    swapped.shade = true;
  }
  return { vertexShader: vs, fragmentShader: fs, swapped };
}

const shared = new WeakMap();
function floorUniforms(bake) {
  let u = shared.get(bake);
  if (!u) {
    const shade = bake.shade?.isColor ? bake.shade : new THREE.Color(bake.shade ?? 0x5a3420);
    u = {
      uMask: { value: bake.areas.map((a) => a.texture) },
      uMaskRect: { value: bake.areas.map((a) => new THREE.Vector4(a.x0, a.z0, 1 / a.w, 1 / a.d)) },
      uMaskMix: { value: new THREE.Vector3(3, 3, 0) },
      uShadeTint: { value: shadeTint(shade, bake.shadeLuminance ?? SHADE_TINT.luminance, SHADE_TINT.saturation) },
      uShadeMix: { value: bake.shadeMix ?? SHADE_TINT.mix },
      uSunFloor: { value: bake.sunFloor ?? 0 },
    };
    shared.set(bake, u);
  }
  return u;
}

export function floorShadow(material, bake) {
  if (!material || !bake?.areas?.length) return material;
  const uniforms = floorUniforms(bake);
  const areas = bake.areas.length;
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (sh, r) => {
    before?.call(material, sh, r);
    Object.assign(sh.uniforms, uniforms);
    const out = floorShadowShader(sh, { areas });
    sh.vertexShader = out.vertexShader;
    sh.fragmentShader = out.fragmentShader;
  };
  const key = material.customProgramCacheKey;
  material.customProgramCacheKey = () => `${key ? key.call(material) : ''}|floorShadow:${areas}`;
  material.userData.floorShadow = uniforms;
  material.needsUpdate = true;
  return material;
}

export function setFloorMask(bake, index, texture) {
  const area = bake?.areas?.[index];
  if (!area) return;
  area.texture = texture;
  const u = shared.get(bake);
  if (u) u.uMask.value[index] = texture;
}

export function standIn(material, bake) {
  if (!material || !bake?.areas?.length || material.userData?.standIn) return material;
  const f = floorUniforms(bake);
  const [lo, hi] = bake.range ?? [-1e9, 1e9];
  const uniforms = { uMask: f.uMask, uMaskRect: f.uMaskRect, uMaskMix: f.uMaskMix, uShadeTint: { value: new THREE.Color(1, 1, 1) }, uShadeMix: { value: 0 }, uSunFloor: { value: 0 }, uMoverRange: { value: new THREE.Vector2(lo - 2, hi + 8) } };
  const areas = bake.areas.length;
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (sh, r) => {
    before?.call(material, sh, r);
    Object.assign(sh.uniforms, uniforms);
    const out = floorShadowShader(sh, { areas, mover: true });
    sh.vertexShader = out.vertexShader;
    sh.fragmentShader = out.fragmentShader;
  };
  const key = material.customProgramCacheKey;
  material.customProgramCacheKey = () => `${key ? key.call(material) : ''}|standIn:${areas}`;
  material.userData.standIn = uniforms;
  material.needsUpdate = true;
  return material;
}

export function setFloorTime(bake, tod, sun = 1) {
  if (!bake?.areas?.length) return;
  const [a, b, t] = maskWeights(tod, bake.times);
  const u = floorUniforms(bake);
  u.uMaskMix.value.set(a, b, t);
  u.uShadeMix.value = (bake.shadeMix ?? SHADE_TINT.mix) * clamp01(Number.isFinite(sun) ? sun : 1);
}

export function bounceShader({ vertexShader, fragmentShader }, { base = false, mask = false } = {}) {
  const vs = groundVertex(vertexShader, { normal: true, base });
  const decl = ['uniform vec3 uBounceColor;', 'uniform float uBounceFloor, uBounceHeight, uBounceStrength, uBounceOffset;'];
  if (mask) {
    decl.push(`uniform sampler2D uBounceMask;
uniform vec4 uBounceRect;
uniform vec2 uBounceRange;
float gFloor(vec3 p) {
  vec2 uv = (p.xz - uBounceRect.xy) * uBounceRect.zw;
  if (uv.x <= 0.0 || uv.y <= 0.0 || uv.x >= 1.0 || uv.y >= 1.0) return uBounceFloor;
  vec4 m = texture2D(uBounceMask, uv);
  float v = m.g * 65280.0 + m.b * 255.0;
  if (v < 0.5) return uBounceFloor;
  return uBounceRange.x + (v - 1.0) / 65534.0 * (uBounceRange.y - uBounceRange.x);
}`);
  }
  if (!fragmentShader.includes('varying vec3 vGroundPos;')) decl.unshift('varying vec3 vGroundPos;');
  decl.unshift('varying vec3 vGroundN;');
  if (base) decl.unshift('varying float vGroundBase;');
  const floor = base ? 'vGroundBase + uBounceFloor' : mask ? 'gFloor(vGroundPos)' : 'uBounceFloor';
  const found = fragmentShader.includes('#include <opaque_fragment>');
  const fs = fragmentShader.replace('#include <common>', `#include <common>\n${decl.join('\n')}`).replace(
    '#include <opaque_fragment>',
    `{
      float bD = pow(clamp(1.0 - (vGroundPos.y - (${floor})) / uBounceHeight, 0.0, 1.0), 2.0) * uBounceStrength;
      float bA = clamp((dot(normalize(vGroundN), vec3(0.0, -1.0, 0.0)) + uBounceOffset) * 1.5, 0.0, 1.0);
      outgoingLight = mix(outgoingLight, uBounceColor, bD * bA);
    }
    #include <opaque_fragment>`,
  );
  return { vertexShader: vs, fragmentShader: fs, swapped: { bounce: found } };
}

export function bounce(material, { color, height = BOUNCE.height, strength = BOUNCE.strength, angleOffset = BOUNCE.angleOffset, floor = 0, mask = null } = {}) {
  if (!material || material.userData?.bounce) return material;
  const base = floor === 'instance';
  const area = !base && mask?.areas?.[0];
  const uniforms = {
    uBounceColor: { value: color?.isColor ? color : new THREE.Color(color ?? 0xb08a5a) },
    uBounceFloor: { value: base ? 0 : Number(floor) || 0 },
    uBounceHeight: { value: height },
    uBounceStrength: { value: strength },
    uBounceOffset: { value: angleOffset },
  };
  if (area) {
    const [lo, hi] = mask.range ?? [0, 1];
    Object.assign(uniforms, {
      uBounceMask: { value: area.texture },
      uBounceRect: { value: new THREE.Vector4(area.x0, area.z0, 1 / area.w, 1 / area.d) },
      uBounceRange: { value: new THREE.Vector2(lo, hi) },
    });
  }
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (sh, r) => {
    before?.call(material, sh, r);
    Object.assign(sh.uniforms, uniforms);
    const out = bounceShader(sh, { base, mask: Boolean(area) });
    sh.vertexShader = out.vertexShader;
    sh.fragmentShader = out.fragmentShader;
  };
  const key = material.customProgramCacheKey;
  material.customProgramCacheKey = () => `${key ? key.call(material) : ''}|bounce:${base ? 1 : 0}${area ? ':mask' : ''}`;
  material.userData.bounce = uniforms;
  material.needsUpdate = true;
  return material;
}

const BLOB_VERT = /* glsl */ `
attribute float aBlob;
varying vec2 vUv;
varying float vA;
void main() {
  vUv = uv;
  vA = aBlob;
  vec4 p = vec4(position, 1.0);
  #ifdef USE_INSTANCING
    p = instanceMatrix * p;
  #endif
  gl_Position = projectionMatrix * modelViewMatrix * p;
}`;

const BLOB_FRAG = /* glsl */ `
uniform vec3 uShade;
uniform float uOpacity;
uniform float uFade;
varying vec2 vUv;
varying float vA;
void main() {
  vec2 q = abs(vUv - 0.5);
  float d = clamp(length(max(q - (0.5 - uFade), 0.0)) / uFade, 0.0, 1.0);
  float a = (0.5 + 0.5 * cos(3.14159265 * d)) * vA * uOpacity;
  gl_FragColor = vec4(uShade * a, a);
}`;

const classicBlobMaterial = ({ color, opacity, fade }) =>
  new THREE.ShaderMaterial({
    uniforms: { uShade: { value: color?.isColor ? color : new THREE.Color(color) }, uOpacity: { value: opacity }, uFade: { value: fade } },
    vertexShader: BLOB_VERT,
    fragmentShader: BLOB_FRAG,
    transparent: true,
    depthWrite: false,
    premultipliedAlpha: true,
    blending: THREE.MultiplyBlending,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

export const createBlobShadows = (opts) => createBlobShadowsBase(classicBlobMaterial, opts);
