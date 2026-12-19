// Through Rick’s portal: the show’s green swirl on a disc in the air ahead,
// and, past it, the flume you ride while the universe is made behind the
// cockpit (./timeline.js’s cruise). The cruiser fires the portal and floors
// it at the disc as ever; a launch that gets to its cruise with the universe
// still being made goes on through, into a tube of the same goo alight and
// swirling round the glass (a vortex of its currents in the portal’s own
// greens, dark emerald where it is thin, chartreuse filaments on its crests,
// soft rings of light rushing past, embers flung off it), with the far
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
//     node renderer, ./cruiserNodesFlume.js), FLUME their sizes and the goo’s colours
//   GOO_LIGHT: the portal’s light in the cab, as colours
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

// the goo’s colours as the show paints them (sRGB): the dark emerald of its
// pockets, its emerald shade, the portal’s lime, the electric chartreuse of
// its crests and the pale heat of the far mouth
const GOO = Object.freeze({
  pocket: [0.031, 0.141, 0.047],
  emerald: [0.333, 0.502, 0.133],
  lime: [0.592, 0.808, 0.298],
  crest: [0.8, 1.0, 0.0],
  core: [0.97, 1.0, 0.72],
});
// the portal’s light in the cab (./cruiser.js and its twin): the show’s
// portal lime and the chartreuse of its heart; and the canopy’s glass, as
// the dusk has it and lit by the portal
export const GOO_LIGHT = Object.freeze({ lime: new THREE.Color(0x97ce4c), crest: new THREE.Color(0xccff00), glass: new THREE.Color(0xc8f4f4), lit: new THREE.Color(0xd4ff8a), white: new THREE.Color(0xffffff) });
const paint = (c) => `rf_paint(vec3(${c.map((v) => v.toFixed(3)).join(', ')}))`;

// The flume’s three materials (./cruiserNodesFlume.js has their twins on
// the node renderer): the tube’s, the sparks’ and the far mouth’s portal,
// each with its `uniforms` (t, fade; and px, the sparks’ size).
export const FLUME = { LEN, RAD, SPARKS, GOO };
export function flumeLook() {
  // the tube: a vortex of the goo alight round you. Its currents wind down
  // the wall in three arms, their grain folded by their own turning; where
  // it is thin a deeper layer shows, going by slower, in pockets of dark
  // emerald; the arms’ crests carry bright filaments; soft rings of its
  // light rush past; and the far mouth’s light fills the end. Nothing is a
  // flat tone and nothing is lined: every edge is the gas thinning out.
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
        float flow = vZ + t * 42.0; // (flown through: the wall comes at you)
        // the wall wound round as it goes down: the vortex
        float wound = a + flow * 0.045 - t * 0.6;
        vec2 ring = vec2(cos(wound), sin(wound));
        vec2 q = ring * 1.4 + vec2(flow * 0.035, -t * 0.3);
        float n = rf_fbm(q);
        float n2 = rf_fbm(q * 3.0 + vec2(n * 1.7, t * 0.25));
        float fine = rf_fbm(q * 6.5 - vec2(n2 * 1.3, t * 0.4));
        float arms = sin(a * 3.0 + flow * 0.11 - t * 2.2 + n * 5.0) * 0.5 + 0.5;
        float gas = arms * 0.46 + n * 0.26 + n2 * 0.18 + fine * 0.1;
        float dens = smoothstep(0.26, 0.82, gas);
        // the deeper layer, seen where the goo is thin
        float deep = smoothstep(0.34, 0.86, rf_fbm(vec2(-ring.y, ring.x) * 2.2 + vec2(t * 0.35, flow * 0.014)));
        vec3 c = mix(${paint(GOO.pocket)}, ${paint(GOO.emerald)}, smoothstep(0.0, 0.42, dens) * 0.85 + 0.6 * deep * deep * (1.0 - dens));
        c = mix(c, ${paint(GOO.lime)}, smoothstep(0.34, 0.8, dens));
        c *= 0.55 + 0.75 * dens;
        // bright filaments on the arms’ crests, a finer thread of them in the grain, and a slow ripple through it all
        float crest = (gas - 0.7) / 0.035;
        float thread = pow(1.0 - abs(2.0 * n2 - 1.0), 7.0);
        float ripple = 0.86 + 0.14 * sin(flow * 0.9 + n * 9.0);
        c += ${paint(GOO.crest)} * (exp(-crest * crest) * 0.45 + thread * dens * 0.4) * ripple;
        // (further off the wall is seen through more of the goo: its light gathers to one green)
        float near = 1.0 - smoothstep(30.0, 90.0, vZ);
        c = mix(mix(${paint(GOO.pocket)}, ${paint(GOO.emerald)}, 0.55) * 0.68, c, 0.35 + 0.65 * near);
        // rings of its light rushing past: a bright band in a soft fall of its own glow
        float rr = (fract(flow / 16.0 + n * 0.08) - 0.5) / 0.05;
        c += mix(${paint(GOO.lime)}, ${paint(GOO.crest)}, 0.6) * (exp(-rr * rr) * 0.74 + exp(-abs(rr) * 0.45) * 0.16) * (0.3 + 0.7 * near);
        // and the far mouth’s light, down the end
        c = mix(c, mix(${paint(GOO.crest)}, ${paint(GOO.core)}, 0.7) * 1.28, smoothstep(${(LEN * 0.45).toFixed(1)}, ${(LEN * 0.95).toFixed(1)}, vZ));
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
        // (an ember: a hot middle in a fall of its own light)
        vec3 c = mix(vec3(0.6, 1.0, 0.1), vec3(1.0, 1.0, 0.75), exp(-r * 7.0)) * (exp(-r * 3.2) * 1.5 - 0.06);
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
