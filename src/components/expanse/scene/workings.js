// A mined-out moon's workings, drawn: at each camp a pit cut into the skin
// with its spoil round it, tanks, stepped towers and open derricks, a pipe
// from each back to the pit, a small hot lamp on those still lit; round the
// moon the ring of tailings and a dead hauler or two (gen/workings.js says
// what and where). All of one moon's is one mesh, one draw, in the moon's own
// group so it rides with it: every part merged, its colour on its corners, on
// one stock material every moon's workings share (no shader of its own, one
// program however many moons). The lamps glow through a two-texel map, so
// the same draw holds the worn metal and the light.
//
// It is works at a moon's scale: a rig is a twentieth to a tenth of the
// radius tall and a hand's breadth of it wide, so a camp reads as many small
// things, never a slab. That small, it is drawn only within SHOW radii, where
// a rig is a few pixels and more: a system flown through costs no draw for
// it, a mined moon come up to costs one.
//
// WORKINGS_SHOW: how near the camera is, in the moon's radii, before its workings are drawn
// createWorkings(moon, { tier }) → { mesh, show(near: boolean), tris, dispose() } | null (a moon not mined)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hot } from '../../../lib/three/canvasTexture';
import { rounded } from '../../../lib/three/grain';
import { workingsOf } from '../gen/workings';

export const WORKINGS_SHOW = 24;
// (a phone's tier draws a thinner ring: the camps are the workings, the ring their dust)
const TAILINGS = { low: 30, mid: 70 };
const METAL = '#4b4743';
const DARK = '#2c2a2b';
const RUST = '#5e3a29';
const PIT = '#141213';
const LAMP = '#ffb45e';
const ROCK = { rocky: ['#6f665c', '#4c443d'], icy: ['#aebfca', '#7f919c'] };

let material = null;
const shared = () => {
  if (material) return material;
  // two texels: black for everything, white for a lamp, so the one material's emissive lights only the lamps
  const map = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255, 255, 255, 255, 255]), 2, 1);
  map.magFilter = THREE.NearestFilter;
  map.minFilter = THREE.NearestFilter;
  map.needsUpdate = true;
  // (the lamps well over the bloom's threshold: each is a point of a few pixels, and it is the bloom that makes it a light)
  material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.2, emissive: hot(LAMP, 6), emissiveMap: map });
  material.name = 'workings';
  return material;
};

const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const qt = new THREE.Quaternion();
const Y = new THREE.Vector3(0, 1, 0);
const v3 = new THREE.Vector3();
const w3 = new THREE.Vector3();
const s3 = new THREE.Vector3();
const e3 = new THREE.Euler();
const tint = new THREE.Color();

// a part: its geometry, its own normals kept (a box's sharp, a tank's round), coloured and marked a lamp or not, then put where it goes
function part(list, geo, matrix, colour, lamp = false) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g !== geo) geo.dispose();
  g.applyMatrix4(matrix);
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  const uv = new Float32Array(n * 2);
  tint.set(colour);
  for (let i = 0; i < n; i++) {
    col.set([tint.r, tint.g, tint.b], i * 3);
    uv.set([lamp ? 0.75 : 0.25, 0.5], i * 2);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  list.push(g);
}

// where a thing standing on the skin goes: its foot at `up` (a unit vector), its own up along it, turned about it
const stand = (up, turn, scale, lift = 0) => {
  v3.set(up[0], up[1], up[2]);
  q.setFromUnitVectors(Y, v3).multiply(qt.setFromAxisAngle(Y, turn));
  return m4.compose(v3.clone().multiplyScalar(1 + lift), q, s3.set(scale, scale, scale));
};
const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

