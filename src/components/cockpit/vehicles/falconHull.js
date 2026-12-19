// The Falcon round its cockpit, out of the glass (./falcon.js puts it in,
// with the cabin, so it flies with you): the saucer away to the left, its
// upper hull rising to the middle, and the starboard mandible reaching on
// ahead past the canopy, low on the left. The same ship as the map's, at the
// size the tier flies (lib/heroFile.js): the plates the seat can see, cut
// from its file. The hull built here in code is only what stands in if that
// file never comes: plated as the cabin is, one draw; boxes of machinery on
// the mandible's back and round the saucer's front rim, one more (not at the
// lowest level). In metres, in the cockpit's space: the cockpit hangs off
// the saucer's starboard side on its tube.
//
//   hullForSeat(tier) → Promise<Group | null>, the map's ship, or null if its file failed
//   cutPlates(geometry, toFrame, flagOf) → BufferGeometry | null: the file's
//     triangles a seat keeps (flagOf(x, y, z) in the seat's frame gives bits:
//     bit 1 on any corner drops the triangle; any other bit on all three does)
//   seatPaint(material, name) → a copy of a hull material, toned as the seats see it
//     (the gun station's well, ../stations/falcon.js, cuts and paints the same ship)
//   falconHull({ mat, greeble, lite }) → { group }, the stand-in built in code
//     mat: the plated hull's material (plates a metre or so across, by its
//     own uv in metres); greeble: the machinery's

import * as THREE from 'three';
import { FULL, heroFile } from '../../../lib/heroFile';
import { loadGLTF } from '../../../lib/three/gltfCache';
import { rng } from '../kit';
import { lathe, merged } from './falconParts';

// Keep the plates ahead of the seat, clear of the cockpit's own glass cone.
// The file's nose is +z. Test whole triangles so a long plate running back
// under the cabin still meets the ones in front of it, and preserve the
// cockpit-to-saucer connecting collar so the hull never reads as detached.
const coneRadius = (z) => 1.12 + (0.34 - 1.12) * Math.max(0, Math.min(1, (-0.32 - z) / 1.54));

function forwardPlates(geometry, toSeat) {
  return cutPlates(geometry, toSeat, (x, y, z) => {
    // Drop vertices inside the cockpit glass cone (plus 6 cm margin); clip far aft/port/keel.
    const inCone = z >= -1.95 && z <= 0.4 && Math.hypot(x, y - 1.24) < coneRadius(z) + 0.06;
    return (inCone ? 1 : 0) | (x < 2.2 * z - 0.6 ? 2 : 0) | (x < -14 ? 4 : 0) | (y < -0.07 ? 8 : 0);
  });
}

export function cutPlates(geometry, toFrame, flagOf) {
  const { attributes, index } = geometry;
  const point = new THREE.Vector3();
  const flags = new Uint8Array(attributes.position.count);
  for (let i = 0; i < flags.length; i++) {
    const { x, y, z } = point.fromBufferAttribute(attributes.position, i).applyMatrix4(toFrame);
    flags[i] = flagOf(x, y, z);
  }
  const remap = new Int32Array(flags.length).fill(-1);
  const kept = [];
  const faces = [];
  for (let i = 0; i < (index?.count ?? flags.length); i += 3) {
    const a = index ? index.getX(i) : i;
    const b = index ? index.getX(i + 1) : i + 1;
    const c = index ? index.getX(i + 2) : i + 2;
    if ((flags[a] | flags[b] | flags[c]) & 1) continue;
    if (flags[a] & flags[b] & flags[c]) continue;
    for (const j of [a, b, c]) {
      if (remap[j] < 0) remap[j] = kept.push(j) - 1;
      faces.push(remap[j]);
    }
  }
  if (!faces.length) return null;
  // Copy just those vertices, keeping the file's packed normals, colours
  // and texture coordinates. The map still owns the full ship's buffers.
  const cut = new THREE.BufferGeometry();
  cut.setIndex(faces);
  for (const [name, attr] of Object.entries(attributes)) {
    const { array, itemSize, normalized } = attr;
    const stride = attr.data?.stride ?? itemSize;
    const offset = attr.offset ?? 0;
    const values = new array.constructor(kept.length * itemSize);
    for (let i = 0; i < kept.length; i++) {
      const from = kept[i] * stride + offset;
      for (let k = 0; k < itemSize; k++) values[i * itemSize + k] = array[from + k];
    }
    cut.setAttribute(name, new THREE.BufferAttribute(values, itemSize, normalized));
  }
  return cut;
}

export async function hullForSeat(tier, load = loadGLTF) {
  // (the file the map already flies at this tier: lib/heroFile.js)
  const model = await load(heroFile('falcon', FULL, tier));
  if (!model?.scene) return null;
  const group = new THREE.Group();
  // Align the 34.15 m ship's starboard window axis and its front ring to
  // the cabin's (x = 0, y = 1.24, z = −1.86).
  group.rotation.y = Math.PI;
  group.position.set(-10.47, 1.18, 5.82);
  group.updateMatrix();
  model.scene.updateMatrixWorld(true);
  model.scene.traverse((o) => {
    if (!o.isMesh) return;
    const matName = o.material?.name || o.name || '';
    if (/window/i.test(matName)) return;
    const plates = forwardPlates(o.geometry, group.matrix.clone().multiply(o.matrixWorld));
    if (!plates) return;
    const mesh = new THREE.Mesh(plates, seatPaint(o.material, matName));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.applyMatrix4(o.matrixWorld);
    group.add(mesh);
  });
  return group.children.length ? group : null;
}

