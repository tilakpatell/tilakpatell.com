// A mined-out moon's workings, drawn: the rigs on its skin with their spoil
// heaps, the ring of tailings round it and a dead hauler or two
// (gen/workings.js says what and where). All of one moon's is one mesh, one
// draw, in the moon's own group so it rides with it: every part merged, its
// colour on its corners, on one stock material every moon's workings share
// (no shader of its own, one program however many moons). The rigs' lamps
// glow through a two-texel map, so the same draw holds the lit steel and the
// light. It is small beside its moon (a rig a fifth of a radius), so it is
// drawn only within SHOW radii, where it is more than a pixel: a system flown
// through costs no draw for it, a mined moon come up to costs one.
//
// WORKINGS_SHOW: how near the camera is, in the moon's radii, before its workings are drawn
// createWorkings(moon, { tier }) → { mesh, show(near: boolean), tris, dispose() } | null (a moon not mined)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hot } from '../../../lib/three/canvasTexture';
import { workingsOf } from '../gen/workings';

export const WORKINGS_SHOW = 45;
// (a phone's tier draws a thinner ring: the rigs are the workings, the ring its dust)
const TAILINGS = { low: 30, mid: 70 };
const STEEL = '#8a8074';
const RUST = '#7a4a32';
const PAD = '#9a968c';
const HULL = '#4d5058';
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
  material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.82, metalness: 0.25, emissive: hot(LAMP, 3), emissiveMap: map });
  material.name = 'workings';
  return material;
};

const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const qt = new THREE.Quaternion();
const Y = new THREE.Vector3(0, 1, 0);
const v3 = new THREE.Vector3();
const s3 = new THREE.Vector3();
const e3 = new THREE.Euler();
const tint = new THREE.Color();

// a part: its geometry made flat-faced, coloured and marked a lamp or not, then put where it goes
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

export function createWorkings(moon, { tier = 'mid' } = {}) {
  const w = workingsOf(moon);
  if (!w) return null;
  const rock = ROCK[moon.type] ?? ROCK.rocky;
  const parts = [];
  for (const r of w.rigs) {
    const at = (geo, colour, lamp) => part(parts, geo, stand(r.up, r.turn, r.tall), colour, lamp);
    // (a unit tall: a pad sunk a little into the skin, a tapered tower, a boom across its head, a lamp on top)
    at(new THREE.BoxGeometry(0.56, 0.1, 0.56).translate(0, 0.01, 0), PAD);
    at(new THREE.CylinderGeometry(0.05, 0.16, 0.94, 4, 1, true).translate(0, 0.5, 0), STEEL);
    at(new THREE.BoxGeometry(0.6, 0.06, 0.08).translate(0.17, 0.9, 0), STEEL);
    at(new THREE.BoxGeometry(0.07, 0.26, 0.07).translate(0.43, 0.76, 0), RUST);
    if (r.lamp) at(new THREE.OctahedronGeometry(0.13, 0).translate(0, 1.06, 0), '#ffffff', true);
    // its spoil heap beside it, the moon's own rock, darker
    at(new THREE.ConeGeometry(0.3, 0.2, 5).translate(-0.5, 0.06, 0.34), rock[1]);
  }
  const most = TAILINGS[tier] ?? w.tailings.length;
  const loose = (p, geo, colour, squash) => {
    q.setFromEuler(e3.set(p.turn[0], p.turn[1], p.turn[2]));
    part(parts, geo, m4.compose(v3.set(p.at[0], p.at[1], p.at[2]), q, s3.set(p.size, p.size * squash, p.size)), colour);
  };
  w.tailings.slice(0, most).forEach((p, i) => loose(p, new THREE.IcosahedronGeometry(1, 0), rock[i % 2], 0.6 + 0.4 * ((i * 7) % 5) / 4));
  for (const h of w.hulks) {
    loose(h, new THREE.BoxGeometry(0.5, 0.3, 1.6), HULL, 1);
    loose(h, new THREE.BoxGeometry(0.9, 0.12, 0.5).translate(0, 0, -0.3), RUST, 1);
  }
  const geo = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  geo.computeVertexNormals();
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
