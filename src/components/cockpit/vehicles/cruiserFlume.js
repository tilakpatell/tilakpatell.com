// Through Rick’s portal: the show’s green swirl on a disc in the air ahead,
// and, past it, the flume you ride while the universe is made behind the
// cockpit (./timeline.js’s cruise). The cruiser fires the portal and floors
// it at the disc as ever; a launch that gets to its cruise with the universe
// still being made goes on through, into a tube of the same goo swirling
// round the glass (painted in the portal’s own flat inks, a dark line where
// two meet, pale rings rushing past, sparks flung off it), with the far
// mouth a bright portal down the end. Once the universe is made the far
// mouth rushes in and fills the dome for the green flash. Three draws: the
// tube, the sparks, the far mouth.
//
//   portalDisc() → { mesh, u }: the portal, `u.open` growing it from a point
//   flumeAt(s, { launching, lt, plan, cruise, cruised }) → { at, through, exit }:
//     where the dive is drawn: `at` the launch’s moment the street and the
//     portal stand at (the launch’s own, or run on by the cruise’s clock while
//     the launch’s time stands), `through` once the cruiser is in the flume,
//     `exit` how far the far mouth has come (0 … 1, at the flash). `s` keeps
//     how far in the cruise got ({ in: 0 }). Pure, for tests.
//   flumeLook() → { tube, sparks, disc }: its materials (their twins on the
//     node renderer, ./cruiserNodesFlume.js), FLUME their sizes
//   cruiserFlume({ y, look }) → { group, resize(h), update(t, { through, exit }), dispose }

import * as THREE from 'three';
import { RICK_PORTAL_NOISE, RICK_PORTAL_OUTPUT } from '../../../lib/three/rickPortal';
import { SWIRL_GLSL } from '../../rickmorty/swirl';
import { clamp01 } from '../timeline';

// the show’s portal on a disc: `open` grows it from a point
export function portalDisc() {
  const PAD = 1.22;
  const u = { t: { value: 0 }, open: { value: 0 }, seed: { value: 3.7 } };
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    uniforms: u,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform float t, open, seed;
      varying vec2 vUv;
      ${SWIRL_GLSL}
      void main() {
        vec4 c = portalLinear((vUv * 2.0 - 1.0) * ${PAD.toFixed(2)}, t, open, seed);
        if (c.a < 0.004) discard;
        gl_FragColor = c;
        ${RICK_PORTAL_OUTPUT}
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(1, 64), mat);
  return { mesh, u };
}

export function flumeAt(s, { launching, lt, plan, cruise = null, cruised = false }) {
  if (!launching || plan.cruise == null) {
    s.in = 0;
    s.cut = null;
    return { at: lt, through: false, exit: 0 };
  }
  const span = plan.peak - plan.cruise;
  // in the cruise: on through the portal at the launch’s own pace (so the
  // dive doesn’t check as the launch’s time stands), then the flume
  if (cruise != null) {
    s.in = Math.max(s.in, clamp01(cruise / span));
    return { at: plan.cruise + span * s.in, through: s.in >= 1, exit: 0 };
  }
  const k = clamp01((lt - plan.cruise) / span);
  if (cruised && s.in >= 1) return { at: plan.peak, through: true, exit: lt > plan.cruise ? k : 0 };
  // a cruise over before the cruiser got through: the rest of the dive, from
  // where it had got to, in the launch’s time that’s left
  if (cruised) {
    if (s.cut == null) s.cut = s.in;
    return { at: plan.cruise + span * (s.cut + (1 - s.cut) * k), through: false, exit: 0 };
  }
  return { at: lt, through: false, exit: 0 };
}

const LEN = 150; // the flume’s length ahead, metres
const RAD = 6.5; // its radius at the cruiser, narrowing to the far mouth
const FAR = -112; // where the far mouth hangs while you cruise
const SPARKS = 180;

