// The way into a galaxy far, far away, on the universe map (planets.js
// builds it in the Star Wars planet's place): the galaxy itself, in
// miniature, hanging in space, and at its heart the gate.
//
// The galaxy is a barred spiral of thousands of stars over its own gas: two
// bright arms and two faint, dust lanes dark along them, pink where stars
// are being made, turning slowly; its own systems are among its stars, none
// lit apart to be found.
//
// The gate is an Imperial hyperspace gate (gateRing.js): a massive ring of
// grey hull in armoured sections, a trench round its face, four emitter
// pylons on the diagonals reaching forward over the mouth, emitter nodes
// round its inner rim burning blue-white and red and white running lights
// blinking round its outer rim in sequence; and in it the field, the films'
// hyperspace, a window on a tunnel of blue cloud and starlight drawn out
// into streaks, running away to a bright light at the far end that stands
// off to one side as you come at it off its line, and blue-white energy
// crackling between the emitters round its edge. A fleet keeps it (the
// map's gateFleet.js, hung beside it by planets.js): Star Destroyers on
// station, and ships dropping out of it, the field flashing white for each.
// Fly at it and you're hauled in and jump to lightspeed into the galaxy (the
// universe map's scene and page do that: the place is a `portal`,
// universes.js). It plays the map's show for it (universe/portalShow.js):
// its tunnel spins all the time, and every so often the gate surges, the
// tunnel spinning up, the emitters and pylons charged bright, the crackle
// thick and the field flashing, and flashes again as the surge ends.
//
// buildGateway(r, { small, level, face }) → { group, crossing(camera), update(t, camera, flash), dispose() }
// r: the gate's radius (the place's own size: its mouth is MOUTH of it, its
// ring out to gateRing.js's reachOf of the mouth, 1.38 of it, and the ship
// is taken through at the place's reach, 1.45 of it); the galaxy
// round it is a few times wider. face: the way the gate's front looks
// (toward home, where its visitors come from): the tunnel runs away from
// there, and the lane out that way is kept clear of stars. flash: 0 … 1, a
// ship coming out of it this moment (the field flashes). t: the portals'
// clock (the map's scene.js: the quality floor never parks it).
//
// stand(group, face): turn a group so its +y is that front and its +z is up
// (the fleet stands in the same frame).
//
// buildMouth(m, { small, level, colours, nearer }) → { face, uniforms: { uT, uPulse, uEye, uSpin, uSurge }, aim(camera, here, front), dispose() }:
// the gate alone, its ring, the field in it and the crackle, m the field's
// radius (the ring's inner rim), the field in hyperspace's colours or others
// (gatewayGlsl.js's HYPERSPACE: the gate home is this gate with its field in
// Home's gold, homeGateDraw.js). face: the group to stand where it is,
// turned to the camera by aim, which draws the tunnel from where the camera
// stands (here: where the mouth is in the world; front: the way its tunnel
// opens) and sets the ring's lights by the uniforms' clock and show.

import * as THREE from 'three';
import { device } from '../../lib/device';
import { SHOWS, spatAt, spinAt, surgeAt } from '../universe/portalShow';
import { CRACKLE_FRAG, DISC_FRAG, HYPERSPACE, MOUTH_EDGE, MOUTH_FRAG, MOUTH_VERT, PLAIN_VERT, STAR_FRAG, STAR_VERT, hues } from './gatewayGlsl';
import { NODE_AT, buildRing, sectionsOf } from './gateRing';

export const MOUTH = 0.74; // the mouth's radius, in gate radii

const STARS = 16000;
const STARS_SMALL = 5200;
const DISC = 4.2; // the galaxy's radius, in gate radii
const TILT = [0.52, 0, 0.18]; // seen at a slant, not edge on, nor flat
const TURN = 0.04; // radians a second: a galaxy turning, slowly, but seen to (the owner: “make it so it spins”; a turn in two and a half minutes)
const FAR_END = 0.8; // how far off the mouth's middle its tunnel's far end stands when you come at it side on, in its radii
const CRACKLE = 1.1; // the crackle's sheet's half-width, in the mouth's radii (its arcs run inside the ring's inner rim, at 1)
const LANE = 1.5; // how wide the lane out from its front is kept clear of stars, in gate radii
const CLEAR = 1.5; // and how far out the galaxy keeps clear of the gate, in gate radii (where the ship is taken through, and a little)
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
    // (none near the gate: the mouth is the middle now, and stands clear)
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

