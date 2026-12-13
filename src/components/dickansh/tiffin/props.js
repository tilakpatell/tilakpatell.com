// The Tiffin House's scanned things (Poly Haven's, CC0, cut down and
// compressed by scripts/tiffin-assets.mjs into `public/models/dickansh/tiffin/`):
// the ceiling fans turning, the red plastic chairs in place of the house's
// own, the steel shelves and the brass on them, the gas cylinders, the
// clock on the wall, the jugs, the chalkboard out front, a basket of bananas
// on the counter, lemons on the board by the sink, the tea set by the coffee.
// Each is fitted to its place by its own bounds (a model's size is whatever
// its scan's was), and on `low` only the fans and the chairs come.
//
// dressTiffin(house, { detail, renderer }) → Promise<{ update(dt), dispose }>
//   (house: ./house.js's)

import * as THREE from 'three';
import { loadGltf } from '../../../lib/three/gltf';
import { shadeMesh } from '../herokit';
import { FLOOR, SEATS, STATIONS, TIFFIN, WALL } from './plan';

const DIR = '/models/dickansh/tiffin';
const C = FLOOR + 3.7;
const FAN_SPIN = 2.2; // radians a second

// a copy of a model sized to `size` along `axis` ('y' its height, 'x' its width,
// 'max' its biggest side), stood with its base at nought and centred over it
function fitted(scene, size, axis = 'y') {
  const obj = scene.clone(true);
  const box = new THREE.Box3().setFromObject(obj);
  const s = box.getSize(new THREE.Vector3());
  const along = axis === 'max' ? Math.max(s.x, s.y, s.z) : s[axis];
  const k = along > 0 ? size / along : 1;
  obj.scale.multiplyScalar(k);
  const c = box.getCenter(new THREE.Vector3());
  const wrap = new THREE.Group();
  obj.position.set(-c.x * k, -box.min.y * k, -c.z * k);
  wrap.add(obj);
  return wrap;
}

