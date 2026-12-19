// The Star Destroyer's deck, drawn from the corridor kit (destroyer.js says
// what stands where; docs/assets/venator-corridor.md the kit). One file, the
// set as its author laid it out: every piece is taken where it stands,
// turned onto the deck (KIT_TO_DECK), and the rooms the set has no pieces
// for are stood from copies of them (COPIES). What stands still is baked
// into one mesh a material a room. Its fittings are a separate batch under
// the same room, so only the rooms the stream shows are drawn (src/lib/rooms/stream.js), as a station's are. A door's
// leaves are the kit's own, each a mesh that slides.
//
// Nothing here is painted over: the kit's materials are used as they came,
// with their colour, normal, roughness and metal maps and the wall lights'
// own emissive map. The light is ../places/homeLamps.js's pool on
// destroyer.js's rows, and what the walls give back (shipDock.js).
//
// It answers the dock as insideScene.js's inside does:
//   createShipInside(layout, { tier, load?, forget? }) → {
//     root, lift          the deck, and the turbolift's car for the ride (each shown by the dock)
//     pieces: { pad }     where you step out, and back in
//     kit: { items }      (nothing to trade aboard: no stalls)
//     ready               a promise: the kit in and stood, or given up (the deck stays empty: the dock fails the ride)
//     ao                  after ready, a promise for the worker's contact shading
//     solids              what the walker goes round: door jambs, wall panels and the room's furniture
//     stream(here, open)  draws the rooms in sight of `here`
//     shows(room) → bool
//     doors(state)        slides the leaves to the rooms library's door state (a leaf already there is left)
//     liftAt(dt, lamps, dir)  the ride: the shaft's lights going by the car's door, dir +1 down, −1 up
//     counts() → { rooms, draws, triangles }   what was baked, for the checks
//     deck() → { meshes, material, y }         the deck planes, for the mirror (floorMirror.js)
//     dispose() }
//   bake(geometry, matrix) → a geometry of plain floats in the deck's own frame (the kit's are quantised)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { forgetGLTF, loadGLTF } from '../../../lib/three/gltfCache';
import { plan } from '../../../lib/rooms/stream';
import { bakeStationAO, withAO } from '../stationFinish';
import { furnish } from './compartments';
import { junctionSigns } from './compartmentDisplays';
import { COMPARTMENTS, COPIED, COPIES, DECK, FLOORS, H, KIT, KIT_TO_DECK, LEAF, LEAVES, SOLIDS, POLISH, roomOfKit } from './destroyer';

const nameOf = (o) => o.name.replace(/_Venator.*$/, '');
const FLOOR = /^pPlane/;
const OCCLUDE = 0.7; // metres a corner's occlusion reaches: a panel's recess, a wall's foot, the roof's bars
const MAIN = ['aft', 'mid', 'cross', 'fore']; // (the set's long deck plane runs under all four)

// a kit geometry as plain floats, moved by `matrix`: the kit's attributes are quantised (KHR_mesh_quantization),
// which neither merge nor take a matrix; a mirrored piece (the set mirrors its walls) has its faces turned back
export function bake(geometry, matrix) {
  const g = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'tangent', 'uv']) {
    const a = geometry.attributes[name];
    if (!a) continue;
    const out = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent(i, k);
    g.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
  }
  const n = geometry.attributes.position.count;
  const index = geometry.index ? Uint32Array.from(geometry.index.array) : Uint32Array.from({ length: n }, (_, i) => i);
  if (matrix.determinant() < 0) {
    for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
    const t = g.attributes.tangent;
    if (t) for (let i = 0; i < t.count; i++) t.array[i * 4 + 3] *= -1;
  }
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.applyMatrix4(matrix);
  return g;
}

const quarter = (turn) => new THREE.Matrix4().makeRotationY((turn * Math.PI) / 2);
const moved = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);