// A group stood in the map as the gate stands: its +y the gate's front
// (along `face`, level), its +z up, its +x across.
export function stand(group, face) {
  const front = new THREE.Vector3(face[0], 0, face[2]);
  if (front.lengthSq() < 1e-9) front.set(0, 0, 1);
  front.normalize();
  const top = new THREE.Vector3(0, 1, 0);
  group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(front, top), front, top));
  return group;
}

// (every one of this file's shaders: added light, or the solid mouth)
const shaderOf = (own, o) => own(new THREE.ShaderMaterial({ vertexShader: PLAIN_VERT, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending, ...o }));

// The gate: its ring (gateRing.js), and the field it holds, a round sheet in
// it, solid (it hides what's behind it, and a ship crossing in front of it
// crosses in front), drawn in its own radii; and the crackle between the
// ring's emitters, added, a hair nearer (`nearer`) so the two never fight
// for the same depth. The whole of it turns to whoever's looking: the rules
// take a ship through a ball round its middle (homeGate.js's throughGate, the
// map's reach) and the crossing's pull swells a round mouth on from where
// the map's shot had it, so it is round from anywhere.
export function buildMouth(m, { small = false, level, colours = HYPERSPACE, nearer = m * 0.016 } = {}) {
  const made = [];
  const own = (x) => (made.push(x), x);
  const shader = (o) => shaderOf(own, o);
  const uT = { value: 0 };
  const uPulse = { value: 0 };
  const uEye = { value: new THREE.Vector3(0, 4, 0) };
  const uSpin = { value: 0 }; // (the tunnel's own turn, and how hard the gate surges: left at 0, as the gate home leaves them)
  const uSurge = { value: 0 };
  const defines = { EDGE: MOUTH_EDGE.toFixed(3), ...hues(colours) };
  const face = new THREE.Group();
  face.name = 'gate-face';
  const sheet = new THREE.Group();
  sheet.rotation.x = Math.PI / 2; // (the sheet's own +y is the way it looks: the camera's way)
  sheet.scale.setScalar(m);
  face.add(sheet);
  const mouth = new THREE.Mesh(
    own(new THREE.CircleGeometry(MOUTH_EDGE, small ? 48 : 96).rotateX(-Math.PI / 2)),
    shader({ vertexShader: MOUTH_VERT, fragmentShader: MOUTH_FRAG, uniforms: { uT, uPulse, uEye, uSpin, uSurge }, defines: { OCTAVES: small ? 3 : 4, ...defines }, transparent: false, blending: THREE.NormalBlending, depthWrite: true }),
  );
  mouth.name = 'gate-mouth';
  sheet.add(mouth);
  // the ring round it, in the face's own frame (+z the way it looks), the field's edge behind its inner rim
  const ring = buildRing({ small, level, node: colours.NODE ?? HYPERSPACE.NODE, glow: (colours.EDGE_GLOW ?? HYPERSPACE.EDGE_GLOW).map((v) => v * 0.05) });
  ring.group.scale.setScalar(m);
  face.add(ring.group);
  const crackle = new THREE.Mesh(
    own(new THREE.PlaneGeometry(m * CRACKLE * 2, m * CRACKLE * 2)),
    shader({ fragmentShader: CRACKLE_FRAG, uniforms: { uT, uPulse, uSurge, uReach: { value: CRACKLE } }, defines: { OCTAVES: 2, ...defines, NODES: sectionsOf(small).toFixed(1), NODE_AT: NODE_AT.toFixed(3) } }),
  );
  crackle.name = 'gate-crackle';
  crackle.position.z = nearer;
  crackle.renderOrder = 2; // (over the galaxy's stars and gas round it on the map: it is light in front of them)
  face.add(crackle);

  const eye = new THREE.Vector3();
  const aside = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const poleUp = new THREE.Vector3();
  return {
    face,
    uniforms: { uT, uPulse, uEye, uSpin, uSurge },
    aim(camera, here, front) {
      camera.getWorldPosition(eye);
      const d = eye.distanceTo(here);
      if (d < 1e-3) return d;
      // the gate faces the camera, and its lights go by the clock and the show (aim is called every frame it is seen)
      // avoid pole-flip snapping when the camera flies directly above or below the gate
      aside.copy(eye).sub(here).divideScalar(d);
      if (Math.abs(aside.y) > 0.98) {
        poleUp.set(0, 1, 0).applyQuaternion(face.quaternion);
        poleUp.addScaledVector(aside, -poleUp.dot(aside));
        if (poleUp.lengthSq() > 1e-6) face.up.copy(poleUp.normalize());
      } else {
        face.up.set(0, 1, 0);
      }
      face.lookAt(eye);
      ring.light(uT.value, uPulse.value, uSurge.value);
      // the tunnel runs away behind the gate's front, so its far end stands
      // off the mouth's middle the way that looks from here: nowhere seen
      // square on, FAR_END of the way to the edge from the side
      eye.copy(aside);
      aside.copy(eye).multiplyScalar(front.dot(eye)).sub(front);
      sheet.updateWorldMatrix(true, false);
      aside.applyQuaternion(sheet.getWorldQuaternion(q).invert());
      uEye.value.set(aside.x * FAR_END, d / m, aside.z * FAR_END);
      return d;
    },
    dispose() {
      for (const x of made) x.dispose();
      ring.dispose();
    },
  };
}