export async function dressTiffin(house, { detail = 'high', renderer = null } = {}) {
  const low = detail === 'low';
  const group = new THREE.Group();
  group.name = 'tiffin-props';
  house.group.add(group);
  const get = (name) => loadGltf(`${DIR}/${name}.glb`, { renderer }).then((g) => g?.scene ?? null);
  const fans = [];
  const put = (model, size, axis, [x, y, z], ry = 0) => {
    if (!model) return null;
    const o = fitted(model, size, axis);
    o.position.set(x, y, z);
    o.rotation.y = ry;
    group.add(o);
    return o;
  };
  // (on `low` the chair's and the fan's lighter copies, scripts/dickansh-lods.mjs: thirty-two chairs at 1,200
  // triangles, not 3,356, and four fans at 3,000, not 8,000)
  const [fan, chair] = await Promise.all([get(low ? 'lod/fan' : 'fan'), get(low ? 'lod/chair' : 'chair')]);
  for (const a of house.anchors.fans) {
    const f = put(fan, 1.3, 'max', [a.position.x, 0, a.position.z]);
    if (!f) continue;
    // (hung from the ceiling: its top at the ceiling)
    const h = new THREE.Box3().setFromObject(f).getSize(new THREE.Vector3()).y;
    f.position.y = C - h;
    fans.push(f);
  }
  let plastic = null;
  if (chair) {
    house.anchors.fallback.forEach((m) => (m.visible = false));
    // (the scan's chair is white; a tiffin centre's are red, moulded: its maps kept, its colour
    // red, a thin gloss over the plastic as a moulded chair's has)
    chair.traverse((o) => {
      if (!o.isMesh || plastic) return;
      const m = o.material;
      plastic = new THREE.MeshPhysicalMaterial({ color: 0xb8222c, map: m.map, normalMap: m.normalMap, roughnessMap: m.roughnessMap, roughness: 0.85, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.35, sheen: 0.2, sheenRoughness: 0.6, sheenColor: new THREE.Color(0xff8a8a) });
    });
    // (a table's four chairs one instanced draw a mesh of the chair's, each table's culled on its own: as
    // a mesh each they were 32 draws, a tenth of the house's from the court; as one draw for the hall
    // it was drawn whole from the kitchen. Nothing moves a chair, so their places are set once)
    const one = fitted(chair, 0.82, 'y');
    one.updateMatrixWorld(true);
    const places = house.anchors.chairs.children;
    house.anchors.chairs.updateMatrixWorld(true);
    TIFFIN.tables.forEach((_, table) => {
      const mine = places.filter((g, i) => SEATS[i]?.table === table);
      one.traverse((o) => {
        if (!o.isMesh || !mine.length) return;
        const im = new THREE.InstancedMesh(o.geometry, plastic ?? o.material, mine.length);
        mine.forEach((g, i) => im.setMatrixAt(i, new THREE.Matrix4().multiplyMatrices(g.matrixWorld, o.matrixWorld)));
        im.computeBoundingSphere();
        im.name = 'tiffin-chairs';
        group.add(im);
      });
    });
  }
  // the soft dark under each thing stood on the floor (one instanced draw; the chairs' are the house's)
  const shades = [];
  const shadeUnder = (o, grow = 1.25) => {
    if (!o) return;
    o.updateWorldMatrix(true, true);
    const b = new THREE.Box3().setFromObject(o);
    const s = b.getSize(new THREE.Vector3());
    shades.push([(b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2, s.x * grow, s.z * grow]);
  };
  if (!low) {
    const names = ['shelves', 'cylinder', 'brasspot', 'brasspot2', 'brasspan', 'enamelpot', 'steeljug', 'jug', 'clock', 'crate', 'basket', 'chalkboard', 'bananas', 'lemon', 'board', 'teaset', 'ricesack', 'onions', 'tomatoes'];
    const m = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await get(n)])));
    const t = WALL / 2;
    const [sx0, sx1, sz0, sz1] = TIFFIN.shelves;
    const shelf = put(m.shelves, 1.9, 'y', [(sx0 + sx1) / 2, FLOOR, (sz0 + sz1) / 2]);
    if (shelf) {
      shadeUnder(shelf, 1.1);
      // (its long side along the wall)
      const s = new THREE.Box3().setFromObject(shelf).getSize(new THREE.Vector3());
      if (s.z > s.x) shelf.rotation.y = Math.PI / 2;
      const top = FLOOR + 1.9;
      put(m.brasspot, 0.3, 'y', [sx0 + 0.35, top, (sz0 + sz1) / 2]);
      put(m.brasspot2, 0.28, 'y', [sx0 + 0.85, top, (sz0 + sz1) / 2]);
      put(m.enamelpot, 0.25, 'y', [sx0 + 1.35, top, (sz0 + sz1) / 2]);
      put(m.brasspan, 0.42, 'max', [sx0 + 0.6, FLOOR + 1.25, (sz0 + sz1) / 2]);
      put(m.steeljug, 0.25, 'y', [sx0 + 1.2, FLOOR + 1.25, (sz0 + sz1) / 2]);
    }
    // the steel shelf on the kitchen's side of the wall between, past the pass (./kitchen.js): its big
    // pots, an enamel one and two of brass, and a brass lota at its end, where they were cylinders
    {
      const x = TIFFIN.partition + WALL / 2 + 0.2;
      const y = FLOOR + 1.62;
      const [s0, s1] = [TIFFIN.pass[1] + 0.6, TIFFIN.swing[0] - 0.5];
      put(m.enamelpot, 0.3, 'y', [x, y, s0 + 0.35], 0.6);
      put(m.brasspot, 0.32, 'y', [x, y, s0 + 0.95], 2.1);
      put(m.brasspan, 0.4, 'max', [x, y, s0 + 1.6], 1.2);
      put(m.brasspot2, 0.2, 'y', [x, y, s1 - 0.4]);
    }
    for (const [x, z] of TIFFIN.cylinders) shadeUnder(put(m.cylinder, 0.85, 'y', [x, FLOOR, z], Math.random() * 6));
    put(m.clock, 0.45, 'max', [29.6, FLOOR + 2.95, TIFFIN.box[3] - t - 0.05], Math.PI);
    const [cx0, cx1, cz0] = TIFFIN.counter;
    put(m.basket, 0.32, 'max', [cx0 + 0.3, FLOOR + 1.06, cz0 + 0.4]);
    put(m.bananas, 0.3, 'max', [cx0 + 0.3, FLOOR + 1.16, cz0 + 0.4]);
    put(m.jug, 0.3, 'y', [cx1 - 1.35, FLOOR + 1.06, cz0 + 0.45]);
    put(m.chalkboard, 1.25, 'y', [TIFFIN.front - 1.3, 0.04, TIFFIN.door[0] - 1.9], -Math.PI / 2);
    put(m.crate, 0.45, 'max', [TIFFIN.cart[0] + 0.2, 0.04, TIFFIN.cart[1] - 1.5]);
    const [kx0, , kz0] = TIFFIN.sink;
    const board = put(m.board, 0.4, 'max', [kx0 + 0.3, FLOOR + 0.9, kz0 + 0.3], 0.4);
    if (board) for (let i = 0; i < 3; i++) put(m.lemon, 0.065, 'max', [kx0 + 0.24 + i * 0.07, FLOOR + 0.93, kz0 + 0.28 + (i % 2) * 0.05]);
    // the dry store (TIFFIN.store): two crates heaped with onions and tomatoes, each heap crowning a
    // little over its crate's rim, then three sacks of rice and dal (on `low`, ./house.js's shapes)
    const [x0, x1, z0] = TIFFIN.store;
    const x = (x0 + x1) / 2;
    for (const [i, heap] of [m.onions, m.tomatoes].entries()) {
      const z = z0 + 0.25 + i * 0.48;
      const crate = put(m.crate, 0.41, 'max', [x, FLOOR, z], Math.PI / 2);
      shadeUnder(crate);
      const h = crate ? new THREE.Box3().setFromObject(crate).getSize(new THREE.Vector3()).y : 0.26;
      put(heap, 0.4, 'max', [x, FLOOR + h - 0.08, z], Math.PI / 2);
    }
    for (let i = 0; i < 3; i++) shadeUnder(put(m.ricesack, 0.75, 'y', [x, FLOOR, z0 + 1.35 + i * 0.6], Math.PI / 2 + (i - 1) * 0.35));
    const cf = STATIONS.coffee.box;
    put(m.teaset, 0.35, 'max', [cf[1] - 0.3, FLOOR + 0.92, (cf[2] + cf[3]) / 2]);
  }
  let shadeIm = null;
  if (shades.length) {
    shadeIm = shadeMesh(shades.length);
    const m4 = new THREE.Matrix4();
    shades.forEach(([x, z, w, d], i) => shadeIm.setMatrixAt(i, m4.compose(new THREE.Vector3(x, FLOOR + 0.006, z), new THREE.Quaternion(), new THREE.Vector3(w, 1, d))));
    // (the shelves stand in the house's group, whose frame is the world's)
    group.add(shadeIm);
  }
  return {
    update(dt) {
      // (a gentle turn: at 7 a second each blade jumped 13° a frame at 30 frames a second and the pixels
      // under it flipped blade, ceiling, blade, a strobe; at 2.2 its edges glide, 2° a frame at 60)
      for (const f of fans) f.rotation.y += dt * FAN_SPIN;
    },
    dispose() {
      group.removeFromParent();
      plastic?.dispose();
      if (shadeIm) {
        shadeIm.geometry.dispose();
        shadeIm.material.alphaMap?.dispose();
        shadeIm.material.dispose();
        shadeIm.dispose();
      }
      // (the models' geometry and textures are the shared cache's: ../../../lib/three/gltf.js)
    },
  };
}
