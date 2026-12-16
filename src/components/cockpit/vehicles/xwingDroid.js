// Behind the X-wing's canopy (./xwing.js): the fuselage running back from
// the seat, the canopy's back glass and its hoop, and the droid's socket in
// the deck with the ship's droid in it: Artoo (the 2017 game's astromech,
// GAME_ARTOO, his own body and maps on his own skeleton, his dome turned by
// its joint; where that file won't come, the site's r2d2.glb, his dome split
// from his body as he loads), up out of the socket where you see him when you
// look round and back over your shoulder, his dome turning now and then to
// look somewhere new. Until he
// lands (or where he won't load) a droid built here stands in: a brushed
// dome on a ribbed collar with one amber eye and two status lamps that
// blink. Both are lit by the cabin's key, as everything inside is.
//
//   rearDeck(mats, { sill, top }) → { hull, frame, glass, socket }: geometries
//     for xwing.js's merged draws (the deck and the fuselage's sides in the
//     white, the hoop with the frame, the back panes with the glass, the
//     socket's collar with the black); `sill`, `top`: the canopy's back corners
//   droid(mats, { model }) → { group, update(dt, t, reduced), dispose, artoo() }:
//     the stand-in's four draws (its metal, its dark parts, its band, its
//     lamps), then Artoo's two (his body, his dome) once `model` (a promise
//     of ARTOO's glTF) lands; artoo() → whether he has
//   fitGameArtoo(gltf, { R, base, face }) → { group, dome, dispose } or null:
//     the game's astromech copied with his skeleton, turned to face the seat,
//     scaled so his dome is `R` across the middle, its foot `base` over the
//     deck; `dome` an Object3D whose rotation.y turns his head joint
//   fitArtoo(gltf, { R, base, floor, face }) → { group, dome, dispose } or null:
//     his one mesh copied, its dome (over SEAM of his height) a mesh of its
//     own on a pivot, scaled so the dome is `R` across the middle, its foot
//     `base` over the deck, nothing kept of him lower than `floor`

import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { roundedBox } from '../kit';
import { unify } from './xwingDetail';

// the socket, in the deck behind the seat; the deck's top
export const SOCKET = new THREE.Vector3(0, 0, 1.26);
const DECK = 0.86;
const BACK = 3.0; // where the deck ends, behind the wings' roots
const RIM = 0.235; // the socket's hole
export const ARTOO = '/models/galaxy/surface/r2d2.glb';
// the game's astromech (src/lib/cast/bodies.js's `astromech`, from the bucket):
// his colour, normal and roughness at 2,048 on 12,157 triangles, where
// r2d2.glb is one 512 colour map on 3,150 (the characters census, 2026-12-16)
export const GAME_ARTOO = '/models/galaxy/bf2017/crew/astromech.glb';
// the game's figures face +z once their trajectory node is turned (lib/three/walrus.js's faceAlongZ)
const AITRAJECTORY_TURN = [0, -Math.SQRT1_2, 0, Math.SQRT1_2];
// where his dome meets his body, of his height (r2d2.glb's own: a gap in the
// mesh from 0.79 to 0.815 of 1.09 m, measured)
export const SEAM = 0.737;