export function buildGateway(r, { small = false, level = device().detail, face = [0, 0, 1] } = {}) {
  const group = new THREE.Group();
  const made = [];
  const own = (x) => (made.push(x), x);
  const R = r * DISC;
  const OCTAVES = small ? 3 : 5;
  const shader = (o) => shaderOf(own, o);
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

  // (the galaxy's own systems are among its stars, none drawn brighter or bigger to be found: the owner,
  // 2026-12-15, "If we want to go there we will see the name or open the map")

  // the way the gate faces: the tunnel runs away from it, and the lane out along it is kept clear
  const lane = stand(new THREE.Group(), face);
  lane.name = 'gate-lane';
  group.add(lane);

  // the gate: its ring, the field in it and the crackle (buildMouth)
  // A compact tablet can still draw at High. Share the stations’ plating
  // there too, instead of fetching another three maps at half the size.
  const m = r * MOUTH;
  const gate = buildMouth(m, { small, level, nearer: r * 0.012 });
  group.add(gate.face);
  const { uT, uPulse, uSpin, uSurge } = gate.uniforms;

  const here = new THREE.Vector3();
  const front = new THREE.Vector3();
  const seenAt = new THREE.Vector3();
  const onScreen = (camera) => {
    if (!camera) return null;
    gate.face.updateMatrixWorld(true);
    camera.updateMatrixWorld();
    const seen = (x, y) => {
      seenAt.set(x, y, 0).applyMatrix4(gate.face.matrixWorld).project(camera);
      return Math.abs(seenAt.z) <= 1 ? [seenAt.x * camera.aspect, seenAt.y] : null;
    };
    const at = seen(0, 0);
    const x = seen(m, 0);
    const y = seen(0, m);
    if (!at || !x || !y) return null;
    return { at, x: [x[0] - at[0], x[1] - at[1]], y: [y[0] - at[0], y[1] - at[1]] };
  };
  return {
    group,
    crossing(camera) {
      return { frame: onScreen(camera), t: uT.value, spin: uSpin.value, surge: uSurge.value };
    },
    update(t, camera, flash = 0) {
      spin.rotation.y = t * TURN;
      uT.value = t;
      uSpin.value = spinAt(SHOWS.gate, t);
      uSurge.value = surgeAt(SHOWS.gate, t);
      // a slow breath, with a quicker flutter on it, a flash as a ship comes out or a surge ends, and a surge's swell
      uPulse.value = 0.5 + 0.35 * Math.sin(t * 1.6) + 0.15 * Math.sin(t * 5.3) + Math.max(flash, spatAt(SHOWS.gate, t)) * 1.6 + uSurge.value * 1.1;
      if (!camera) return;
      group.getWorldPosition(here);
      // the lane out from the gate's front, as the camera sees it
      lane.updateWorldMatrix(true, false);
      front.set(0, 1, 0).transformDirection(lane.matrixWorld);
      uLane.value.copy(front).transformDirection(camera.matrixWorldInverse);
      uGate.value.copy(here).applyMatrix4(camera.matrixWorldInverse);
      gate.aim(camera, here, front);
    },
    dispose() {
      for (const x of made) x.dispose();
      gate.dispose();
    },
  };
}
