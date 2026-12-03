// The match’s crowd, and the stands and hoops it needs until the pitch’s own
// are built (the grounds’ lane draws the pitch: world/grounds/pitch.js).
// The crowd is people: one instanced figure a person (a robe, shoulders, a
// scarf, a head, a hat on some), in a house’s colours, every one bobbing on
// its own phase and an arm up and waving on half of them; `cheer(k)` lifts the
// whole stand (a goal), and it settles again on its own. The commentator’s
// box is on the first long stand, where his bubble goes.
//
// Everything here is in the pitch’s frame (rules/quidditch.js: x along the
// long axis, the hoops at ±PITCH.hoopX, z across, y up), under `group`,
// which the match puts where the pitch is.
//
//   createStands({ house, tier, pitch, standIn }) → { group, box (the
//     commentator’s box, a Vector3 in the pitch’s frame), cheer(k),
//     shade(k), update(dt), dispose() }
//   `standIn`: draw the stands and the hoops too (no pitch of the
//   grounds’ to stand in); else the crowd alone, on the seats `pitch.seats`
//   gives ([{ from, to, house }] rows in the pitch’s frame) or, failing
//   that, where the stand-ins’ would be.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { attribute, float, instancedBufferAttribute, mix, normalLocal, positionLocal, sin, step, time, uniform, varying, vec3 } from 'three/tsl';
import { PITCH } from '../rules/quidditch';
import { release } from '../world/arrival/build';

// the houses’ colours, robe and trim (the crowd’s scarves and the drapes)
export const COLOURS = {
  gryffindor: ['#7f0909', '#d3a625'],
  slytherin: ['#1a472a', '#aaaaaa'],
  ravenclaw: ['#0e1a40', '#946b2d'],
  hufflepuff: ['#ecb939', '#372e29'],
  staff: ['#3a2f48', '#c8b88a'],
};
// the six stands round the oval: where (an angle round it), whose
const STANDS = [
  { a: Math.PI * 0.5 - 0.42, house: 'gryffindor', box: true },
  { a: Math.PI * 0.5 + 0.42, house: 'staff' },
  { a: -Math.PI * 0.5 - 0.42, house: 'slytherin' },
  { a: -Math.PI * 0.5 + 0.42, house: 'ravenclaw' },
  { a: 0.05, house: 'hufflepuff' },
  { a: Math.PI + 0.05, house: 'gryffindor' },
];
const RX = PITCH.length / 2 + 16; // the oval the stands stand on
const RZ = PITCH.width / 2 + 13;
const WIDE = 22; // a stand’s width
const TIERS = 4;
const TALL = 13; // its top tier, over the grass

// a stand at angle a: its middle on the oval, facing the pitch’s middle
function standAt(a) {
  const x = Math.cos(a) * RX;
  const z = Math.sin(a) * RZ;
  const yaw = Math.atan2(-x, -z); // (+z of the stand faces the middle)
  return { x, z, yaw };
}

function paint(g, colour) {
  const p = g.index ? g.toNonIndexed() : g;
  for (const name of Object.keys(p.attributes)) if (name !== 'position' && name !== 'normal') p.deleteAttribute(name);
  const c = new THREE.Color().setStyle(colour, THREE.SRGBColorSpace);
  const a = new Float32Array(p.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) a.set([c.r, c.g, c.b], i);
  p.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return p;
}

