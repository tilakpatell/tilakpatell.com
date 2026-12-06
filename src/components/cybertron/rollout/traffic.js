// Roll out's traffic: every car on the road in a handful of draw calls. A car
// was a group of some twenty meshes with materials of its own (the body, the
// glass, four wheels of three materials each, the lamps); here each body
// style is four instanced meshes (the paint, tinted a car; the glass; the
// tyres and trim; the lamps) and the indicators are one more, so a busy road
// costs what an empty one does. The styles: a saloon, a pickup and a van for
// Earth's roads, a hover-car on blue jets for Cybertron's.
//
//   createTraffic(M, most) → { group, begin(), place(car, hover, time), end() }
//
// place() takes the rules' car as it is (x, z, look, lane, hit, spin, toX,
// blink, pull); RollOut3D calls it for each one in sight, between begin()
// and end(). `most` is the most cars the rules ever have in sight
// (ROLL.most.cars).

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const COLOURS = [0xd9dde2, 0x2a3a5a, 0x8a1c1c, 0x3c5a3a, 0x1e1e22, 0xb7b39a, 0x6d7b8c, 0xc96a1d];
const KINDS = ['saloon', 'pickup', 'van', 'hover'];

const rbox = (w, h, d, r = 0.06) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001));
// a part where it sits in the car, painted one colour (the trim and the
// lamps are coloured by the vertex, so each is one material)
function part(geo, x, y, z, colour = 0xffffff) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.translate(x, y, z);
  const c = new THREE.Color(colour);
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
const wheelAt = (x, z) => {
  const tyre = new THREE.CylinderGeometry(0.33, 0.33, 0.22, 16, 1).rotateZ(Math.PI / 2);
  const rim = new THREE.CylinderGeometry(0.19, 0.19, 0.24, 12, 1).rotateZ(Math.PI / 2);
  return [part(tyre, x, 0.33, z, 0x151517), part(rim, x, 0.33, z, 0x9aa1ab)];
};

// each style's parts, by the material they wear
function parts(kind) {
  const paint = [];
  const glass = [];
  const trim = [];
  const lamps = [];
  const HEAD = new THREE.Color(0xfff2d6).multiplyScalar(2.4);
  const TAIL = new THREE.Color(0xff2a2a).multiplyScalar(2);
  if (kind === 'hover') {
    paint.push(part(rbox(1.7, 0.5, 3.6, 0.2), 0, 0.75, 0));
    glass.push(part(rbox(1.2, 0.36, 1.5, 0.16), 0, 1.12, 0.1));
    for (const z of [-1.2, 1.2]) lamps.push(part(new THREE.CylinderGeometry(0.4, 0.45, 0.12, 16), 0, 0.42, z, new THREE.Color(0x5fd3ff).multiplyScalar(2.4)));
    lamps.push(part(rbox(1.5, 0.1, 0.05, 0.02), 0, 0.8, -1.81, HEAD), part(rbox(1.5, 0.1, 0.05, 0.02), 0, 0.8, 1.81, TAIL));
    return { paint, glass, trim, lamps };
  }
  const H = kind === 'van' ? 1.45 : 0.5;
  paint.push(part(rbox(1.72, H, 3.7, 0.1), 0, 0.35 + H / 2, 0));
  if (kind === 'saloon') {
    glass.push(part(rbox(1.5, 0.42, 1.8, 0.14), 0, 1.0, 0.15));
    paint.push(part(rbox(1.46, 0.06, 1.5, 0.04), 0, 1.22, 0.2));
  }
  if (kind === 'pickup') {
    glass.push(part(rbox(1.6, 0.5, 1.4, 0.12), 0, 1.08, -0.4));
    paint.push(part(rbox(1.56, 0.06, 1.3, 0.04), 0, 1.34, -0.4));
    trim.push(part(new THREE.BoxGeometry(1.6, 0.06, 1.6), 0, 0.84, 1.0, 0x23262c));
  }
  if (kind === 'van') glass.push(part(rbox(1.62, 0.4, 0.06, 0.04), 0, 1.55, -1.83));
  for (const sd of [-1, 1]) {
    lamps.push(part(rbox(0.32, 0.12, 0.04, 0.02), sd * 0.6, 0.62, -1.86, HEAD), part(rbox(0.28, 0.12, 0.04, 0.02), sd * 0.62, 0.66, 1.86, TAIL));
    for (const z of [-1.2, 1.2]) trim.push(...wheelAt(sd * 0.78, z));
  }
  return { paint, glass, trim, lamps };
}