export function rearDeck(mats, { sill, top }) {
  // the deck: the fuselage's top running back from the canopy, its sides down
  const deck = [];
  const half = (z) => 0.42 - 0.06 * Math.min(1, Math.max(0, (z - 0.6) / (BACK - 0.6)));
  const steps = [0.6, 1.0, 1.6, 2.3, BACK];
  for (let i = 0; i < steps.length - 1; i++) {
    const z0 = steps[i];
    const z1 = steps[i + 1];
    const w0 = half(z0);
    const w1 = half(z1);
    // the top, with the socket's hole left open where it is (a ring of quads round it)
    // (drawn in x and −z, then laid face up)
    const top0 = new THREE.Shape([new THREE.Vector2(-w0, -z0), new THREE.Vector2(-w1, -z1), new THREE.Vector2(w1, -z1), new THREE.Vector2(w0, -z0)]);
    if (z0 <= SOCKET.z && z1 >= SOCKET.z) top0.holes.push(new THREE.Path().absarc(SOCKET.x, -SOCKET.z, RIM, 0, Math.PI * 2, true));
    deck.push(new THREE.ShapeGeometry(top0, 24).rotateX(-Math.PI / 2).translate(0, DECK, 0));
    for (const sx of [-1, 1]) {
      const side = new THREE.PlaneGeometry(z1 - z0, DECK, 1, 1);
      side.rotateY((sx * Math.PI) / 2);
      side.translate(sx * (w0 + w1) * 0.5, DECK / 2, (z0 + z1) / 2);
      deck.push(side);
    }
  }
  // its shoulders: a bevel down each edge, and the back wall
  for (const sx of [-1, 1]) deck.push(new THREE.BoxGeometry(0.05, 0.05, BACK - 0.6).rotateZ(sx * 0.8).translate(sx * 0.39, DECK - 0.01, (BACK + 0.6) / 2));
  deck.push(new THREE.PlaneGeometry(0.84, DECK).translate(0, DECK / 2, BACK));
  // the canopy's back: a hoop over its last pane, and the panes down to the deck
  const end = (sx) => new THREE.Vector3(sx * 0.3, DECK + 0.01, 0.98);
  const S = (sx) => new THREE.Vector3(...sill(sx));
  const T = (sx) => new THREE.Vector3(...top(sx));
  const tri = (a, b, c) => {
    const g = new THREE.BufferGeometry().setFromPoints([a, b, c]);
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1], 2));
    g.computeVertexNormals();
    return g;
  };
  const glass = [tri(T(-1), T(1), end(1)), tri(T(-1), end(1), end(-1))];
  for (const sx of [-1, 1]) glass.push(tri(S(sx), T(sx), end(sx)));
  const bar = (a, b, w = 0.03) => {
    const g = roundedBox(w, w, a.distanceTo(b), w * 0.35, 1);
    const m = new THREE.Matrix4().lookAt(a, b, new THREE.Vector3(0, 1, 0)).setPosition(a.clone().add(b).multiplyScalar(0.5));
    return g.applyMatrix4(m);
  };
  const frame = [bar(T(-1), T(1), 0.034), bar(T(-1), end(-1)), bar(T(1), end(1)), bar(end(-1), end(1), 0.026)];
  for (const sx of [-1, 1]) frame.push(bar(S(sx), T(sx), 0.034));
  // the socket's collar: a turned ring proud of the deck, bolted
  const collar = new THREE.LatheGeometry(
    [
      [RIM - 0.004, -0.05],
      [RIM - 0.004, 0.012],
      [RIM + 0.012, 0.02],
      [RIM + 0.045, 0.016],
      [RIM + 0.06, 0.0],
    ].map(([r, y]) => new THREE.Vector2(r, y)),
    32,
  ).translate(SOCKET.x, DECK, SOCKET.z);
  return { hull: unify(deck), frame: unify(frame), glass: unify(glass), socket: unify([collar]) };
}

// the lamps on the dome, each blinking at its own pace (the eye steady): one draw
function lamps(points) {
  const geos = points.map(([p, r]) => new THREE.SphereGeometry(r, 10, 6).translate(p.x, p.y, p.z));
  const g = unify(geos);
  const n = g.attributes.position.count / points.length;
  const color = new Float32Array(g.attributes.position.count * 3);
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  const hues = [new THREE.Color(2.6, 1.3, 0.3), new THREE.Color(2.4, 0.3, 0.22), new THREE.Color(0.4, 2.2, 0.7)];
  const set = (t, still) => {
    for (let i = 0; i < points.length; i++) {
      const on = still || i === 0 ? 0.85 + (still ? 0.15 : 0.15 * Math.sin(t * 1.7)) : Math.sin(t * (2.3 + i * 1.9) + i * 2.1) > -0.1 ? 1 : 0.1;
      const c = hues[i % hues.length];
      for (let k = 0; k < n; k++) color.set([c.r * on, c.g * on, c.b * on], (i * n + k) * 3);
    }
    g.attributes.color.needsUpdate = true;
  };
  set(0, true);
  return { mesh, set };
}

