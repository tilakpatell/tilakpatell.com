// The way into a galaxy far, far away, on the universe map (planets.js
// builds it in the Star Wars planet's place): the galaxy itself, in
// miniature, hanging in space, and at its heart the gate.
//
// The galaxy is a barred spiral of thousands of stars over its own gas: two
// bright arms and two faint, dust lanes dark along them, pink where stars
// are being made, turning slowly, with the galaxy's own systems lit where
// they are on it (names.js SYSTEM_MARKS: Coruscant in the bright middle,
// Tatooine out on the rim, Sorgan far out west).
//
// The gate is a station (gatewayFrame.js), built the way that galaxy
// builds: one great ring of grey plate, deep as well as wide, a trench of
// lights round its outer wall, its front stepped down to a throat that
// slopes in to the mouth, hyperdrive nacelles slung outside it, a command
// tower on its upper arc and one stretch never finished, wider across than
// a fleet. What it holds open is the mouth: a sheet of hyperspace across its
// middle that you look down into, a tunnel really there behind it, cloud and
// starlight streaming away to a light at the far end that stands off to one
// side as you come at it off its line. Fly at it and
// you're hauled in and jump to lightspeed into the galaxy (the universe
// map's scene and page do that: the place is a `portal`, universes.js).
//
// buildGateway(r, { small, hull, face }) → { group, update(t, camera), dispose() }
// r: the gate's radius (the place's own size: the station is that big, its
// mouth gatewayPlan.js's MOUTH of it, and the ship is taken through a little
// outside the frame, at THROUGH); the galaxy round it is a few times wider. hull: the map's plated metal, for the frame. face: the
// way the station's front looks (toward home, where its visitors come from).

import * as THREE from 'three';
import { SYSTEM_MARKS } from './names';
import { buildFrame } from './gatewayFrame';
import { CORONA_FRAG, DISC_FRAG, MOUTH_EDGE, MOUTH_FRAG, MOUTH_VERT, PLAIN_VERT, STAR_FRAG, STAR_VERT } from './gatewayGlsl';
import { MOUTH } from './gatewayPlan';

const STARS = 16000;
const STARS_SMALL = 5200;
const DISC = 4.2; // the galaxy's radius, in gate radii
const TILT = [0.52, 0, 0.18]; // seen at a slant, not edge on, nor flat
const CANT = [0.16, -0.3]; // the station's front turned a little up and aside of `face`, so its ring is seen in the round
const TURN = 0.018; // radians a second: a galaxy turning, slowly
const FAR_END = 0.8; // how far off the mouth's middle its tunnel's far end stands when you come at it edge on, in its radii
const CORONA = 2.6; // how far the mouth's light reaches, in its radii
const LANE = 1.5; // how wide the lane out from its front is kept clear of stars, in gate radii
const CLEAR = 1.5; // and how far out the galaxy keeps clear of the gate, in gate radii (the frame reaches 1.42: gatewayPlan.js)
const WIND = 2.6; // an arm's angle is log(radius) × this, as the gas has it (gatewayGlsl.js)

// the same numbers every visit (and for every pilot)
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const gauss = (rand) => (rand() + rand() + rand() - 1.5) / 1.5;

