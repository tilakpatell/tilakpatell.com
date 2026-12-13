// His trail, marked in the world itself, so a visitor who never opens the
// menu is still led on: over each stop a scene holds, a small marigold pin
// (a teardrop on its point, sixteen sides round). The next stop's burns
// bright enough to bloom, a little bigger, and bobs; a stop still to come
// is a dim ember; a stop stamped has none. All the pins of a scene are one
// instanced draw, and they move in their own onBeforeRender, so no scene's
// loop has to call them. Once every stop is stamped, none show.
//
// markTrail(parent, [[stopId, Vector3 | [x, y, z]]], { size }) → { mesh, dispose }
// markLook(id, progress) → { show, lit, scale }: pure, tested
// islandStops({ museum, areas, friends }) → the island's stops, over the first
//   exhibit's case, each terrace and the friendship wall's heart

import * as THREE from 'three';
import { onTrail, trailNow } from './trailstore';

const MARIGOLD = new THREE.Color(0xffa726);
const EMBER = new THREE.Color(0xb07a2e); // (a stop to come: muted gold, under the bloom's threshold)

export function markLook(id, p) {
  if (p.done || p.stamped?.includes(id)) return { show: false, lit: false, scale: 0 };
  if (p.next.id === id) return { show: true, lit: true, scale: 1.25 };
  return { show: true, lit: false, scale: 0.7 };
}

function pinGeometry(size) {
  // (a teardrop, point down: from the point up its sides to a round head, the ball's centre 0.62 up)
  const pts = [new THREE.Vector2(0, 0), new THREE.Vector2(0.1, 0.16)];
  for (let i = 0; i <= 12; i++) {
    const a = -0.9 + (i / 12) * (Math.PI / 2 + 0.9);
    pts.push(new THREE.Vector2(Math.cos(a) * 0.32, 0.62 + Math.sin(a) * 0.32));
  }
  return new THREE.LatheGeometry(pts, 16).scale(size, size, size);
}

export function markTrail(parent, stops, { size = 1 } = {}) {
  const geo = pinGeometry(size);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const mesh = new THREE.InstancedMesh(geo, mat, stops.length);
  mesh.name = 'trail marks';
  mesh.frustumCulled = false; // (a few pins far apart: their bounds are the instances', not the pin's)
  const at = stops.map(([, p]) => (p.isVector3 ? p.clone() : new THREE.Vector3(...p)));
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const pos = new THREE.Vector3();
  let looks = [];
  const colour = new THREE.Color();
  const pose = (t) => {
    stops.forEach((_, i) => {
      const l = looks[i];
      pos.copy(at[i]);
      if (l.lit) pos.y += Math.sin(t * 2.2) * 0.12 * size;
      q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, l.lit ? t * 1.2 : 0);
      s.setScalar(l.show ? l.scale : 0);
      mesh.setMatrixAt(i, m4.compose(pos, q, s));
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  const show = (p) => {
    looks = stops.map(([id]) => markLook(id, p));
    looks.forEach((l, i) => mesh.setColorAt(i, l.lit ? colour.copy(MARIGOLD).multiplyScalar(2.4) : EMBER));
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.visible = looks.some((l) => l.show);
    pose(performance.now() / 1000);
  };
  show(trailNow());
  const stop = onTrail(show);
  // (only the lit one moves: posed as it's drawn)
  mesh.onBeforeRender = () => {
    if (looks.some((l) => l.lit)) pose(performance.now() / 1000);
  };
  parent.add(mesh);
  return {
    mesh,
    dispose() {
      stop();
      parent.remove(mesh);
      mesh.dispose();
      geo.dispose();
      mat.dispose();
    },
  };
}

export function islandStops({ museum, areas, friends }) {
  const up = (v, y) => v.clone().add(new THREE.Vector3(0, y, 0));
  const out = [['museum', up(museum.poses[0].target, 2.6)]];
  for (const id of ['talkies', 'net', 'towels']) if (areas[id]) out.push([id, up(areas[id].pose().target, 2.4)]);
  out.push(['wall', up(friends.group.position, 4.8)]);
  return out;
}

