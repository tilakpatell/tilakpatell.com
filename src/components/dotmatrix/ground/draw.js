// The gaming world's ground on the classic renderer: ./ground.js's grid as one
// mesh, painted with ./splat.js's four photo scans (src/lib/three/core.js's
// loadCore, which the scene calls: Poly Haven, CC0; colour, normal and ARM maps), each at its real
// size, blended by the weights on each vertex. Physically based: a standard
// material, its colour, roughness and occlusion from the scans, its normal the
// ground's bent by the scans' (in the world's frame, so a slope keeps its
// light). The one picture (lib/three/picture.js) lights it and puts its air on
// it, chained after this material's own shader.
//
//   groundGeometry(THREE, { grid, splat }) → BufferGeometry (position, normal, uv, splat)
//   groundMaterial(THREE, scans, { sizes, means }) → MeshStandardMaterial (scans: ROLES' { map, normalMap, arm },
//     in order; sizes, means: sizesOf(CORE), meansOf(CORE))
//   sizesOf(core), meansOf(core) → each scan's tile in metres and the brightness it is centred on
//   SCAN_GLSL: the fragment's uniforms and its blend (pure strings, tested)

import { ROLES } from './splat.js';

export function groundGeometry(THREE, { grid, splat }) {
  const { n, step, half, heights } = grid;
  const pos = new Float32Array(n * n * 3);
  const uv = new Float32Array(n * n * 2);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const k = j * n + i;
      pos.set([i * step - half, heights[k], j * step - half], k * 3);
      uv.set([i / (n - 1), j / (n - 1)], k * 2);
    }
  const index = new Uint32Array((n - 1) * (n - 1) * 6);
  let o = 0;
  for (let j = 0; j < n - 1; j++)
    for (let i = 0; i < n - 1; i++) {
      const a = j * n + i;
      index.set([a, a + n, a + 1, a + 1, a + n, a + n + 1], o);
      o += 6;
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('splat', new THREE.BufferAttribute(splat, 4));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

// metres a tile of each scan covers, in ROLES' order, and the brightness each is centred on, from the
// kit's index (lib/three/core's CORE, read by the caller: the gaming world's scene wears the scans)
export const sizesOf = (core) => ROLES.map((r) => core[r]?.metres ?? 2);
export const meansOf = (core) => ROLES.map((r) => core[r]?.mean ?? 0.8);
// each ground's own colour (sRGB): the scans are detail centred on one brightness
// (scripts/galaxy-textures.mjs), so the colour is the ground's and the scan its grain
export const TINTS = Object.freeze({ grass: 0x56702f, gravel: 0x8c8271, rock: 0x7a746a, sand: 0xb8a27c });

export const SCAN_GLSL = {
  vertexHead: 'attribute vec4 splat;\nvarying vec4 vSplat;\nvarying vec3 vGroundPos;\nvarying vec3 vGroundNormal;\n',
  vertexBody: 'vSplat = splat;\nvGroundPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvGroundNormal = normalize(mat3(modelMatrix) * objectNormal);\n',
  fragmentHead: [
    'varying vec4 vSplat;\nvarying vec3 vGroundPos;\nvarying vec3 vGroundNormal;',
    'uniform sampler2D uC0; uniform sampler2D uC1; uniform sampler2D uC2; uniform sampler2D uC3;',
    'uniform sampler2D uN0; uniform sampler2D uN1; uniform sampler2D uN2; uniform sampler2D uN3;',
    'uniform sampler2D uA0; uniform sampler2D uA1; uniform sampler2D uA2; uniform sampler2D uA3;',
    'uniform vec4 uSizes; uniform vec4 uMeans; uniform vec3 uTints[4];',
    // (a slow value noise over the ground, so a field is never one even colour)
    'float groundHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
    'float groundNoise(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(groundHash(i), groundHash(i + vec2(1.0, 0.0)), f.x), mix(groundHash(i + vec2(0.0, 1.0)), groundHash(i + vec2(1.0, 1.0)), f.x), f.y); }',
    // (each scan at two sizes, the second turned, so no tile repeats in a lattice)
    'vec4 groundTap(sampler2D t, vec2 p, float s) { vec2 q = p / s; vec2 r = mat2(0.8, -0.6, 0.6, 0.8) * p / (s * 2.7); return mix(texture2D(t, q), texture2D(t, r), 0.35); }',
    'vec4 groundBlend(sampler2D a, sampler2D b, sampler2D c, sampler2D d, vec2 p) {',
    '  vec4 w = vSplat / max(1e-4, dot(vSplat, vec4(1.0)));',
    '  return groundTap(a, p, uSizes.x) * w.x + groundTap(b, p, uSizes.y) * w.y + groundTap(c, p, uSizes.z) * w.z + groundTap(d, p, uSizes.w) * w.w;',
    '}',
  ].join('\n'),
  // each ground's colour, under its scan's grain (its light and shade, a little of its hue), and the slow noise
  color: [
    'vec4 gw4 = vSplat / max(1e-4, dot(vSplat, vec4(1.0)));',
    'vec2 gp = vGroundPos.xz;',
    'vec3 gd0 = groundTap(uC0, gp, uSizes.x).rgb / uMeans.x; vec3 gd1 = groundTap(uC1, gp, uSizes.y).rgb / uMeans.y;',
    'vec3 gd2 = groundTap(uC2, gp, uSizes.z).rgb / uMeans.z; vec3 gd3 = groundTap(uC3, gp, uSizes.w).rgb / uMeans.w;',
    'vec3 gl = vec3(0.2126, 0.7152, 0.0722);',
    'vec3 gc = uTints[0] * mix(vec3(dot(gd0, gl)), gd0, 0.35) * gw4.x + uTints[1] * mix(vec3(dot(gd1, gl)), gd1, 0.35) * gw4.y',
    '  + uTints[2] * mix(vec3(dot(gd2, gl)), gd2, 0.35) * gw4.z + uTints[3] * mix(vec3(dot(gd3, gl)), gd3, 0.35) * gw4.w;',
    'float gm = groundNoise(gp / 70.0) * 0.6 + groundNoise(gp / 17.0) * 0.4;',
    'diffuseColor.rgb *= gc * (0.78 + 0.44 * gm);',
  ].join('\n'),
  arm: 'vec3 groundArm = groundBlend(uA0, uA1, uA2, uA3, vGroundPos.xz).rgb;\nfloat roughnessFactor = roughness * groundArm.g;',
  occlusion: 'reflectedLight.indirectDiffuse *= groundArm.r; reflectedLight.indirectSpecular *= groundArm.r;',
  // the scans' normal, OpenGL's, over the ground's own in the world's frame, then into the view's
  normal: [
    'vec3 gn = groundBlend(uN0, uN1, uN2, uN3, vGroundPos.xz).xyz * 2.0 - 1.0;',
    'vec3 gw = normalize(vGroundNormal + vec3(gn.x, 0.0, -gn.y) * 0.9);',
    'normal = normalize((viewMatrix * vec4(gw, 0.0)).xyz);',
  ].join('\n'),
};

export function groundMaterial(THREE, scans, { sizes = ROLES.map(() => 2), means = ROLES.map(() => 0.8) } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  const blank = (r, g, b) => {
    const t = new THREE.DataTexture(Uint8Array.from([r, g, b, 255]), 1, 1);
    t.needsUpdate = true;
    return t;
  };
  const WHITE = blank(200, 200, 200);
  const FLAT = blank(128, 128, 255);
  const ARM = blank(255, 230, 0);
  const uniforms = {
    uSizes: { value: new THREE.Vector4(...sizes) },
    uMeans: { value: new THREE.Vector4(...means) },
    uTints: { value: ROLES.map((r) => new THREE.Color(TINTS[r])) },
  };
  ROLES.forEach((_, i) => {
    uniforms[`uC${i}`] = { value: scans[i]?.map ?? WHITE };
    uniforms[`uN${i}`] = { value: scans[i]?.normalMap ?? FLAT };
    uniforms[`uA${i}`] = { value: scans[i]?.arm ?? ARM };
  });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = SCAN_GLSL.vertexHead + sh.vertexShader.replace('#include <worldpos_vertex>', `#include <worldpos_vertex>\n${SCAN_GLSL.vertexBody}`);
    sh.fragmentShader = `${SCAN_GLSL.fragmentHead}\n${sh.fragmentShader}`
      .replace('#include <map_fragment>', `#include <map_fragment>\n${SCAN_GLSL.color}`)
      .replace('#include <roughnessmap_fragment>', SCAN_GLSL.arm)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${SCAN_GLSL.normal}`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>\n${SCAN_GLSL.occlusion}`);
  };
  m.customProgramCacheKey = () => 'dm-ground';
  m.userData.groundUniforms = uniforms;
  return m;
}
