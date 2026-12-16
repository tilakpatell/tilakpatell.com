// The ground's shadow on itself, on three.js: a heightfield round the eye
// drawn from straight above, then ./terrainshadow.js's march toward the sun
// for every texel, made again only when the eye or the sun has moved enough
// to show. A ground material reads it by world position. Near the eye, three's
// own shadow cascades add what is finer than a cell (rocks, small relief).
// Every level marches the same way: Low draws a coarser field (LEVELS).
//
//   createSunShadow({ level, spanM, metresPerUnit }) → {
//     uniforms: for a material that reads it (with SUN_SHADOW_READ_GLSL),
//     update(renderer, { ground, drawHeights, centre, up, north, sun }): once a frame. `centre` (world) is
//       the ground under the eye, `up` and `north` the frame there, `sun` toward the sun (unit, world).
//       `drawHeights(renderer, camera, target, glsl)` draws the ground into `target` from `camera` with
//       its own vertex path, writing `glsl`'s `shadowHeight(worldPosition)` to red (the new engine's
//       chunks morph in their vertex shader, so their material cannot be swapped); without it, `ground`
//       is drawn with a plain material that does the same,
//     targets: { heights, shadow }, the two render targets (for a check to read back),
//     dispose() }
//   SUN_SHADOW_READ_GLSL: `float terrainSun(vec3 worldPosition)`, 1 outside the field
//   HEIGHT_GLSL: `float shadowHeight(vec3 worldPosition)`, metres over the eye's tangent plane
//   LEVELS: the field's size at each level, and its reach
//   frameOf({ centre, up, north, spanM }) and uvOf(frame, p): the field's frame, and a world point's place in it

import * as THREE from 'three';
import { TERRAIN_SHADOW_GLSL } from './terrainshadow.js';

export const LEVELS = Object.freeze({
  ultra: Object.freeze({ size: 1024 }),
  high: Object.freeze({ size: 1024 }),
  mid: Object.freeze({ size: 768 }),
  low: Object.freeze({ size: 512 }),
});

export function frameOf({ centre, up, north, spanM }) {
  const u = new THREE.Vector3().copy(up).normalize();
  const n = new THREE.Vector3().copy(north).addScaledVector(u, -new THREE.Vector3().copy(north).dot(u)).normalize();
  const e = new THREE.Vector3().crossVectors(n, u).normalize();
  return { centre: new THREE.Vector3().copy(centre), up: u, north: n, east: e, spanM };
}

export function uvOf(frame, p) {
  const d = new THREE.Vector3().copy(p).sub(frame.centre);
  return [0.5 + d.dot(frame.east) / frame.spanM, 0.5 + d.dot(frame.north) / frame.spanM];
}

export const HEIGHT_GLSL = /* glsl */ `
uniform vec3 uTsCentre, uTsUp;
uniform float uTsMetres;
float shadowHeight(vec3 p) { return dot(p - uTsCentre, uTsUp) * uTsMetres; }
`;

export const SUN_SHADOW_READ_GLSL = /* glsl */ `
uniform sampler2D uTsShadow;
uniform vec3 uTsCentre, uTsEast, uTsNorth;
uniform float uTsSpan, uTsMetres;
float terrainSun(vec3 p) {
  vec3 d = (p - uTsCentre) * uTsMetres;
  vec2 uv = .5 + vec2(dot(d, uTsEast), dot(d, uTsNorth)) / uTsSpan;
  if (any(lessThan(uv, vec2(0.))) || any(greaterThan(uv, vec2(1.)))) return 1.;
  // the field's last cells fade to the open sun, so its edge draws no line
  float edge = smoothstep(0., .04, min(min(uv.x, uv.y), min(1. - uv.x, 1. - uv.y)));
  return mix(1., texture(uTsShadow, uv).r, edge);
}
`;