// the stand-ins: a timber tower on braced legs, its tiers railed, the front
// hung with the house’s colours in stripes cut to points, a pitched roof of
// the same stripes between two turrets with pennants, a banner down the back
function standGeometry(colours) {
  const parts = [];
  const [robe, trim] = colours;
  const OAK = '#5a4330';
  const DARK = '#3e2e22';
  const box = (w, h, d, x, y, z, colour, rz = 0, rx = 0) => {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rz) g.rotateZ(rz);
    if (rx) g.rotateX(rx);
    parts.push(paint(g.translate(x, y, z), colour));
  };
  const back = -TIERS * 2.2;
  // the legs, and the braces crossed between them (front, back and down each side)
  const legs = [-WIDE / 2, -WIDE / 4, 0, WIDE / 4, WIDE / 2];
  for (const x of legs) {
    box(0.4, 4.2, 0.4, x, 2.1, 0.9, DARK);
    box(0.45, TALL + 2, 0.45, x, (TALL + 2) / 2, back, DARK);
  }
  for (let k = 0; k + 1 < legs.length; k++) {
    const mx = (legs[k] + legs[k + 1]) / 2;
    const span = legs[k + 1] - legs[k];
    const a = Math.atan2(3.6, span);
    for (const s of [-1, 1]) box(Math.hypot(span, 3.6), 0.18, 0.14, mx, 2.0, 0.8, OAK, s * a);
  }
  for (const x of [-WIDE / 2, WIDE / 2]) {
    const a = Math.atan2(3.6, -back + 0.9);
    for (const s of [-1, 1]) box(0.14, 0.18, Math.hypot(-back + 0.9, 3.6), x, 2.0, (back + 0.9) / 2, OAK, 0, s * a);
    // the stair up the side, and the boarded side stepping back with the tiers
    for (let i = 0; i < TIERS; i++) box(0.16, 2.6 * (TIERS - i) + 0.6, 2.2, x, 4 + i * 2.6 + (2.6 * (TIERS - i) + 0.6) / 2 - 0.3, -i * 2.2 - 1.1 + 0.0, OAK);
  }
  for (let i = 0; i < TIERS; i++) {
    const y = 4 + i * 2.6;
    const z = -i * 2.2;
    // each tier a step back and up: its boards, the bench, the riser behind, a rail on posts before it
    box(WIDE, 0.3, 2.4, 0, y, z, OAK);
    box(WIDE - 0.6, 0.12, 0.5, 0, y + 0.55, z - 0.7, '#6a5038');
    box(WIDE, 2.6, 0.2, 0, y + 1.3, z - 1.2, '#4a3626');
    box(WIDE, 0.1, 0.1, 0, y + 1.05, z + 1.1, DARK);
    for (let x = -WIDE / 2; x <= WIDE / 2 + 0.01; x += WIDE / 10) box(0.1, 1.0, 0.1, x, y + 0.6, z + 1.1, DARK);
    // (a strip of the house’s cloth along each rail)
    box(WIDE, 0.5, 0.05, 0, y + 0.55, z + 1.17, i % 2 ? trim : robe);
  }
  // the drape down the front: stripes of the two colours, each a little proud of the next, cut to points at the foot
  const stripes = 11;
  const sw = WIDE / stripes;
  for (let k = 0; k < stripes; k++) {
    const x = -WIDE / 2 + sw * (k + 0.5);
    const c = k % 2 ? trim : robe;
    box(sw, 3.4, 0.08, x, 2.3, 1.14 + (k % 2) * 0.05, c);
    box(sw * 0.707, sw * 0.707, 0.08, x, 0.6, 1.14 + (k % 2) * 0.05, c, Math.PI / 4);
  }
  box(WIDE + 0.2, 0.3, 0.2, 0, 4.05, 1.16, trim);
  // the back wall and the banner down it
  box(WIDE, TALL + 2, 0.3, 0, (TALL + 2) / 2, back - 0.3, '#4a3626');
  box(WIDE * 0.3, TALL * 0.8, 0.1, 0, TALL * 0.55, back - 0.5, robe);
  box(WIDE * 0.3, 0.5, 0.12, 0, TALL * 0.95, back - 0.5, trim);
  box(WIDE * 0.14, TALL * 0.5, 0.12, 0, TALL * 0.55, back - 0.56, trim);
  // the roof: a pitched tent in stripes, its ridge along the stand, on posts over the top tier
  const eave = TALL + 2.2;
  const ridge = eave + 3.4;
  const half = (-back + 2.4) / 2;
  const zc = back / 2 + 0.6;
  const pitch = Math.atan2(ridge - eave, half);
  const run = Math.hypot(ridge - eave, half) + 0.3;
  for (let k = 0; k < stripes; k++) {
    const x = -WIDE / 2 + sw * (k + 0.5);
    const c = k % 2 ? robe : trim;
    for (const s of [-1, 1]) box(sw + 0.02, 0.1, run, x, (eave + ridge) / 2, zc + s * (half / 2), c, 0, s * pitch);
  }
  box(WIDE + 0.6, 0.2, 0.2, 0, ridge + 0.05, zc, trim);
  for (const x of legs) box(0.3, eave - (4 + (TIERS - 1) * 2.6), 0.3, x, (eave + 4 + (TIERS - 1) * 2.6) / 2, 1.0 - (TIERS - 1) * 2.2, DARK);
  // the turrets at its ends: a drum, a pointed cap, a pole and a pennant flying
  for (const s of [-1, 1]) {
    const x = s * (WIDE / 2 + 0.2);
    parts.push(paint(new THREE.CylinderGeometry(1.5, 1.7, 3.2, 8).translate(x, eave + 0.4, back + 0.6), s > 0 ? robe : trim));
    parts.push(paint(new THREE.CylinderGeometry(1.75, 1.75, 0.3, 8).translate(x, eave + 2.1, back + 0.6), s > 0 ? trim : robe));
    parts.push(paint(new THREE.ConeGeometry(1.9, 4.6, 8).translate(x, eave + 4.5, back + 0.6), s > 0 ? robe : trim));
    parts.push(paint(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 5).translate(x, eave + 8.0, back + 0.6), DARK));
    const flag = new THREE.BufferGeometry();
    flag.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.5, 0, 0, -0.5, 0, 2.4, 0, 0.3, 0, -0.5, 0, 0, 0.5, 0, 2.4, 0, 0.3], 3));
    flag.computeVertexNormals();
    parts.push(paint(flag.translate(x, eave + 8.7, back + 0.6), s > 0 ? trim : robe));
  }
  return mergeGeometries(parts);
}
// the grass: an oval a little past the stands, the line round the pitch and
// the circle in its middle a paler green
function turfGeometry() {
  const oval = (rx, rz, y, colour) =>
    paint(
      new THREE.CircleGeometry(1, 64)
        .rotateX(-Math.PI / 2)
        .scale(rx, 1, rz)
        .translate(0, y, 0),
      colour,
    );
  const ring = (rx, rz, w, y, colour) =>
    paint(
      new THREE.RingGeometry(1 - w / rx, 1, 64)
        .rotateX(-Math.PI / 2)
        .scale(rx, 1, rz)
        .translate(0, y, 0),
      colour,
    );
  return mergeGeometries([oval(RX + 14, RZ + 12, 0, '#3f5f2c'), ring(PITCH.length / 2, PITCH.width / 2, 0.5, 0.02, '#8fae6a'), ring(9, 9, 0.4, 0.02, '#8fae6a')]);
}
function hoopsGeometry() {
  const parts = [];
  for (const end of [-1, 1])
    for (const h of PITCH.hoops) {
      const x = end * PITCH.hoopX;
      const foot = h.y - h.r;
      // the post on its stone foot, tapering up, a collar where the hoop sits on it; the hoop itself, round in section
      parts.push(paint(new THREE.CylinderGeometry(0.42, 0.55, 0.5, 10).translate(x, 0.25, h.z), '#8a8478'));
      parts.push(paint(new THREE.CylinderGeometry(0.2, 0.3, 0.5, 10).translate(x, 0.75, h.z), '#a37c34'));
      parts.push(paint(new THREE.CylinderGeometry(0.1, 0.17, foot - 1, 10).translate(x, 1 + (foot - 1) / 2, h.z), '#b48a3c'));
      for (const y of [foot * 0.35, foot * 0.68]) parts.push(paint(new THREE.TorusGeometry(0.15, 0.04, 5, 10).rotateX(Math.PI / 2).translate(x, y, h.z), '#e0b04a'));
      parts.push(paint(new THREE.SphereGeometry(0.2, 10, 8).translate(x, foot - 0.05, h.z), '#e0b04a'));
      parts.push(paint(new THREE.TorusGeometry(h.r, 0.11, 8, 36).rotateY(Math.PI / 2).translate(x, h.y, h.z), '#e0b04a'));
      parts.push(paint(new THREE.TorusGeometry(h.r, 0.125, 6, 36, 0.5).rotateZ(-Math.PI / 2 - 0.25).rotateY(Math.PI / 2).translate(x, h.y, h.z), '#f2cc6a'));
    }
  return mergeGeometries(parts);
}