// A stepped tower, a unit tall: three stages, each narrower, a head across the top.
function tower(at) {
  at(box(0.3, 0.34, 0.3, 0, 0.17, 0), METAL);
  at(box(0.2, 0.34, 0.2, 0, 0.51, 0), DARK);
  at(box(0.11, 0.3, 0.11, 0, 0.83, 0), METAL);
  at(box(0.34, 0.04, 0.07, 0.08, 0.96, 0), RUST);
}
// An open derrick, a unit tall: four legs leaning in to a crown, two girdles round them, a boom.
function derrick(at) {
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const leg = box(0.035, 1.02, 0.035);
    leg.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(sz * 0.13, 0, -sx * 0.13)));
    at(leg.translate(sx * 0.105, 0.5, sz * 0.105), METAL);
  }
  at(box(0.3, 0.025, 0.3, 0, 0.33, 0), DARK);
  at(box(0.2, 0.025, 0.2, 0, 0.66, 0), DARK);
  at(box(0.12, 0.05, 0.12, 0, 1, 0), RUST);
  at(box(0.4, 0.03, 0.04, 0.18, 0.9, 0), RUST);
}

export function createWorkings(moon, { tier = 'mid' } = {}) {
  const w = workingsOf(moon);
  if (!w) return null;
  const rock = ROCK[moon.type] ?? ROCK.rocky;
  const parts = [];
  w.camps.forEach((camp) => {
    // the pit: a dark cut lying on the skin, a low rim of spoil round it
    part(parts, new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2), stand(camp.up, 0, camp.pit, 0.0025), PIT);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * 2 * Math.PI + camp.pit * 40;
      part(parts, new THREE.ConeGeometry(0.34, 0.22, 4).translate(Math.cos(a) * 1.18, 0.06, Math.sin(a) * 1.18), stand(camp.up, 0, camp.pit), rock[1]);
    }
    for (const t of camp.tanks) {
      const at = (geo, colour) => part(parts, geo, stand(t.up, t.turn, t.size), colour);
      at(new THREE.CylinderGeometry(0.5, 0.5, 0.9, 6).translate(0, 0.45, 0), METAL);
      at(box(1.5, 0.08, 1.2, 0, 0.02, 0), DARK); // (its pad)
    }
  });
  for (const r of w.rigs) {
    const at = (geo, colour, lamp) => part(parts, geo, stand(r.up, r.turn, r.tall), colour, lamp);
    (r.kind === 'derrick' ? derrick : tower)(at);
    at(box(0.45, 0.04, 0.45, 0, 0.005, 0), DARK); // (its pad)
    // faceted: a lamp a few pixels across, its light the bloom's
    if (r.lamp) at(new THREE.OctahedronGeometry(0.05, 0).translate(0, 1.08, 0), '#ffffff', true);
    // its pipe back to the pit: a thin run laid along the skin, lifted clear of the ball's curve between its ends
    const c = w.camps[r.camp].up;
    v3.set(r.up[0], r.up[1], r.up[2]);
    w3.set(c[0], c[1], c[2]);
    const run = v3.distanceTo(w3);
    const mid = v3.clone().add(w3).multiplyScalar(0.5);
    const pipe = box(0.006, 0.006, run * 0.86);
    m4.lookAt(v3, w3, mid.clone().normalize());
    part(parts, pipe, new THREE.Matrix4().copy(m4).setPosition(mid.setLength(1.004)), RUST);
  }
  const most = TAILINGS[tier] ?? w.tailings.length;
  const loose = (p, geo, colour, squash) => {
    q.setFromEuler(e3.set(p.turn[0], p.turn[1], p.turn[2]));
    part(parts, geo, m4.compose(v3.set(p.at[0], p.at[1], p.at[2]), q, s3.set(p.size, p.size * squash, p.size)), colour);
  };
  w.tailings.slice(0, most).forEach((p, i) => loose(p, rounded(new THREE.TetrahedronGeometry(1, 1)), rock[i % 2], 0.6 + (0.4 * ((i * 7) % 5)) / 4));
  for (const h of w.hulks) {
    loose(h, box(0.34, 0.24, 1.5), DARK, 1);
    loose(h, box(0.8, 0.07, 0.4, 0, 0, -0.3), METAL, 1);
    loose(h, box(0.2, 0.2, 0.3, 0, 0.16, 0.45), RUST, 1);
  }
  const geo = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, shared());
  mesh.name = `workings:${moon.id}`;
  mesh.scale.setScalar(moon.radius);
  return {
    mesh,
    tris: geo.attributes.position.count / 3,
    show(near) {
      mesh.visible = near;
    },
    dispose() {
      geo.dispose();
      mesh.removeFromParent();
    },
  };
}