const MARCH_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uTsHeights;
uniform vec3 uTsSunLocal;
uniform float uTsCell, uTsReach, uTsSize;
out vec4 fragColor;
${TERRAIN_SHADOW_GLSL}
void main() {
  vec2 t = vec2(1. / uTsSize);
  fragColor = vec4(terrainSunAt(uTsHeights, gl_FragCoord.xy * t, t, uTsCell, uTsSunLocal, uTsReach), 0., 0., 1.);
}
`;

export function createSunShadow({ level = 'ultra', spanM = 64000, metresPerUnit = 1 } = {}) {
  const L = LEVELS[level] ?? LEVELS.ultra;
  const heights = new THREE.WebGLRenderTarget(L.size, L.size, { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const shadow = new THREE.WebGLRenderTarget(L.size, L.size, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  const uniforms = {
    uTsShadow: { value: shadow.texture },
    uTsHeights: { value: heights.texture },
    uTsCentre: { value: new THREE.Vector3() },
    uTsUp: { value: new THREE.Vector3(0, 1, 0) },
    uTsEast: { value: new THREE.Vector3(1, 0, 0) },
    uTsNorth: { value: new THREE.Vector3(0, 0, -1) },
    uTsSpan: { value: spanM },
    uTsMetres: { value: metresPerUnit },
    uTsSunLocal: { value: new THREE.Vector3(0, 0, 1) },
    uTsCell: { value: spanM / L.size },
    uTsReach: { value: spanM / 2 },
    uTsSize: { value: L.size },
  };
  const plain = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: 'varying vec3 vWorld; void main() { vec4 w = modelMatrix * vec4(position, 1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `${HEIGHT_GLSL}\nvarying vec3 vWorld; void main() { gl_FragColor = vec4(shadowHeight(vWorld), 0., 0., 1.); }`,
    side: THREE.DoubleSide,
  });
  const march = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, vertexShader: 'in vec3 position; void main() { gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: MARCH_FRAG, depthTest: false, depthWrite: false });
  const quadGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const quad = new THREE.Mesh(quadGeo, march);
  quad.frustumCulled = false;
  const marchScene = new THREE.Scene().add(quad);
  const quadCam = new THREE.Camera();
  const above = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 1);
  let last = null;

  function update(renderer, { ground, drawHeights, centre, up, north, sun }) {
    const f = frameOf({ centre, up, north, spanM });
    const s = new THREE.Vector3().copy(sun).normalize();
    const local = new THREE.Vector3(s.dot(f.east), s.dot(f.north), s.dot(f.up));
    // made again when the eye has crossed an eighth of the field, the frame has turned, or the sun moved 0.05°
    const moved = !last || last.centre.distanceTo(f.centre) * metresPerUnit > spanM / 8 || last.up.dot(f.up) < 0.999999 || last.sun.dot(local) < Math.cos((0.05 * Math.PI) / 180);
    if (!moved) return false;
    last = { centre: f.centre.clone(), up: f.up.clone(), sun: local.clone() };
    uniforms.uTsCentre.value.copy(f.centre);
    uniforms.uTsUp.value.copy(f.up);
    uniforms.uTsEast.value.copy(f.east);
    uniforms.uTsNorth.value.copy(f.north);
    uniforms.uTsSunLocal.value.copy(local);
    const half = spanM / 2 / metresPerUnit, tall = 20000 / metresPerUnit;
    Object.assign(above, { left: -half, right: half, top: half, bottom: -half, near: 0.1, far: 2 * tall });
    above.position.copy(f.centre).addScaledVector(f.up, tall);
    above.up.copy(f.north);
    above.lookAt(f.centre);
    above.updateProjectionMatrix();
    above.updateMatrixWorld();
    const kept = renderer.getRenderTarget();
    renderer.setRenderTarget(heights);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    if (drawHeights) drawHeights(renderer, above, heights, HEIGHT_GLSL);
    else if (ground) {
      const keptOverride = ground.overrideMaterial;
      ground.overrideMaterial = plain;
      renderer.render(ground, above);
      ground.overrideMaterial = keptOverride;
    }
    renderer.setRenderTarget(shadow);
    renderer.render(marchScene, quadCam);
    renderer.setRenderTarget(kept);
    return true;
  }

  function dispose() {
    heights.dispose(); shadow.dispose(); plain.dispose(); march.dispose(); quadGeo.dispose();
  }

  return { uniforms, update, dispose, level: L, targets: { heights, shadow } };
}