// One of the crowd, built: a robe sat on a bench, shoulders, a scarf, a
// head, a hat on some and an arm up on others. Each vertex says which part
// it is (`part`: 0 the robe, 1 the head, 2 the scarf, 3 the arm, 4 the hat)
// so one instanced mesh can dress, wave and hat each of them differently.
const SHOULDER = [0.2, 0.6, 0];
const CROWN = [0, 0.97, 0];
export function spectatorGeometry({ spare = false } = {}) {
  const parts = [];
  const tag = (g, part) => {
    const p = g.index ? g.toNonIndexed() : g;
    for (const name of Object.keys(p.attributes)) if (name !== 'position' && name !== 'normal') p.deleteAttribute(name);
    p.setAttribute('part', new THREE.BufferAttribute(new Float32Array(p.attributes.position.count).fill(part), 1));
    parts.push(p);
  };
  const seg = spare ? 5 : 7;
  tag(new THREE.CylinderGeometry(0.17, 0.25, 0.6, seg, 1, true).translate(0, 0.3, 0), 0);
  tag(new THREE.SphereGeometry(0.2, seg, 3, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.45, 0.8).translate(0, 0.6, 0), 0);
  tag(new THREE.CylinderGeometry(0.115, 0.13, 0.08, seg, 1, true).translate(0, 0.7, 0), 2);
  tag(new THREE.SphereGeometry(0.125, seg, spare ? 4 : 5).translate(0, 0.84, 0), 1);
  tag(new THREE.BoxGeometry(0.075, 0.42, 0.075).translate(0.24, 0.83, 0), 3);
  tag(new THREE.ConeGeometry(0.15, 0.34, seg).translate(0, 1.1, 0), 4);
  if (!spare) tag(new THREE.CylinderGeometry(0.2, 0.2, 0.02, seg).translate(0, 0.94, 0), 4);
  return mergeGeometries(parts);
}