export function createShipInside(layout, { tier = 'high', load = loadGLTF, forget = forgetGLTF } = {}) {
  const root = new THREE.Group();
  root.name = 'ship-inside';
  root.visible = false;
  const lift = new THREE.Group();
  lift.name = 'ship-turbolift';
  lift.visible = false;
  const own = []; // (geometries made here, freed at dispose; the materials and maps are the kit's, freed with it)
  const keep = (x) => (own.push(x), x);
  const rooms = new Map(DECK.rooms.map((r) => [r.id, new THREE.Group()]));
  for (const [id, g] of rooms) (g.name = `ship-room-${id}`), root.add(g);
  const leaves = []; // { mesh, door, base: Matrix4, travel: Vector3 }
  const pad = DECK.starts.rebel;
  const counts = { rooms: 0, draws: 0, triangles: 0 };
  let ao = Promise.resolve(null);
  const decks = []; // (the deck planes' meshes, and their material: floorMirror.js's)
  let deckMaterial = null;
  let deckY = 0;
  let shown = null;
  let shownAt = -1;
  const roomIds = [...layout.rooms.keys()];
  const doorIds = [...layout.doors.keys()];
  const shows = (id) => !shown || shown.has(id);
  const show = () => {
    for (const [id, g] of rooms) g.visible = shows(id);
    for (const l of leaves) l.mesh.visible = shows(l.a) || shows(l.b);
  };
  // the ride's light: the shaft's lamps going by the car's door, a real light on the car and whoever rides
  const passing = new THREE.PointLight('#dfe9ff', 0, 9, 1.6);
  passing.name = 'ship-turbolift-passing';
  const steady = new THREE.PointLight('#dfe9ff', 22, 8, 1.8);
  steady.position.set(0, H - 0.45, -0.4);
  lift.add(passing, steady);
  let rideT = 0;

  const toDeck = new THREE.Matrix4().makeRotationY(KIT_TO_DECK.yaw).setPosition(KIT_TO_DECK.x, KIT_TO_DECK.y, KIT_TO_DECK.z);
  const build = (gltf) => {
    gltf.scene.updateMatrixWorld(true);
    const box = new THREE.Box3();
    const mid = new THREE.Vector3();
    const pieces = []; // every mesh of the set: { name, mesh, matrix (onto the deck), at (its middle there) }
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      const matrix = new THREE.Matrix4().multiplyMatrices(toDeck, o.matrixWorld);
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      box.copy(o.geometry.boundingBox).applyMatrix4(matrix).getCenter(mid);
      pieces.push({ name: nameOf(o), mesh: o, matrix, at: mid.clone() });
    });
    const byName = new Map(pieces.map((p) => [p.name, p]));
    const moving = new Map(Object.entries(LEAVES).flatMap(([door, l]) => l.leaves.map((n) => [n, door])));
    const still = new Map(); // room → material → [geometry]
    const put = (roomId, material, geometry) => {
      if (!still.has(roomId)) still.set(roomId, new Map());
      const m = still.get(roomId);
      if (!m.has(material)) m.set(material, []);
      m.get(material).push(geometry);
    };
    let floorUv = null; // (the deck plane's picture as a function of where it lies: the new decks keep its tiles' size and line)
    for (const p of pieces) {
      if (moving.has(p.name)) continue;
      const g = bake(p.mesh.geometry, p.matrix);
      if (FLOOR.test(p.name)) {
        if (!floorUv) floorUv = uvOf(g);
        // (the long plane lies under the main passage's four rooms: drawn while any of them is)
        put(p.name === 'pPlane28' ? 'main' : 'spur', p.mesh.material, g);
        continue;
      }
      put(roomOfKit(p.at.x, p.at.z), p.mesh.material, g);
    }
    for (const c of COPIES) {
      if (c.region) {
        const about = moved(c.about[0], 0, c.about[1]).multiply(quarter(c.turn)).multiply(moved(-c.about[0], 0, -c.about[1]));
        const to = moved(c.move[0], 0, c.move[1]).multiply(about);
        for (const p of pieces) {
          if (!COPIED.test(p.name) || p.at.x < c.region.x0 || p.at.x > c.region.x1 || p.at.z < c.region.z0 || p.at.z > c.region.z1) continue;
          put(c.room, p.mesh.material, bake(p.mesh.geometry, new THREE.Matrix4().multiplyMatrices(to, p.matrix)));
        }
      } else {
        const p = byName.get(c.from);
        if (!p) continue;
        const to = moved(c.at[0], 0, c.at[1]).multiply(quarter(c.turn)).multiply(moved(-p.at.x, 0, -p.at.z));
        put(c.room, p.mesh.material, bake(p.mesh.geometry, new THREE.Matrix4().multiplyMatrices(to, p.matrix)));
      }
    }
    // the decks the set has no plane for: the kit's own deck material, its tiles carried on
    const deckMat = byName.get('pPlane28')?.mesh.material ?? null;
    if (deckMat) deckMat.roughness = POLISH;
    deckMaterial = deckMat;
    deckY = floorUv?.y ?? 0;
    if (deckMat && floorUv) for (const f of FLOORS) put(f.room, deckMat, floorOf(f, floorUv));

    const main = new THREE.Group();
    main.name = 'ship-room-main-deck';
    root.add(main);
    rooms.set('main', main);
    for (const [roomId, mats] of still) {
      const group = rooms.get(roomId) ?? rooms.get('mid');
      for (const [material, list] of mats) {
        // (one mesh a material; pieces whose attributes differ, which the merge refuses, each their own)
        const one = list.length > 1 ? mergeGeometries(list, false) : list[0];
        if (one && list.length > 1) for (const x of list) x.dispose();
        for (const g of one ? [one] : list) {
          // (what a corner keeps from the light, baked into it once the deck stands: stationFinish.js's, read by the
          // finish the house look teaches its material, lib/three/light/finish.js)
          withAO(g);
          const mesh = new THREE.Mesh(keep(g), material);
          if (material === deckMat) decks.push(mesh);
          mesh.name = `ship-${roomId}-${material.name}`;
          mesh.matrixAutoUpdate = false;
          mesh.receiveShadow = true;
          mesh.castShadow = true;
          group.add(mesh);
        }
      }
      if (roomId !== 'main') counts.rooms++;
    }
    if (deckMat) {
      const kit = { panels: byName.get('WallPanel6')?.mesh.material };
      own.push(...junctionSigns(rooms.get('cross'), layout.doors));
      for (const r of COMPARTMENTS) own.push(...furnish(r, rooms.get(r.id), kit, rooms.get(r.passage)));
    }
    // a door's leaves: the kit's own, each its own mesh. A bulkhead's stand in the set drawn back or shut: put shut
    // (LEAF.shut from the doorway's middle, on the side it stands) and slid from there
    for (const [name, doorId] of moving) {
      const p = byName.get(name);
      const d = layout.doors.get(doorId);
      const say = LEAVES[doorId];
      if (!p || !d) continue;
      const base = p.matrix.clone();
      const travel = new THREE.Vector3();
      if (say.axis === 'y') {
        travel.y = H; // the panel stands shut already, centred on the doorway
      } else {
        const from = p.at[say.axis] - d[say.axis];
        const sign = Math.sign(from) || 1;
        const shift = new THREE.Vector3();
        shift[say.axis] = sign * LEAF.shut - from;
        base.premultiply(moved(shift.x, 0, shift.z));
        travel[say.axis] = sign * LEAF.slide;
      }
      const mesh = new THREE.Mesh(p.mesh.geometry, p.mesh.material);
      mesh.name = `ship-leaf-${doorId}-${name}`;
      mesh.matrixAutoUpdate = false;
      mesh.matrix.copy(base);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      root.add(mesh);
      leaves.push({ mesh, door: doorId, a: d.a, b: d.b, base, travel });
    }
    // Count the actual rooms, their fittings and the moving leaves once.
    root.traverse((m) => {
      if (!m.isMesh) return;
      counts.draws++;
      counts.triangles += (m.geometry.index ?? m.geometry.attributes.position).count / 3;
    });
    // the turbolift's car: the lobby's own walls and roof again, shut in by its end wall on both sides, about its own middle
    const lobby = rooms.get('lift');
    const r = layout.rooms.get('lift');
    const car = new THREE.Group();
    car.name = 'ship-turbolift-car';
    // (the car's deck in a material of its own: the lobby's reads the deck's mirror, which is not taken in the car)
    const carDeck = deckMat ? keep(deckMat.clone()) : null;
    for (const m of lobby.children) car.add(new THREE.Mesh(m.geometry, m.material === deckMat ? carDeck : m.material));
    car.position.set(-r.x, 0, -r.z);
    lift.add(car);
    const cap = byName.get('LargeDoor_End1');
    if (cap) {
      const to = moved(0, 0, -r.d / 2 - 0.13).multiply(moved(-cap.at.x, 0, -cap.at.z));
      const shutIn = new THREE.Mesh(keep(bake(cap.mesh.geometry, new THREE.Matrix4().multiplyMatrices(to, cap.matrix))), cap.mesh.material);
      shutIn.name = 'ship-turbolift-shut';
      lift.add(shutIn);
    }
    passing.position.set(0, 1.2, r.d / 2 - 0.4);
    // what is behind a gap between two pieces: the ship's own dark, never the map's sky. One shell round the deck,
    // seen from inside, a hand's breadth past the furthest wall
    const all = new THREE.Box3();
    for (const rm of DECK.rooms) all.expandByPoint(new THREE.Vector3(rm.x - rm.w / 2, -0.4, rm.z - rm.d / 2)).expandByPoint(new THREE.Vector3(rm.x + rm.w / 2, H + 0.9, rm.z + rm.d / 2));
    all.expandByScalar(1.2);
    const size = all.getSize(new THREE.Vector3());
    const hull = new THREE.Mesh(keep(new THREE.BoxGeometry(size.x, size.y, size.z)), keep(new THREE.MeshStandardMaterial({ color: '#07080a', roughness: 1, metalness: 0, side: THREE.BackSide, envMapIntensity: 0 })));
    hull.name = 'ship-hull-dark';
    hull.position.copy(all.getCenter(new THREE.Vector3()));
    root.add(hull);
    show();
  };

  const ready = Promise.resolve(load(KIT))
    .then((gltf) => {
      if (!gltf?.scene) throw new Error('the corridor kit did not load');
      if (root.userData.gone) return;
      build(gltf);
      // (off the page's thread; the deck stands open till it is in. Every level: the lowest bakes as Mid does)
      ao = bakeStationAO(root, { tier: tier === 'low' ? 'mid' : tier, reach: OCCLUDE }).catch(() => null);
    });

  const m4 = new THREE.Matrix4();
  return {
    root,
    lift,
    pieces: { pad: { x: pad.x, z: pad.z, yaw: pad.yaw } },
    kit: { items: [] },
    ready,
    get ao() { return ao; },
    solids: SOLIDS.map((l) => ({ ...l })),
    attach(roomId, obj) {
      const target = rooms.get(roomId) ?? root;
      if (obj) target.add(obj);
      return target;
    },
    stream(here, open) {
      const at = roomIds.indexOf(here);
      if (at < 0) return;
      let sig = at;
      for (let i = 0; i < doorIds.length; i++) sig = sig * 2 + (open(doorIds[i]) ? 1 : 0);
      if (sig === shownAt) return;
      shownAt = sig;
      shown = new Set(plan(layout, here, open).show);
      if (MAIN.some((id) => shown.has(id))) shown.add('main');
      show();
    },
    shows,
    doors(state) {
      for (const l of leaves) {
        const open = state?.[l.door]?.open ?? 0;
        // (a leaf where it stood is left: its matrix, and the world's under it, are as they were)
        if (open === l.lastOpen) continue;
        l.lastOpen = open;
        const { x, y, z } = l.travel;
        l.mesh.matrix.copy(m4.makeTranslation(open * x, open * y, open * z).multiply(l.base));
        l.mesh.matrixWorldNeedsUpdate = true;
      }
    },
    liftAt(dt, lamps, dir = 1) {
      rideT += dt;
      // (a lamp of the shaft a deck, three decks a second: up past the door going down, down past it going up)
      const k = (rideT * 3) % 1;
      passing.position.y = dir > 0 ? -0.6 + k * (H + 1.2) : H + 0.6 - k * (H + 1.2);
      passing.intensity = lamps?.round == null ? 14 * Math.sin(Math.PI * k) : 3;
    },
    counts: () => ({ ...counts }),
    // (the deck planes, their material and their height: floorMirror.js's)
    deck: () => ({ meshes: decks.slice(), material: deckMaterial, y: deckY }),
    dispose() {
      root.userData.gone = true;
      root.removeFromParent();
      lift.removeFromParent();
      for (const x of own) x.dispose?.();
      forget(KIT);
    },
  };
}