export function seatPaint(material, name = material.name || '') {
  const mat = material.clone();
  if (name === 'Rim') {
    mat.color.set('#7a7d82');
    mat.roughness = 0.72;
    mat.metalness = 0.18;
  } else if (name === 'Main_Shader1' || name === 'Details_Shader1') {
    mat.color.multiplyScalar(0.76);
    mat.roughness = Math.min(1, (mat.roughness ?? 1) * 0.92);
    mat.metalness = Math.min(0.28, Math.max(mat.metalness ?? 0.19, 0.22));
  }
  mat.needsUpdate = true;
  return mat;
}

// the saucer's middle, and its outline: [r, y] from its foot to its crown
const CENTRE = new THREE.Vector3(-16.5, 0.76, 5.5);
const SAUCER = [
  [0, -2.2],
  [8, -1.55],
  [11.6, -0.85],
  [13, -0.32],
  [13.2, 0],
  [13, 0.34],
  [11.5, 0.92],
  [8, 1.72],
  [4, 2.4],
  [0, 2.6],
];
// the mandible: its outer edge on the rim's line, from its root to its tip
const OUTER = -4.1;
const WIDE = 4.4;
const ROOT = 1.5;
const TIP = -9;
// (its back a little under your eyes, level with the rim's top)
const LIFT = 0.03;
const BEVEL = 0.12;
// (a plate's size: the hull's maps are drawn about this many metres a repeat)
const PLATE = 2.6;

// the upper hull's height over the saucer's middle, `rr` out from it
function crown(rr) {
  const up = SAUCER.slice(4);
  for (let i = 1; i < up.length; i++) {
    const [r0, y0] = up[i - 1];
    const [r1, y1] = up[i];
    if (rr <= r0 && rr >= r1) return y0 + ((y1 - y0) * (r0 - rr)) / (r0 - r1);
  }
  return rr > up[0][0] ? 0 : up[up.length - 1][1];
}

// the saucer, its uv in metres round and along its outline
function saucer() {
  const g = lathe(SAUCER, 96);
  let run = 0;
  const along = [0];
  for (let i = 1; i < SAUCER.length; i++) along.push((run += Math.hypot(SAUCER[i][0] - SAUCER[i - 1][0], SAUCER[i][1] - SAUCER[i - 1][1])));
  const round = (2 * Math.PI * 13.2) / PLATE;
  const uv = g.attributes.uv;
  for (let k = 0; k < uv.count; k++) {
    const i = Math.round(uv.getY(k) * (SAUCER.length - 1));
    uv.setXY(k, uv.getX(k) * round, along[i] / PLATE);
  }
  return g.translate(CENTRE.x, CENTRE.y, CENTRE.z);
}

// the mandible: its side's outline (z back, y up) run out across x, its tip
// sloping down to a blunt face
function mandible() {
  const s = new THREE.Shape();
  s.moveTo(ROOT, -1.0);
  s.lineTo(TIP + 0.6, -1.0);
  s.lineTo(TIP, -0.55);
  s.lineTo(TIP, 0.2);
  s.lineTo(TIP + 2.2, 0.85);
  s.lineTo(ROOT, 1.0);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: WIDE, bevelEnabled: true, bevelThickness: BEVEL, bevelSize: BEVEL, bevelSegments: 1 });
  // (the shape's x is our z, its y our y, and it runs out along our −x)
  g.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0)));
  g.translate(OUTER, LIFT, 0);
  const uv = g.attributes.uv;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) / PLATE, uv.getY(k) / PLATE);
  return g;
}

// connecting collar between cockpit tube (x = -1.12) and saucer/mandible (x = -4.2)
function collar() {
  const g = new THREE.CylinderGeometry(0.95, 0.78, 3.12, 24, 1, false);
  g.rotateZ(Math.PI / 2);
  g.scale(1, 0.86, 1.08);
  g.translate(-2.66, 1.24, 0.55);
  const uv = g.attributes.uv;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, (uv.getX(k) * 3.12) / PLATE, (uv.getY(k) * 4.8) / PLATE);
  return g;
}

export function falconHull({ mat, greeble, lite = false }) {
  const group = new THREE.Group();
  group.add(new THREE.Mesh(merged([saucer(), mandible(), collar()]), mat));
  if (lite) return { group };
  // machinery: boxes down the mandible's back and round the front of the rim
  const r = rng(31);
  const spots = [];
  for (let i = 0; i < 46; i++) {
    const z = TIP + 2.4 + r() * (ROOT - TIP - 3);
    const y = LIFT + 0.85 + (0.15 * (z - TIP - 2.2)) / (ROOT - TIP - 2.2) + BEVEL;
    spots.push([OUTER - 0.4 - r() * (WIDE - 0.8), y, z, 0.2 + r() * 0.7, 0.06 + r() * 0.22, 0.2 + r() * 0.9, 0]);
  }
  for (let i = 0; i < 40; i++) {
    const a = -0.55 - r() * 0.8; // (round from the mandible's root to the saucer's front)
    const rr = 9 + r() * 3.6;
    spots.push([CENTRE.x + Math.cos(a) * rr, CENTRE.y + crown(rr), CENTRE.z + Math.sin(a) * rr, 0.3 + r() * 0.9, 0.05 + r() * 0.2, 0.2 + r() * 0.6, a]);
  }
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const lumps = new THREE.InstancedMesh(box, greeble, spots.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const Y = new THREE.Vector3(0, 1, 0);
  spots.forEach(([x, y, z, w, h, d, a], i) => lumps.setMatrixAt(i, m.compose(new THREE.Vector3(x, y - 0.03, z), q.setFromAxisAngle(Y, -a), new THREE.Vector3(w, h, d))));
  lumps.computeBoundingSphere();
  group.add(lumps);
  return { group };
}