// The crowd’s look: each of them in a house’s colours, bobbing on their own
// phase, higher the louder it is; an arm up and waving on half of them,
// folded away on the rest; a pointed hat on a third. Shaded by which way a
// face of them looks, in the light there is.
function crowdMaterial(u, a) {
  const m = new MeshBasicNodeMaterial();
  const phase = instancedBufferAttribute(a.phase, 'float');
  const arm = instancedBufferAttribute(a.arm, 'float');
  const colour = instancedBufferAttribute(a.colour, 'vec3');
  const trim = instancedBufferAttribute(a.trim, 'vec3');
  const part = attribute('part', 'float');
  const isArm = step(2.5, part).mul(step(part, 3.5));
  const isHat = step(3.5, part);
  const hat = step(0.66, phase.mul(7.13).fract());
  // the bob, louder with the cheer; on their feet when it is loudest
  const bob = sin(time.mul(float(3).add(u.cheer.mul(6))).add(phase.mul(6.283)))
    .mul(float(0.05).add(u.cheer.mul(0.4)))
    .max(0);
  // the arm swings about the shoulder, and is folded into it on those who keep theirs down; a hat not worn is folded into the crown
  const sway = sin(time.mul(7).add(phase.mul(6.283))).mul(u.cheer.mul(0.5).add(0.12));
  const shoulder = vec3(...SHOULDER);
  const crown = vec3(...CROWN);
  const up = positionLocal.y.sub(SHOULDER[1]).max(0);
  const waved = positionLocal.add(vec3(sway.mul(up), 0, sway.mul(up).mul(0.4)));
  const armAt = mix(shoulder, waved, arm);
  const hatAt = mix(crown, positionLocal, hat);
  m.positionNode = mix(mix(positionLocal, armAt, isArm), hatAt, isHat).add(vec3(0, bob, 0));
  const isHead = step(0.5, part).mul(step(part, 1.5));
  const isScarf = step(1.5, part).mul(step(part, 2.5));
  const skin = mix(vec3(0.85, 0.66, 0.52), vec3(0.55, 0.38, 0.27), step(0.7, phase.mul(3.7).fract()));
  const base = mix(mix(colour, skin, isHead), trim, isScarf);
  const light = normalLocal.y.mul(0.28).add(normalLocal.z.mul(0.2)).add(0.72);
  m.colorNode = varying(base).mul(light).mul(u.shade);
  m.fog = true;
  return m;
}

