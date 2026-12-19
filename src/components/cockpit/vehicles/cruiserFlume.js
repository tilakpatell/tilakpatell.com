// Through Rick’s portal: the portal opening in the air ahead and, past it,
// the flume you ride while the universe is made behind the cockpit
// (./timeline.js’s cruise). Both are the one portal fluid the whole site
// draws (lib/three/portal/): the portal Houdini’s goo on its funnel, its
// drops thrown off the rim (face.js); the flume the portal’s own tunnel, the
// same goo wrapped round a tapered tube and flown through (tunnel.js on
// geometry.js’s tube). The cruiser fires the portal and floors it at the face
// as ever; a launch that gets to its cruise with the universe still being
// made goes on through, into the tunnel alight round the glass, embers flung
// off it, with the far mouth a portal down the end. Once the universe is made
// the far mouth rushes in and fills the dome for the green flash. Three
// draws: the tube, the sparks, the far mouth.
//
//   portalDisc({ seed, droplets }) → the portal face (face.js’s createPortalFace:
//     { mesh, uniforms, update(t, open), dispose }), its lip where the old
//     disc’s was; `open` in update grows it from a point
//   flumeAt(s, { launching, lt, plan, cruise, cruised }) → { at, through, exit }:
//     where the dive is drawn: `at` the launch’s moment the street and the
//     portal stand at (the launch’s own, or run on by the cruise’s clock while
//     the launch’s time stands), `through` once the cruiser is in the flume,
//     `exit` how far the far mouth has come (0 … 1, at the flash). `s` keeps
//     how far in the cruise got ({ in: 0 }). Pure, for tests.
//   flumeLook() → { tube, sparks, disc }: the tunnel’s material (tunnel.js’s,
//     with its update), the sparks’ and the far mouth’s face (their twins on
//     the node renderer, ./cruiserNodesFlume.js); FLUME their sizes
//   GOO_LIGHT: the portal’s light in the cab, as colours
//   cruiserFlume({ y, look }) → { group, resize(h), update(t, { through, exit }), dispose }

import * as THREE from 'three';
import { createPortalFace } from '../../../lib/three/portal/face';
import { createPortalTunnelGeometry } from '../../../lib/three/portal/geometry';
import { createPortalTunnelMaterial } from '../../../lib/three/portal/tunnel';
import { clamp01 } from '../timeline';

// (the old disc drew the swirl 1.22 times its lip across: its lip, where the
// cruiser’s scale was set by, sat that far in from its edge)
const LIP = 1 / 1.22;

// the portal: Houdini’s goo on its funnel, `open` (update’s) growing it from a point
export function portalDisc({ seed = 3.7, droplets = 14 } = {}) {
  return createPortalFace({ lip: LIP, seed, droplets, light: false });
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

const LEN = 150; // the sparks’ run ahead, metres
const RAD = 6.5; // the tube’s radius at the cruiser, narrowing to the far mouth
const NEAR = 12; // the tube’s open end, just behind the cab
const FAR = -112; // where the far mouth hangs while you cruise
// The far mouth sits where the wall has risen to its light (the tunnel’s
// uMouth, metres from the open end), the tube’s cap a little behind it, room
// for the funnel’s throat; the mouth’s lip a touch wider than the bore there,
// so the goo meets the wall all round and the wall hides what is past it: no
// dark ring between the tube and the mouth.
const MOUTH = NEAR - FAR;
const CAP = 3;
const TUBE = MOUTH + CAP;
const TAPER = 0.38;
const FILL = 1.08;
const RINGS = 40;
const SEGS = 64;
const SPARKS = 180;

// the portal’s light in the cab (./cruiser.js and its twin): the show’s
// portal lime and the chartreuse of its heart; and the canopy’s glass, as
// the dusk has it and lit by the portal
export const GOO_LIGHT = Object.freeze({ lime: new THREE.Color(0x97ce4c), crest: new THREE.Color(0xccff00), glass: new THREE.Color(0xc8f4f4), lit: new THREE.Color(0xd4ff8a), white: new THREE.Color(0xffffff) });

// The flume’s numbers (./cruiserNodesFlume.js builds its twin on them): WALL
// the tunnel material’s, the rest the tube’s and the far mouth’s.
export const FLUME = Object.freeze({ LEN, RAD, SPARKS, NEAR, FAR, MOUTH, CAP, TUBE, TAPER, FILL, LIP, WALL: Object.freeze({ len: TUBE, rad: RAD, mouth: MOUTH }) });

// The flume’s three parts (./cruiserNodesFlume.js has their twins on the
// node renderer): the tunnel’s wall, the sparks and the far mouth’s portal.
// (The far mouth throws no drops: they’d fly past its lip, and the wall hides
// all of that.)
export function flumeLook() {
  return { tube: createPortalTunnelMaterial(FLUME.WALL), sparks: flumeSparks(), disc: portalDisc({ seed: 9.1, droplets: 0 }) };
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

// The bore: the tube’s widest at each of its rings (its wall is softly
// uneven), read off the tube itself, as a radius at `d` metres from its open end.
function boreOf(geo) {
  const pos = geo.attributes.position;
  const widest = Array.from({ length: RINGS + 1 }, (_, i) => {
    let r = 0;
    for (let j = 0; j <= SEGS; j++) r = Math.max(r, Math.hypot(pos.getX(i * (SEGS + 1) + j), pos.getY(i * (SEGS + 1) + j)));
    return r;
  });
  return (d) => {
    const f = clamp01(d / TUBE) * RINGS;
    const i = Math.min(RINGS - 1, Math.floor(f));
    return widest[i] + (widest[i + 1] - widest[i]) * (f - i);
  };
}

// cruiserFlume({ y, look }): the tube round you, the sparks, the far mouth
export function cruiserFlume({ y = 1.4, look = flumeLook() } = {}) {
  const group = new THREE.Group();
  group.position.y = y;
  group.visible = false;
  const { tube: wall, sparks: sparkMat, disc: mouth } = look;
  const su = sparkMat.uniforms;
  // (from its open end at NEAR down −z, narrowing, closed CAP behind the mouth)
  const tubeGeo = createPortalTunnelGeometry({ rad: RAD, len: TUBE, taper: TAPER, rings: RINGS, segs: SEGS });
  const tube = new THREE.Mesh(tubeGeo, wall.material);
  tube.position.z = NEAR;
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

  // the far mouth: a portal of its own down the end, filling the bore
  const bore = boreOf(tubeGeo);
  const place = (k) => {
    const z = FAR * (1 - k);
    mouth.mesh.position.z = z;
    mouth.mesh.scale.setScalar(((bore(NEAR - z) * FILL) / LIP) * (1 + k * 0.6));
  };
  place(0);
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
      su.t.value = t;
      wall.update(t, { exit });
      mouth.update(t, 1);
      // the far mouth rushing in for the flash, harder as it comes, the bore filled all the way
      place(exit * exit * exit);
    },
    dispose() {
      wall.dispose();
      mouth.dispose();
      for (const d of [tubeGeo, sparkMat, sparkGeo]) d.dispose();
    },
  };
}