// the deck plane's picture as an affine function of where it lies: uv = [a·x + b·z + c, d·x + e·z + f], from three of its corners
function uvOf(g) {
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  if (!uv || p.count < 3) return null;
  // (three corners not on one line: the first, and the two furthest from it and from each other)
  const P = (i) => [p.getX(i), p.getZ(i), uv.getX(i), uv.getY(i)];
  const a = P(0);
  let b = a;
  let c = a;
  let best = 0;
  for (let i = 1; i < p.count; i++) for (let j = i + 1; j < p.count; j++) {
    const q = P(i);
    const r = P(j);
    const area = Math.abs((q[0] - a[0]) * (r[1] - a[1]) - (r[0] - a[0]) * (q[1] - a[1]));
    if (area > best) (best = area), (b = q), (c = r);
  }
  if (!(best > 1e-6)) return null;
  const det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
  const solve = (k) => {
    const ux = ((b[k] - a[k]) * (c[1] - a[1]) - (c[k] - a[k]) * (b[1] - a[1])) / det;
    const uz = ((c[k] - a[k]) * (b[0] - a[0]) - (b[k] - a[k]) * (c[0] - a[0])) / det;
    return [ux, uz, a[k] - ux * a[0] - uz * a[1]];
  };
  return { u: solve(2), v: solve(3), y: p.getY(0) };
}

// The short falloff of a fitting's contact shadow needs samples across the
// floor. A single quad has no sample under the furniture. Keep the lobby's
// plain deck and space the fitted rooms' vertices at most 10 cm apart.
function floorOf(f, uvw) {
  const width = f.x1 - f.x0, depth = f.z1 - f.z0;
  const steps = (length) => f.room === 'lift' ? 1 : Math.ceil(length / 0.1);
  const g = new THREE.PlaneGeometry(width, depth, steps(width), steps(depth));
  g.rotateX(-Math.PI / 2).translate(f.x0 + width / 2, uvw.y, f.z0 + depth / 2);
  const { position, uv } = g.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), z = position.getZ(i);
    uv.setXY(i, uvw.u[0] * x + uvw.u[1] * z + uvw.u[2], uvw.v[0] * x + uvw.v[1] * z + uvw.v[2]);
  }
  g.computeTangents();
  return g;
}