export function createStands({ house = null, tier = 'high', pitch = null, standIn = true } = {}) {
  const group = new THREE.Group();
  group.name = 'hogwarts-stands';
  const disposables = [];
  const mat = house?.material ? house.material({ vertexColors: true }) : new THREE.MeshLambertMaterial({ vertexColors: true });
  disposables.push(mat);
  let box = new THREE.Vector3(0, 14, RZ);

  // the seats: the pitch’s, or the stand-ins’ tiers
  const rows = pitch?.seats
    ? pitch.seats.map((r) => ({
        from: new THREE.Vector3(...r.from),
        to: new THREE.Vector3(...r.to),
        house: r.house,
      }))
    : [];
  for (const s of STANDS) {
    const { x, z, yaw } = standAt(s.a);
    const colours = COLOURS[s.house];
    if (standIn) {
      const g = standGeometry(colours);
      const m = new THREE.Mesh(g, mat);
      m.position.set(x, 0, z);
      m.rotation.y = yaw;
      m.castShadow = false;
      m.receiveShadow = true;
      group.add(m);
      disposables.push(g);
    }
    const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const side = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    if (!pitch?.seats)
      for (let i = 0; i < TIERS; i++) {
        const mid = new THREE.Vector3(x, 4.4 + i * 2.6, z).addScaledVector(fwd, -i * 2.2 - 0.4);
        rows.push({
          from: mid.clone().addScaledVector(side, -WIDE / 2 + 0.8),
          to: mid.clone().addScaledVector(side, WIDE / 2 - 0.8),
          house: s.house,
        });
      }
    if (s.box) box = new THREE.Vector3(x, TALL + 3, z).addScaledVector(fwd, 1);
  }
  if (standIn) {
    const tg = turfGeometry();
    const turf = new THREE.Mesh(tg, mat);
    turf.receiveShadow = true;
    group.add(turf);
    disposables.push(tg);
    const hg = hoopsGeometry();
    const hoops = new THREE.Mesh(hg, mat);
    hoops.castShadow = true;
    group.add(hoops);
    disposables.push(hg);
  }

  // the crowd: so many to a row by the tier, each a card facing the middle
  const per = tier === 'low' ? 12 : tier === 'mid' ? 20 : 28;
  const n = rows.length * per;
  const quad = spectatorGeometry({ spare: tier === 'low' });
  const phase = new Float32Array(n);
  const arm = new Float32Array(n);
  const colour = new Float32Array(n * 3);
  const trimOf = new Float32Array(n * 3);
  const u = { cheer: uniform(0), shade: uniform(0.6) };
  const attrs = {
    phase: new THREE.InstancedBufferAttribute(phase, 1),
    arm: new THREE.InstancedBufferAttribute(arm, 1),
    colour: new THREE.InstancedBufferAttribute(colour, 3),
    trim: new THREE.InstancedBufferAttribute(trimOf, 3),
  };
  const crowd = new THREE.InstancedMesh(quad, undefined, n);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const sc = new THREE.Vector3(1, 1, 1);
  const p = new THREE.Vector3();
  const c = new THREE.Color();
  let i = 0;
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const r of rows) {
    const [robe, trim] = COLOURS[r.house] ?? COLOURS.staff;
    const toMid = Math.atan2(-(r.from.x + r.to.x) / 2, -(r.from.z + r.to.z) / 2);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), toMid);
    for (let k = 0; k < per; k++) {
      p.lerpVectors(r.from, r.to, (k + 0.5) / per + (rand() - 0.5) * 0.02);
      sc.setScalar(0.9 + rand() * 0.25);
      m4.compose(p, q, sc);
      crowd.setMatrixAt(i, m4);
      phase[i] = rand();
      arm[i] = rand() < 0.5 ? 1 : 0;
      // robes mostly, a scarf’s colour now and then, a few in their own clothes
      const pick = rand();
      c.setStyle(pick < 0.55 ? robe : pick < 0.85 ? trim : ['#5a6a7a', '#7a5a4a', '#4a4a52'][Math.floor(rand() * 3)], THREE.SRGBColorSpace);
      colour.set([c.r, c.g, c.b], i * 3);
      // (the scarf: the house’s other colour, whatever they came in)
      c.setStyle(pick < 0.55 ? trim : robe, THREE.SRGBColorSpace);
      trimOf.set([c.r, c.g, c.b], i * 3);
      i++;
    }
  }
  const material = crowdMaterial(u, attrs);
  crowd.material = material;
  crowd.frustumCulled = false;
  group.add(crowd);
  disposables.push(quad, material);

  let cheer = 0;
  return {
    group,
    box,
    count: n,
    cheer(k = 1) {
      cheer = Math.max(cheer, k);
    },
    // how lit the crowd is (the light’s level, 0 to 1)
    shade(k) {
      u.shade.value = 0.25 + 0.75 * Math.max(0, Math.min(1, k));
    },
    update(dt) {
      cheer = Math.max(0, cheer - dt * 0.35);
      u.cheer.value = cheer;
    },
    dispose() {
      release(group);
      group.removeFromParent();
      for (const d of disposables) d.dispose?.();
    },
  };
}
