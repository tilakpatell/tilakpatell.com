// A generated comet, photoreal (behind `?comets=photo`; off, universe/things
// draws today's stone, puff and cone). Three parts, each right from any side
// and from inside: the coma, a sphere drawn from within or without whose light
// is the exact column through a 1/r² cloud (lib/space/cometLight.js), dust's
// and gas's; the dust tail, grains Houdini flew under the star's light by size
// (scripts/houdini/space/rings/comet_tail.py), each drawn as a soft splat whose
// light is kept whole however big it is on the screen, lit by the dust's
// forward phase; and the nucleus, Houdini's pitted mesh (comet_nucleus.py),
// as dark as 67P's, lit by the star alone. The bakes come from the bucket;
// till they do (or if they never do) the coma is drawn alone.
//
// cometMode(search, hash) → 'photo' | 'current' (`?comets=photo`)
// COMET_PHOTO: { nucleus (its radius, of the comet's size), coma (the coma's
//   radius, of its size), splat (a grain's spread, of the tail's length, young
//   and old), dust, gas (the coma's two brightnesses), tail, ions (the dust
//   tail's and the gas tail's), ionLength (the gas tail's, of the dust's),
//   aberration (radians the gas tail leans behind the motion), run: [the knots'
//   speed, the kinks' (tail lengths a second), the kinks' size (of the length),
//   a disconnection's period (seconds)] }
// tailFrame(dir, motion) → { x, y, z } (THREE.Vector3 each): the tail bake's
//   axes in the map: x from the star, y behind the comet's motion, z square
// createCometPhoto({ size, tailLength, grains, reach, ions, nucleus }) →
//   { group, coma, dust, ions, nucleus, update({ head, dir, motion, colour, camera, t }), dispose() }
//   grains: the dust bake's Float32Array (x, y, z, weight, beta, age a grain; AU),
//   reach: its 95% reach (AU), scaled to tailLength; ions: the gas bake's (x, y, z, s,
//   weight a point; its length 1); nucleus: a BufferGeometry or null
//   update with the head (the group's parent's frame), the way from the star (unit),
//   the way the comet moves (unit), the star's light on it (THREE.Color), the clock (s)

import * as THREE from 'three';
import { COMET_LIGHT, COMET_LIGHT_GLSL } from '../../../lib/space/cometLight';

export const COMET_PHOTO = Object.freeze({
  nucleus: 0.05,
  coma: 4,
  splat: Object.freeze([0.004, 0.03]),
  dust: 0.06,
  gas: 0.025,
  tail: 2.5,
  ions: 1.5,
  ionLength: 1.3,
  aberration: 0.07,
  run: Object.freeze([0.004, 0.006, 0.02, 240]),
});

const f = (v) => (Number.isInteger(v) ? v.toFixed(1) : String(v));

export function cometMode(search = globalThis.location?.search ?? '', hash = globalThis.location?.hash ?? '') {
  const q = new URLSearchParams(search);
  const h = new URLSearchParams(hash.split('?')[1] ?? '');
  return q.get('comets') === 'photo' || h.get('comets') === 'photo' ? 'photo' : 'current';
}

export function tailFrame(dir, motion) {
  const x = new THREE.Vector3().copy(dir).normalize();
  const y = new THREE.Vector3().copy(motion).addScaledVector(x, -x.dot(motion)).negate();
  if (y.lengthSq() < 1e-12) y.set(0, 1, 0).addScaledVector(x, -x.y);
  y.normalize();
  const z = new THREE.Vector3().crossVectors(x, y);
  return { x, y, z };
}

// the coma: a sphere drawn from inside or out, the column through it from the eye (or its near side)
// to its far side, less the cloud's density at its edge so it fades to nothing there
const COMA_VERT = /* glsl */ `
  varying vec3 vW;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;
export const COMA_FRAG = /* glsl */ `
  uniform vec3 uHead;
  uniform float uR;
  uniform float uCore;
  uniform vec3 uSun;
  uniform vec3 uColour;
  uniform float uDust;
  uniform float uGas;
  varying vec3 vW;
  ${COMET_LIGHT_GLSL}
  void main() {
    vec3 ray = normalize(vW - cameraPosition);
    vec3 oc = uHead - cameraPosition;
    float tc = dot(oc, ray);
    float b = length(oc - ray * tc);
    float half_ = sqrt(max(uR * uR - b * b, 0.0));
    // (t measured from the point nearest the head: the chord from where the eye is, or the near side, to the far side)
    float t0 = max(-tc, -half_);
    float t1 = half_;
    if (t1 <= t0) discard;
    float core = uCore * uR;
    float col = comaColumn(b, t0, t1, core) - (t1 - t0) / (uR * uR + core * core);
    // (in the radius's units, so it is the same picture at any size)
    col *= uR;
    float cosPhase = dot(uSun, -ray);
    vec3 dust = vec3(${COMET_LIGHT.dustHue.map(f).join(', ')}) * uDust * dustPhase(cosPhase);
    vec3 gas = vec3(${COMET_LIGHT.gasHue.map(f).join(', ')}) * uGas;
    gl_FragColor = vec4(uColour * (dust + gas) * max(col, 0.0), 1.0);
    #include <colorspace_fragment>
  }