export function createTraffic(M, most) {
  const group = new THREE.Group();
  group.name = 'traffic';
  const paintMat = M.paint(0xffffff, { clearcoat: 0.6 });
  const trimMat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.3, roughness: 0.7 });
  const lampMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const blinkMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa020).multiplyScalar(3), toneMapped: false });
  const layer = (geos, mat, shadow) => {
    if (!geos.length) return null;
    const m = new THREE.InstancedMesh(mergeGeometries(geos, false), mat, most);
    for (const g of geos) g.dispose();
    m.count = 0;
    m.visible = false;
    m.frustumCulled = false; // the cars are down the whole road: no one box holds them
    m.castShadow = shadow;
    m.receiveShadow = shadow;
    group.add(m);
    return m;
  };
  const styles = {};
  for (const kind of KINDS) {
    const p = parts(kind);
    const paint = layer(p.paint, paintMat, true);
    paint.setColorAt(0, new THREE.Color(1, 1, 1)); // (makes the colour buffer, so the material is compiled with it)
    styles[kind] = { n: 0, layers: [paint, layer(p.glass, M.glass, false), layer(p.trim, trimMat, true), layer(p.lamps, lampMat, false)].filter(Boolean), paint };
  }
  const blinkers = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.08, 0.05), blinkMat, most * 2);
  blinkers.count = 0;
  blinkers.visible = false;
  blinkers.frustumCulled = false;
  group.add(blinkers);

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const UP = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  const tint = new THREE.Color();
  const corner = new THREE.Vector3();
  let blinking = 0;

  const begin = () => {
    for (const kind of KINDS) styles[kind].n = 0;
    blinking = 0;
  };

  function place(c, hover, time) {
    const look = c.look ?? 0;
    const s = styles[hover ? 'hover' : KINDS[look % 3]];
    if (s.n >= most) return;
    const yaw = c.hit ? (c.spin ?? 0) : c.toX != null ? (c.x - c.toX) * -0.12 : 0;
    pos.set(c.x, hover ? 0.25 + Math.sin(time * 2 + (c.lane ?? 0) * 1.7 + look) * 0.08 : 0, -c.z);
    q.setFromAxisAngle(UP, yaw);
    m4.compose(pos, q, one);
    for (const l of s.layers) l.setMatrixAt(s.n, m4);
    s.paint.setColorAt(s.n, tint.setHex(COLOURS[(look * 3 + (c.lane ?? 0) + (hover ? 2 : 0)) % COLOURS.length]));
    s.n += 1;
    // the indicator on the side it is pulling to, on and off
    if (!hover && (c.blink > 0 || c.pull) && c.toX != null && Math.floor(time * 3) % 2 === 0 && blinking < most * 2) {
      const side = Math.sign(c.toX - c.x);
      if (side) {
        corner.set(side * 0.82, 0.66, 1.87).applyQuaternion(q).add(pos);
        m4.compose(corner, q, one);
        blinkers.setMatrixAt(blinking++, m4);
      }
    }
  }

  const end = () => {
    for (const kind of KINDS) {
      const s = styles[kind];
      for (const l of s.layers) {
        l.count = s.n;
        l.visible = s.n > 0;
        if (s.n) l.instanceMatrix.needsUpdate = true;
      }
      if (s.n) s.paint.instanceColor.needsUpdate = true;
    }
    blinkers.count = blinking;
    blinkers.visible = blinking > 0;
    if (blinking) blinkers.instanceMatrix.needsUpdate = true;
  };

  return { group, begin, place, end };
}