// The flume’s three materials (./cruiserNodesFlume.js has their twins on
// the node renderer): the tube’s, the sparks’ and the far mouth’s portal,
// each with its `uniforms` (t, fade; and px, the sparks’ size).
export const FLUME = { LEN, RAD, SPARKS };
export function flumeLook() {
  // the tube: the goo swirling round you in the portal’s flat inks, a line
  // where two meet, pale rings rushing past, the far mouth’s light down the end
  const u = { t: { value: 0 }, fade: { value: 1 } };
  const tubeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    toneMapped: false,
    uniforms: u,
    vertexShader: `
      varying vec2 vUv;
      varying float vZ;
      void main() {
        vUv = uv;
        vZ = ${(LEN / 2).toFixed(1)} - position.z; // metres ahead of the tube’s near end
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float t, fade;
      varying vec2 vUv;
      varying float vZ;
      ${RICK_PORTAL_NOISE}
      void main() {
        float a = vUv.x * 6.2831853;
        vec2 ring = vec2(cos(a), sin(a));
        float flow = vZ + t * 42.0; // (flown through: the wall comes at you)
        float n = rf_fbm(ring * 1.4 + vec2(flow * 0.035, -t * 0.3));
        float arms = sin(a * 3.0 + flow * 0.11 - t * 2.2 + n * 5.0) * 0.5 + 0.5;
        float v = arms * 0.55 + n * 0.62;
        vec3 c = rf_paint(RF_PIT);
        c = mix(c, rf_paint(RF_ARM), step(0.36, v));
        c = mix(c, rf_paint(RF_BODY), step(0.54, v));
        c = mix(c, rf_paint(RF_LIME), step(0.7, v));
        c = mix(c, rf_paint(RF_PALE), step(0.84, v));
        // the show’s line where two inks meet (fainter far off, where it would crowd)
        float e = min(min(abs(v - 0.36), abs(v - 0.54)), min(abs(v - 0.7), abs(v - 0.84)));
        float w = fwidth(v) * 1.4 + 1e-4;
        float near = 1.0 - smoothstep(30.0, 90.0, vZ);
        c = mix(c, vec3(0.012, 0.03, 0.016), (1.0 - smoothstep(w * 0.5, w, e)) * 0.8 * near);
        // pale rings rushing past
        float rr = fract(flow / 16.0 + n * 0.08);
        c = mix(c, rf_paint(RF_CORE) * 1.25, step(0.93, rr) * 0.65 * near);
        // and the far mouth’s light, down the end
        c = mix(c, rf_paint(RF_CORE) * 1.6, smoothstep(${(LEN * 0.45).toFixed(1)}, ${(LEN * 0.95).toFixed(1)}, vZ));
        gl_FragColor = vec4(c * fade, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  return { tube: tubeMat, sparks: flumeSparks(), disc: portalDisc() };
}

function flumeSparks() {
  // the sparks it flings off, rushing past: points round the wall, each
  // coming at you from the far end and round again
  const su = { t: { value: 0 }, fade: { value: 1 }, px: { value: 1 } };
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    uniforms: su,
    vertexShader: `
      uniform float t, px;
      varying float vK;
      void main() {
        float d = mod(position.z * ${LEN.toFixed(1)} + t * 60.0, ${(LEN - 14).toFixed(1)}); // (metres come)
        float z = -${(LEN - 16).toFixed(1)} + d;
        float a = position.x + t * 0.8 * (position.y - 0.7);
        float rad = ${RAD.toFixed(2)} * position.y * mix(1.0, 0.28, clamp(-z / ${LEN.toFixed(1)}, 0.0, 1.0));
        vec4 mv = modelViewMatrix * vec4(cos(a) * rad, sin(a) * rad, z, 1.0);
        vK = smoothstep(0.0, 0.25, d / ${LEN.toFixed(1)});
        gl_PointSize = px * 90.0 / max(1.0, -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float fade;
      varying float vK;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r = dot(q, q);
        if (r > 1.0) discard;
        vec3 c = mix(vec3(0.62, 1.0, 0.3), vec3(1.0, 1.0, 0.75), step(r, 0.25));
        gl_FragColor = vec4(c * vK * fade, 1.0);
      }`,
  });
}

// cruiserFlume({ y, look }): the tube round you, the sparks, the far mouth
export function cruiserFlume({ y = 1.4, look = flumeLook() } = {}) {
  const group = new THREE.Group();
  group.position.y = y;
  group.visible = false;
  const tubeMat = look.tube;
  const sparkMat = look.sparks;
  const u = tubeMat.uniforms;
  const su = sparkMat.uniforms;
  const tubeGeo = new THREE.CylinderGeometry(RAD * 0.28, RAD, LEN, 48, 24, true);
  tubeGeo.rotateX(-Math.PI / 2); // (its +y to −z: the narrow end away)
  const tube = new THREE.Mesh(tubeGeo, tubeMat);
  tube.position.z = -LEN / 2 + 12;
  tube.frustumCulled = false;
  tube.renderOrder = -5;
  group.add(tube);

  // (each spark’s way round the wall, its height up it and where it starts along)
  const seeds = new Float32Array(SPARKS * 3);
  for (let i = 0; i < SPARKS; i++) {
    const h = (k) => {
      const x = Math.sin((i + 1) * (12.9898 + k * 78.233)) * 43758.5453;
      return x - Math.floor(x);
    };
    seeds.set([h(1) * Math.PI * 2, 0.55 + 0.4 * h(2), h(3)], i * 3);
  }
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
  const sparks = new THREE.Points(sparkGeo, sparkMat);
  sparks.frustumCulled = false;
  group.add(sparks);

  // the far mouth: a portal of its own down the end
  const mouth = look.disc;
  mouth.u.open.value = 1;
  mouth.u.seed.value = 9.1;
  mouth.mesh.position.z = FAR;
  group.add(mouth.mesh);

  return {
    group,
    // (the view’s height in pixels, for the sparks’ size)
    resize(h) {
      su.px.value = h / 720;
    },
    update(t, { through, exit }) {
      group.visible = through;
      if (!through) return;
      u.t.value = su.t.value = mouth.u.t.value = t;
      // the far mouth rushing in for the flash, harder as it comes
      const k = exit * exit * exit;
      mouth.mesh.position.z = FAR * (1 - k);
      const R = 5.6 * (1 + k * 0.6);
      mouth.mesh.scale.set(R, R * 1.18, 1);
    },
    dispose() {
      for (const d of [tubeMat, tubeGeo, sparkMat, sparkGeo, mouth.mesh.material, mouth.mesh.geometry]) d.dispose();
    },
  };
}