`;

// the dust tail: a grain a splat, its light the same however many pixels it covers (so none
// shimmers from afar nor blazes near), faded as the eye comes inside its spread
const DUST_VERT = /* glsl */ `
  attribute vec3 grain; // weight, beta, age
  uniform float uScale;
  uniform vec2 uSplat;
  uniform float uDays;
  uniform float uProj;
  uniform float uMost;
  uniform vec3 uSun;
  varying float vLight;
  varying float vBeta;
  ${COMET_LIGHT_GLSL}
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vec4 mv = viewMatrix * w;
    float d = max(-mv.z, 1e-4);
    float spread = uScale * mix(uSplat.x, uSplat.y, sqrt(clamp(grain.z / uDays, 0.0, 1.0)));
    float px = spread * uProj / d;
    float drawn = clamp(px, 1.5, uMost);
    // (its light: weight × phase over the area drawn, a surface brightness in the tail's own units, so a
    // big comet is as bright as a small one; the eye inside a grain's spread sees it fade)
    vec3 ray = normalize(w.xyz - cameraPosition);
    float phase = dustPhase(dot(uSun, -ray));
    float s = spread / uScale;
    vLight = grain.x * phase * (px * px) / (drawn * drawn) / (s * s) * smoothstep(0.5, 2.0, d / spread);
    vBeta = grain.y;
    gl_PointSize = drawn;
    gl_Position = projectionMatrix * mv;
  }
`;
const DUST_FRAG = /* glsl */ `
  uniform vec3 uColour;
  uniform float uGain;
  varying float vLight;
  varying float vBeta;
  void main() {
    vec2 c = gl_PointCoord * 2.0 - 1.0;
    float r2 = dot(c, c);
    if (r2 > 1.0) discard;
    float k = exp(-4.0 * r2);
    // (the smallest grains, scattering bluer light less, a touch whiter; the biggest warm)
    vec3 hue = mix(vec3(${COMET_LIGHT.dustHue.map(f).join(', ')}), vec3(1.0), 0.4 * vBeta);
    gl_FragColor = vec4(uColour * hue * (uGain * vLight * k), 1.0);
    #include <colorspace_fragment>
  }
`;

// the gas tail: the baked streamers (x down the tail, its length 1), the CO+ ions' blue glow, the
// same in every direction (fluorescence, no phase); down them run knots of light and kinks that whip
// across, growing as they go, and now and then the tail breaks off and drifts away (a disconnection)
const ION_VERT = /* glsl */ `
  attribute vec2 ion; // s, weight
  uniform float uScale;
  uniform float uTime;
  uniform float uProj;
  uniform float uMost;
  uniform vec4 uRun; // knots' speed (lengths a second), kinks' speed, kinks' size, a disconnection's period (s)
  varying float vLight;
  void main() {
    float s = ion.x;
    // (kinks: waves running out from the head, two crossing, each growing down the tail)
    float ph = s * 7.0 - uTime * uRun.y;
    vec3 p = position;
    p.y += uRun.z * s * (sin(6.2831853 * ph) + 0.5 * sin(6.2831853 * (ph * 2.3 + 0.37)));
    p.z += uRun.z * s * 0.7 * sin(6.2831853 * (ph * 1.7 + 0.61));
    vec4 w = modelMatrix * vec4(p, 1.0);
    vec4 mv = viewMatrix * w;
    float d = max(-mv.z, 1e-4);
    float spread = uScale * mix(0.0015, 0.006, s);
    float px = spread * uProj / d;
    float drawn = clamp(px, 1.5, uMost);
    // (knots: brighter stretches running out from the head, faster further down)
    float kn = fract(s * 3.0 - uTime * uRun.x);
    float knot = 1.0 + 1.6 * exp(-pow((kn - 0.5) * 9.0, 2.0)) * smoothstep(0.02, 0.15, s);
    // (a disconnection: every period the tail beyond a gap runs off, the gap moving out from the head)
    float cut = fract(uTime / uRun.w) * 1.6 - 0.2;
    float gone = 1.0 - 0.85 * smoothstep(cut - 0.03, cut, s) * (1.0 - smoothstep(cut, cut + 0.08, s)) * step(0.0, cut);
    float sp = spread / uScale;
    vLight = ion.y * knot * gone * (px * px) / (drawn * drawn) / (sp * sp) * smoothstep(0.5, 2.0, d / spread);
    gl_PointSize = drawn;
    gl_Position = projectionMatrix * mv;
  }