export function droid(mats, { model = null } = {}) {
  const group = new THREE.Group();
  group.position.set(SOCKET.x, DECK, SOCKET.z);
  const R = 0.2;
  // the collar in the socket (most of it down in the deck), and the dome on it
  // (painted metal, pale: a mirror finish read as a black ball against the stars)
  const metal = new THREE.MeshStandardMaterial({ color: 0xd2d5da, roughness: 0.42, metalness: 0.3 });
  const collar = new THREE.Mesh(
    unify([
      new THREE.CylinderGeometry(R, R, 0.22, 32).translate(0, -0.03, 0),
      ...[0.0, 0.03, 0.06].map((y) => new THREE.TorusGeometry(R + 0.002, 0.005, 6, 32).rotateX(Math.PI / 2).translate(0, y, 0)),
    ]),
    metal,
  );
  group.add(collar);
  const dome = new THREE.Group();
  dome.position.y = 0.08;
  group.add(dome);
  dome.add(
    new THREE.Mesh(
      unify([
        new THREE.SphereGeometry(R, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2),
        // two raised bands round it and a cap on its crown
        new THREE.TorusGeometry(R * 0.93, 0.006, 6, 32).rotateX(Math.PI / 2).translate(0, R * 0.37, 0),
        new THREE.CylinderGeometry(R * 0.32, R * 0.36, 0.012, 24).translate(0, R * 0.985, 0),
      ]),
      metal,
    ),
  );
  // its dark parts: the band round the dome's foot, the eye's hood and lens, a stub of antenna
  const eyeAt = new THREE.Vector3(0, R * 0.5, -R * 0.86);
  const dark = unify([
    new THREE.CylinderGeometry(R + 0.003, R + 0.003, 0.022, 32, 1, true).translate(0, 0.011, 0),
    new THREE.CylinderGeometry(0.034, 0.04, 0.04, 16).rotateX(Math.PI / 2 - 0.5).translate(eyeAt.x, eyeAt.y, eyeAt.z),
    new THREE.CylinderGeometry(0.004, 0.006, 0.07, 8).translate(R * 0.4, R * 0.95, R * 0.3),
    new THREE.SphereGeometry(0.008, 8, 6).translate(R * 0.4, R * 0.95 + 0.036, R * 0.3),
  ]);
  dome.add(new THREE.Mesh(dark, mats.black));
  // a painted band round it, the one colour on it
  const band = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.97, R * 0.99, 0.03, 32, 1, true).translate(0, R * 0.2, 0), mats.red);
  dome.add(band);
  const lit = lamps([
    [eyeAt.clone().add(new THREE.Vector3(0, -0.008, -0.016)), 0.022],
    [new THREE.Vector3(0.09, R * 0.22, -R * 0.96), 0.008],
    [new THREE.Vector3(-0.1, R * 0.2, -R * 0.95), 0.008],
  ]);
  dome.add(lit.mesh);
  // Artoo, once he lands: in the stand-in's place
  let artoo = null;
  let gone = false;
  model
    ?.then((gltf) => {
      if (gone || !gltf) return;
      artoo = gltf.scene?.getObjectByName?.('Head') ? fitGameArtoo(gltf, { R, base: 0.08 }) : fitArtoo(gltf, { R, base: 0.08 });
      if (!artoo) return;
      group.add(artoo.group);
      collar.visible = false;
      dome.visible = false;
    })
    .catch(() => {});
  // the dome's turn: still, then a look round to somewhere new, now and then
  let aim = 0;
  let next = 2.5;
  return {
    group,
    artoo: () => Boolean(artoo),
    update(dt, t, reduced) {
      if (!reduced && t > next) {
        aim = (((t * 7.31) % 1) - 0.5) * 2.6 * (Math.sin(t * 1.3) > 0 ? 1 : 0.4);
        next = t + 2.2 + ((t * 3.7) % 3.5);
      }
      dome.rotation.y += (aim - dome.rotation.y) * Math.min(1, dt * 3);
      if (artoo) {
        artoo.dome.rotation.y = dome.rotation.y;
        artoo.dome.onTurn?.();
      }
      else lit.set(t, reduced);
    },
    dispose() {
      gone = true;
      for (const o of [collar, ...dome.children]) o.geometry.dispose();
      metal.dispose();
      lit.mesh.material.dispose();
      artoo?.dispose();
    },
  };
}

// a geometry's attributes as plain floats (the model's are quantized and
// normalized: moved or scaled as they are, they'd clip at ±1)
function floatCopy(src) {
  const g = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(src.attributes)) {
    const out = new Float32Array(a.count * a.itemSize);
    const get = [a.getX, a.getY, a.getZ, a.getW];
    for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = get[k].call(a, i);
    g.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
  }
  g.setIndex(src.index ? Array.from(src.index.array) : [...Array(src.attributes.position.count).keys()]);
  return g;
}