// The galaxy's stars: a bulge drawn out into a bar, two bright arms and two
// faint between them, a thin scatter of disc, and a few far out above and
// below, the halo. Warm in the middle, blue out along the arms.
function starField(n, r, R) {
  const rand = seeded(1977);
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const size = new Float32Array(n);
  const warm = new THREE.Color(1.0, 0.8, 0.55);
  const cool = new THREE.Color(0.6, 0.76, 1.0);
  const pink = new THREE.Color(1.0, 0.42, 0.68);
  const white = new THREE.Color(1.0, 0.97, 0.92);
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    let x;
    let y;
    let z;
    let k; // how far out, 0 … 1
    const pick = rand();
    if (pick < 0.17) {
      // the bulge, drawn out along the bar (the gas's, 37° round)
      k = Math.abs(gauss(rand)) * 0.2;
      const a = rand() * Math.PI * 2;
      const [bx, bz] = [Math.cos(a) * k * 1.5, Math.sin(a) * k * 0.7];
      x = (bx * 0.8 - bz * 0.6) * R;
      z = -(bx * 0.6 + bz * 0.8) * R;
      y = gauss(rand) * R * 0.05 * (1 - k * 2);
    } else if (pick < 0.94) {
      // the arms: two bright, and two faint a quarter turn on; spread wider toward the middle
      k = 0.08 + 0.92 * rand() ** 0.72;
      const faint = pick > 0.74;
      const arm = (rand() < 0.5 ? 0 : Math.PI) + (faint ? Math.PI / 2 : 0);
      const a = arm + Math.log(k + 0.04) * WIND + gauss(rand) * (0.46 - k * 0.3) * (faint ? 0.7 : 1);
      x = Math.cos(a) * k * R;
      z = -Math.sin(a) * k * R;
      y = gauss(rand) * R * 0.02;
    } else if (pick < 0.985) {
      // the disc between the arms
      k = rand() ** 0.6;
      const a = rand() * Math.PI * 2;
      x = Math.cos(a) * k * R;
      z = -Math.sin(a) * k * R;
      y = gauss(rand) * R * 0.028;
    } else {
      // the halo: old stars, far above and below
      k = 0.15 + rand() * 0.8;
      const a = rand() * Math.PI * 2;
      x = Math.cos(a) * k * R;
      z = -Math.sin(a) * k * R;
      y = gauss(rand) * R * 0.3;
    }
    // (none inside the gate's frame: the mouth is the middle now, and stands clear)
    const d = Math.hypot(x, y, z);
    if (d < r * CLEAR) {
      const out = (r * (CLEAR + rand() * 0.6)) / (d || 1);
      x *= out;
      y *= out;
      z *= out;
    }
    pos.set([x, y, z], i * 3);
    c.copy(warm).lerp(cool, Math.min(1, k * 1.7));
    const kind = rand();
    if (k > 0.25 && kind < 0.045) c.copy(pink); // a nebula's glow, here and there along the arms
    else if (kind > 0.93) c.copy(white); // (a giant: brighter, whiter)
    const b = 0.3 + rand() ** 3 * 1.3 + (kind > 0.93 ? 0.7 : 0) + (k < 0.1 ? 0.4 : 0);
    col.set([c.r * b, c.g * b, c.b * b], i * 3);
    size[i] = r * (0.007 + rand() ** 5 * 0.026);
  }
  return { pos, col, size };
}

// The station stood in the map: its front (+y) along `face`, a little
// canted, and the top of its ring (+z, where the tower is) up.
function stand(frame, face) {
  const front = new THREE.Vector3(...face).normalize();
  const up = new THREE.Vector3(0, 1, 0);
  const side = new THREE.Vector3().crossVectors(up, front);
  if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
  side.normalize();
  front.applyAxisAngle(side, -CANT[0]).applyAxisAngle(up, CANT[1]).normalize();
  const top = up.clone().addScaledVector(front, -up.dot(front)).normalize();
  // (x, y and z of the frame: across, its front, its top)
  frame.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(front, top), front, top));
}