`;
const ION_FRAG = /* glsl */ `
  uniform vec3 uColour;
  uniform float uGain;
  varying float vLight;
  void main() {
    vec2 c = gl_PointCoord * 2.0 - 1.0;
    float r2 = dot(c, c);
    if (r2 > 1.0) discard;
    gl_FragColor = vec4(uColour * vec3(${COMET_LIGHT.ionHue.map(f).join(', ')}) * (uGain * vLight * exp(-4.0 * r2)), 1.0);
    #include <colorspace_fragment>
  }
`;

const NUCLEUS_FRAG = /* glsl */ `
  uniform vec3 uSun;
  uniform vec3 uColour;
  varying vec3 vN;
  void main() {
    // (as dark as 67P's: an albedo of 0.04, the star its only light)
    float ndl = max(dot(normalize(vN), uSun), 0.0);
    gl_FragColor = vec4(uColour * 0.04 * ndl, 1.0);
    #include <colorspace_fragment>
  }
`;
const NUCLEUS_VERT = /* glsl */ `
  varying vec3 vN;
  void main() {
    vN = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
  }
`;

const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };

export function createCometPhoto({ size, tailLength, grains = null, reach = 1, ions: ionBake = null, nucleus = null }) {
  const group = new THREE.Group();
  group.name = 'comet-photo';
  const sun = new THREE.Vector3(1, 0, 0);
  const colour = new THREE.Color(1, 1, 1);

  const R = size * COMET_PHOTO.coma;
  const comaMat = new THREE.ShaderMaterial({
    vertexShader: COMA_VERT,
    fragmentShader: COMA_FRAG,
    uniforms: {
      uHead: { value: new THREE.Vector3() },
      uR: { value: R },
      uCore: { value: COMET_LIGHT.core },
      uSun: { value: sun },
      uColour: { value: colour },
      uDust: { value: COMET_PHOTO.dust },
      uGas: { value: COMET_PHOTO.gas },
    },
    side: THREE.BackSide,
    ...additive,
  });
  const coma = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), comaMat);
  coma.name = 'comet-coma';
  coma.scale.setScalar(R);
  coma.frustumCulled = false;
  group.add(coma);

  let dust = null;
  if (grains?.length >= 6) {
    const n = Math.floor(grains.length / 6);
    const pos = new Float32Array(n * 3);
    const g = new Float32Array(n * 3);
    let days = 0;
    let total = 0;
    for (let i = 0; i < n; i++) {
      pos.set(grains.subarray(i * 6, i * 6 + 3), i * 3);
      g[i * 3] = grains[i * 6 + 3];
      g[i * 3 + 1] = grains[i * 6 + 4];
      g[i * 3 + 2] = grains[i * 6 + 5];
      days = Math.max(days, grains[i * 6 + 5]);
      total += grains[i * 6 + 3];
    }
    // (each grain's weight a share of the whole, so a bake of any count draws the same tail)
    for (let i = 0; i < n; i++) g[i * 3] /= total;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('grain', new THREE.BufferAttribute(g, 3));
    const scale = tailLength / reach;
    const mat = new THREE.ShaderMaterial({
      vertexShader: DUST_VERT,
      fragmentShader: DUST_FRAG,
      uniforms: {
        uScale: { value: tailLength },
        uSplat: { value: new THREE.Vector2(...COMET_PHOTO.splat) },
        uDays: { value: days || 1 },
        uProj: { value: 1000 },
        uMost: { value: 96 },
        uSun: { value: sun },
        uColour: { value: colour },
        uGain: { value: COMET_PHOTO.tail },
      },
      ...additive,
    });
    dust = new THREE.Points(geo, mat);
    dust.name = 'comet-dust';
    dust.frustumCulled = false;
    dust.scale.setScalar(scale);
    group.add(dust);
  }

  let ions = null;
  const ionLength = tailLength * COMET_PHOTO.ionLength;
  if (ionBake?.length >= 5) {
    const n = Math.floor(ionBake.length / 5);
    const pos = new Float32Array(n * 3);
    const at = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      pos.set(ionBake.subarray(i * 5, i * 5 + 3), i * 3);
      at[i * 2] = ionBake[i * 5 + 3];
      at[i * 2 + 1] = ionBake[i * 5 + 4];
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('ion', new THREE.BufferAttribute(at, 2));
    const mat = new THREE.ShaderMaterial({
      vertexShader: ION_VERT,
      fragmentShader: ION_FRAG,
      uniforms: {
        uScale: { value: ionLength },
        uTime: { value: 0 },
        uProj: { value: 1000 },
        uMost: { value: 64 },
        uRun: { value: new THREE.Vector4(...COMET_PHOTO.run) },
        uColour: { value: colour },
        uGain: { value: COMET_PHOTO.ions },
      },
      ...additive,
    });
    ions = new THREE.Points(geo, mat);
    ions.name = 'comet-ions';
    ions.frustumCulled = false;
    ions.scale.setScalar(ionLength);
    group.add(ions);
  }

  let core = null;
  if (nucleus) {
    core = new THREE.Mesh(nucleus, new THREE.ShaderMaterial({ vertexShader: NUCLEUS_VERT, fragmentShader: NUCLEUS_FRAG, uniforms: { uSun: { value: sun }, uColour: { value: colour } } }));
    core.name = 'comet-nucleus';
    nucleus.computeBoundingSphere();
    core.scale.setScalar((size * COMET_PHOTO.nucleus) / (nucleus.boundingSphere?.radius || 1));
    group.add(core);
  }

  const basis = new THREE.Matrix4();
  const lean = new THREE.Vector3();
  const across = new THREE.Vector3();
  const headW = new THREE.Vector3();
  const scaleW = new THREE.Vector3();
  const size2 = new THREE.Vector2();
  return {
    group,
    coma,
    dust,
    ions,
    nucleus: core,
    update({ head, dir, motion, colour: light, camera, renderer = null, t = 0 }) {
      group.position.copy(head);
      const { x, y, z } = tailFrame(dir, motion);
      if (dust) {
        basis.makeBasis(x, y, z);
        dust.quaternion.setFromRotationMatrix(basis);
      }
      if (ions) {
        // (the ions ride the star's wind, a few degrees behind the comet's motion: aberration)
        const a = COMET_PHOTO.aberration;
        lean.copy(x).multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a));
        across.copy(y).multiplyScalar(Math.cos(a)).addScaledVector(x, -Math.sin(a));
        basis.makeBasis(lean, across, z);
        ions.quaternion.setFromRotationMatrix(basis);
        ions.material.uniforms.uTime.value = t % 1e5;
      }
      group.updateMatrixWorld(true);
      // (the way to the star, in the world: the group's parent may be turned)
      sun.copy(x).negate().transformDirection(group.parent?.matrixWorld ?? group.matrixWorld);
      if (light) colour.copy(light);
      comaMat.uniforms.uHead.value.copy(group.getWorldPosition(headW));
      const k = group.getWorldScale(scaleW).x;
      comaMat.uniforms.uR.value = R * k;
      if (dust) dust.material.uniforms.uScale.value = tailLength * k;
      if (ions) ions.material.uniforms.uScale.value = ionLength * k;
      if (camera?.projectionMatrix) {
        // (a world unit at unit distance, in pixels: the drawing buffer's height over the view's)
        const h = renderer?.getDrawingBufferSize?.(size2).y ?? 1080;
        const proj = (h * camera.projectionMatrix.elements[5]) / 2;
        if (dust) dust.material.uniforms.uProj.value = proj;
        if (ions) ions.material.uniforms.uProj.value = proj;
      }
    },
    dispose() {
      coma.geometry.dispose();
      comaMat.dispose();
      dust?.geometry.dispose();
      dust?.material.dispose();
      ions?.geometry.dispose();
      ions?.material.dispose();
      core?.material.dispose();
      group.removeFromParent();
    },
  };
}