export function fitArtoo(gltf, { R = 0.2, base = 0.08, floor = -0.05, face = 0 } = {}) {
  const src = gltf?.scene?.getObjectByProperty('isMesh', true);
  if (!src?.geometry?.attributes?.position) return null;
  gltf.scene.updateMatrixWorld(true);
  const g = floatCopy(src.geometry).applyMatrix4(src.matrixWorld);
  g.computeBoundingBox();
  const { min, max } = g.boundingBox;
  const tall = max.y - min.y;
  const seam = min.y + tall * SEAM;
  // the dome's middle and its radius, from the ring just over its foot (front to
  // back: his legs stand out to his sides)
  const pos = g.attributes.position;
  let x0 = Infinity;
  let x1 = -Infinity;
  let z0 = Infinity;
  let z1 = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y < seam || y > seam + tall * 0.06) continue;
    x0 = Math.min(x0, pos.getX(i));
    x1 = Math.max(x1, pos.getX(i));
    z0 = Math.min(z0, pos.getZ(i));
    z1 = Math.max(z1, pos.getZ(i));
  }
  if (!(z1 > z0)) return null;
  const s = R / ((z1 - z0) / 2);
  g.translate(-(x0 + x1) / 2, -seam, -(z0 + z1) / 2);
  g.computeVertexNormals();
  // his triangles: the dome's (all of it over the seam), the body's (some of it
  // over `floor`, in the deck's frame), the rest left out of sight
  const idx = g.index.array;
  const low = (floor - base) / s;
  const domeIdx = [];
  const bodyIdx = [];
  for (let i = 0; i < idx.length; i += 3) {
    const ys = [pos.getY(idx[i]), pos.getY(idx[i + 1]), pos.getY(idx[i + 2])];
    if (Math.min(...ys) >= -1e-4) domeIdx.push(idx[i], idx[i + 1], idx[i + 2]);
    else if (Math.max(...ys) >= low) bodyIdx.push(idx[i], idx[i + 1], idx[i + 2]);
  }
  const part = (list) => {
    const p = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(g.attributes)) p.setAttribute(name, a);
    p.setIndex(list);
    return p;
  };
  // (lit by the cabin, as everything inside is: his own picture, not the model's unlit look)
  const mat = new THREE.MeshStandardMaterial({ map: [].concat(src.material)[0]?.map ?? null, roughness: 0.5, metalness: 0.15 });
  const group = new THREE.Group();
  group.position.y = base;
  group.scale.setScalar(s);
  group.rotation.y = face;
  const body = new THREE.Mesh(part(bodyIdx), mat);
  const dome = new THREE.Mesh(part(domeIdx), mat);
  group.add(body, dome);
  return {
    group,
    dome,
    dispose() {
      body.geometry.dispose();
      dome.geometry.dispose();
      g.dispose();
      // (his picture is the cache's: lib/three/gltfCache.js)
      mat.dispose();
    },
  };
}

// the game's astromech: his own skinned body, his head joint his dome's pivot
export function fitGameArtoo(gltf, { R = 0.2, base = 0.08, face = Math.PI } = {}) {
  if (!gltf?.scene) return null;
  const body = cloneSkinned(gltf.scene);
  body.getObjectByName('AITrajectory')?.quaternion.fromArray(AITRAJECTORY_TURN);
  body.updateMatrixWorld(true);
  const head = body.getObjectByName('Head');
  if (!head) return null;
  const seam = head.getWorldPosition(new THREE.Vector3()).y;
  // his dome's width: the points of him over the head joint, as he stands bound
  let x0 = Infinity;
  let x1 = -Infinity;
  const p = new THREE.Vector3();
  body.traverse((o) => {
    if (!o.isMesh) return;
    o.frustumCulled = false; // (skinned: his bounds are his bind pose's)
    const pos = o.geometry.attributes.position;
    // (a skinned point where his bones put it, then into the world)
    const at = o.isSkinnedMesh ? (i) => o.getVertexPosition(i, p) : (i) => p.fromBufferAttribute(pos, i);
    for (let i = 0; i < pos.count; i++) {
      at(i).applyMatrix4(o.matrixWorld);
      if (p.y < seam) continue;
      x0 = Math.min(x0, p.x);
      x1 = Math.max(x1, p.x);
    }
  });
  if (!(x1 > x0)) return null;
  const s = R / ((x1 - x0) / 2);
  const group = new THREE.Group();
  group.scale.setScalar(s);
  group.position.y = base - seam * s;
  group.rotation.y = face;
  group.add(body);
  // the dome's turn about the world's up, which is his head joint's own x
  const rest = head.quaternion.clone();
  const turn = new THREE.Quaternion();
  const X = new THREE.Vector3(1, 0, 0);
  const dome = new THREE.Object3D();
  dome.onTurn = () => head.quaternion.copy(rest).multiply(turn.setFromAxisAngle(X, dome.rotation.y));
  return {
    group,
    dome,
    // (his geometry and maps are the cache's: lib/three/gltfCache.js)
    dispose() {
      body.traverse((o) => o.skeleton?.dispose?.());
    },
  };
}