export function buildGateway(r, { small = false, hull = null, face = [0, 0, 1] } = {}) {
  const group = new THREE.Group();
  const made = [];
  const own = (x) => (made.push(x), x);
  const R = r * DISC;
  const uT = { value: 0 };
  const uPulse = { value: 0 };
  const OCTAVES = small ? 3 : 5;
  // (every one of this file's shaders: added light, or the solid mouth)
  const shader = (o) => own(new THREE.ShaderMaterial({ vertexShader: PLAIN_VERT, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending, ...o }));
  const points = ({ pos, col, size }, material) => {
    const geo = own(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    return new THREE.Points(geo, material);
  };

  // the galaxy: its disc of stars, tilted, turning
  const disc = new THREE.Group();
  disc.rotation.set(...TILT);
  group.add(disc);
  const spin = new THREE.Group();
  disc.add(spin);
  // (the lane out from the gate's front, kept clear of stars and gas: set each frame, below; till then nowhere)
  const uGate = { value: new THREE.Vector3(0, 0, 1e9) };
  const uLane = { value: new THREE.Vector3(0, 0, 1) };
  const starry = (most) => shader({ vertexShader: STAR_VERT, fragmentShader: STAR_FRAG, uniforms: { uScale: { value: 900 }, uMost: { value: most }, uGate, uLane, uClear: { value: r * LANE } } });
  spin.add(points(starField(small ? STARS_SMALL : STARS, r, R), starry(small ? 5 : 6.5)));

  // its gas, under the stars
  const gasGeo = own(new THREE.PlaneGeometry(R * 2, R * 2).rotateX(-Math.PI / 2));
  spin.add(new THREE.Mesh(gasGeo, shader({ fragmentShader: DISC_FRAG, uniforms: { uGain: { value: 1 }, uHole: { value: CLEAR / DISC }, uGate, uLane, uClear: { value: r * LANE } }, defines: { OCTAVES }, side: THREE.DoubleSide })));

  // the galaxy's own systems, each a bright point in its own colour, where
  // the galaxy map has it (a little bigger than a star, so it's found)
  const marks = Object.values(SYSTEM_MARKS);
  const mark = { pos: new Float32Array(marks.length * 3), col: new Float32Array(marks.length * 3), size: new Float32Array(marks.length) };
  const c = new THREE.Color();
  marks.forEach(([mx, mz, hex], i) => {
    mark.pos.set([mx * R * 0.92, R * 0.012, mz * R * 0.92], i * 3);
    c.set(hex).multiplyScalar(2.4);
    mark.col.set([c.r, c.g, c.b], i * 3);
    mark.size[i] = r * 0.05;
  });
  spin.add(points(mark, starry(small ? 7 : 9)));

  // the gate's frame: the ring station round the mouth, its front to whoever arrives
  const frame = buildFrame(r, { small, hull });
  stand(frame.group, face);
  group.add(frame.group);

  // the mouth: a sheet across the ring, in its plane, solid (it hides what's
  // behind it, and an arm of stars crossing in front of it crosses in
  // front), drawn in its own radii; and the light it throws, added, on a
  // sheet that faces whoever's looking
  const sheet = new THREE.Group();
  sheet.quaternion.copy(frame.group.quaternion);
  sheet.scale.setScalar(r * MOUTH);
  group.add(sheet);
  const uEye = { value: new THREE.Vector3(0, 4, 0) };
  const mouth = new THREE.Mesh(
    own(new THREE.CircleGeometry(MOUTH_EDGE, small ? 48 : 96).rotateX(-Math.PI / 2)),
    shader({ vertexShader: MOUTH_VERT, fragmentShader: MOUTH_FRAG, uniforms: { uT, uPulse, uEye }, defines: { OCTAVES: small ? 3 : 4, EDGE: MOUTH_EDGE.toFixed(3) }, transparent: false, blending: THREE.NormalBlending, depthWrite: true }),
  );
  mouth.name = 'gate-mouth';
  sheet.add(mouth);
  const gate = new THREE.Group();
  group.add(gate);
  const uFace = { value: 1 };
  const coronaGeo = own(new THREE.PlaneGeometry(r * MOUTH * CORONA * 2, r * MOUTH * CORONA * 2));
  // (glare, not a thing in the scene: it lies over whatever is there, so the mouth's own sheet doesn't cut it in two)
  const corona = new THREE.Mesh(coronaGeo, shader({ fragmentShader: CORONA_FRAG, uniforms: { uPulse, uReach: { value: CORONA }, uFace }, depthTest: false }));
  corona.renderOrder = 2; // (over the galaxy's stars and gas: it is light in front of them)
  gate.add(corona);

  const toCamera = new THREE.Vector3();
  const here = new THREE.Vector3();
  const parentQ = new THREE.Quaternion();
  return {
    group,
    update(t, camera) {
      spin.rotation.y = t * TURN;
      uT.value = t;
      // a slow breath, with a quicker flutter on it
      uPulse.value = 0.5 + 0.35 * Math.sin(t * 1.6) + 0.15 * Math.sin(t * 5.3);
      frame.update(t);
      // the mouth is drawn from where the camera stands, and its light faces it
      if (camera) {
        group.getWorldPosition(here);
        toCamera.copy(camera.position).sub(here);
        const d = toCamera.length();
        // the lane out from the station's front, as the camera sees it
        frame.group.updateWorldMatrix(true, false);
        uLane.value.set(0, 1, 0).transformDirection(frame.group.matrixWorld).transformDirection(camera.matrixWorldInverse);
        uGate.value.copy(here).applyMatrix4(camera.matrixWorldInverse);
        if (d > 1e-3) {
          gate.parent.getWorldQuaternion(parentQ);
          gate.quaternion.copy(parentQ.invert()).multiply(camera.quaternion);
          sheet.updateWorldMatrix(true, false);
          const eye = sheet.worldToLocal(uEye.value.copy(camera.position));
          const off = eye.length();
          const side = Math.hypot(eye.x, eye.z);
          // (edge on, the sheet throws next to nothing your way)
          uFace.value = 0.2 + 0.8 * Math.min(1, (Math.abs(eye.y) / off) * 1.4);
          // the tunnel's far end stands off to the side you come from, and stays in the window
          const k = side > 1e-6 ? (FAR_END * (side / off)) / side : 0;
          eye.set(eye.x * k, eye.y < 0 ? -off : off, eye.z * k);
        }
      }
    },
    dispose() {
      frame.dispose();
      for (const x of made) x.dispose();
    },
  };
}
