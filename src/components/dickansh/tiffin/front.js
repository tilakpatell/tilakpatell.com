// The Tiffin House's front, as a tiffin centre's on a street is: under its
// lit board, a corrugated tin sunshade the length of the front on steel
// brackets, its painted fascia along the lip and two tube lights on the wall
// under it; the rolled-up steel shutter's box over the doors and its guides
// down either side; a banana plant tied to each side of the doors, as they
// are for a festival (the gate's Meshy model, `public/models/dickansh/gate/`);
// the house's own tiffin cart on the forecourt (the gate's too); a split AC's
// outdoor unit on the wall (the city kit's, Quaternius, CC0); the step at
// the doors in Kota stone over the plinth's granite nosing; and the kolam on
// the forecourt's paving before it. The shapes made here are what no pack has
// (a sunshade over a shop, a shutter's box, a step), each built to its real
// sizes; the corrugations, the paving and the step wear the Poly Haven scans
// in `public/dickansh/tex/` (`tin`, `slab`).
//
// What's loaded is its own group, `tiffin-front`, put out of sight while
// you're walled in indoors (./run.js, ./walled.js), so the hall and the
// stations draw no more than they did.
//
// buildFront(group, { detail, renderer, small, steel, tube, house, batten }) → { group, ready, light, dispose }
//   (its own kit, built into its own group; steel, tube and batten the house's
//   materials, and the tube lights put in the house's kit, `house`, with its
//   own; light: the front's lamp, mid and up, or null). On `low` the AC unit
//   isn't hung and the step is plain stone: the court's view of the house
//   draws no more than it did.

import * as THREE from 'three';
import { loadGltf } from '../../../lib/three/gltf';
import { createKit } from '../herokit';
import { FLOOR, TIFFIN, WALL } from './plan';
import { scanInto, tiledBox } from './scans';

const F = FLOOR;
const t = WALL / 2;
const [X0, , Z0, Z1] = TIFFIN.box;
const [D0, D1] = TIFFIN.door;
const ZC = (D0 + D1) / 2;
const FACE = X0 - t; // (the front wall's outside face)
// the sunshade: its sheet at the wall and at its lip, how far out it reaches
// (its fascia's foot at 3.07 m, clear of the camera that follows you on foot at about 2.75 m: lower,
// the camera ran through the fascia as you walked out and the screen went red)
export const SHADE = {
  at: F + 3.14,
  lip: F + 2.92,
  out: 1.45,
  z0: Z0 - 0.25,
  z1: Z1 + 0.25,
};
// the gate's Meshy props: their lighter copies on low and mid, as the gate loads them (../gateway.js LO)
const GATE = '/models/dickansh/gate';

// a corrugated sheet: `out` metres from the wall down to its lip, from z0 to
// z1, its ridges `pitch` apart running down the slope; UVs in metres over the
// tin scan's 1.8 m, its ridges along the picture's v
function corrugated({ out, z0, z1, at, lip, pitch = 0.152, depth = 0.018 }) {
  const seg = Math.round((z1 - z0) / (pitch / 4));
  const pos = [];
  const uv = [];
  const idx = [];
  for (let i = 0; i <= seg; i++) {
    const z = z0 + ((z1 - z0) * i) / seg;
    const h = depth * Math.sin((2 * Math.PI * (z - z0)) / pitch);
    pos.push(FACE, at + h, z, FACE - out, lip + h, z);
    uv.push(z / 1.8, 0, z / 1.8, out / 1.8);
    if (i < seg) {
      const a = i * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// a copy of a model fitted to `size` along its biggest side, stood on its base, centred
function fitted(scene, size) {
  const obj = scene.clone(true);
  const box = new THREE.Box3().setFromObject(obj);
  const s = box.getSize(new THREE.Vector3());
  const k = size / Math.max(s.x, s.y, s.z);
  obj.scale.multiplyScalar(k);
  const c = box.getCenter(new THREE.Vector3());
  obj.position.set(-c.x * k, -box.min.y * k, -c.z * k);
  const wrap = new THREE.Group();
  wrap.add(obj);
  return wrap;
}

export function buildFront(group, { detail = 'high', renderer = null, small = false, steel, tube, house, batten }) {
  const low = detail === 'low';
  const front = new THREE.Group();
  front.name = 'tiffin-front';
  group.add(front);
  let gone = false;
  const k = createKit({ bead: low ? 0 : 1, few: low, coarse: low });
  const lay = (mat, set, o = {}) => scanInto(k.live(mat), set, { small, renderer, ...o });
  const boxAt = (mat, [x0, x1, z0, z1], y0, y1, tile = 1) =>
    k.addGeo(tiledBox(x1 - x0, y1 - y0, z1 - z0, tile), mat, {
      p: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
    });

  // ---- the sunshade: corrugated tin, painted and weathered, on steel brackets ----
  const tin = k.mat('tf-tin', {
    color: 0xffffff,
    roughness: 1,
    metalness: 0.35,
    side: THREE.DoubleSide,
  });
  const tinReady = lay(tin, 'tin', { normal: true });
  k.addGeo(corrugated(SHADE), tin);
  // (its fascia along the lip, the house's maroon, and the angle that carries the sheet's edge)
  const fascia = k.mat('tf-fascia', { color: 0x7c1420, roughness: 0.6 });
  boxAt(fascia, [FACE - SHADE.out - 0.035, FACE - SHADE.out + 0.005, SHADE.z0, SHADE.z1], SHADE.lip - 0.2, SHADE.lip + 0.03, 1);
  boxAt(steel, [FACE - SHADE.out + 0.005, FACE - SHADE.out + 0.045, SHADE.z0, SHADE.z1], SHADE.lip - 0.05, SHADE.lip - 0.01, 1);
  // (the brackets: a strut from low on the wall up to the lip, every three metres or so)
  const b0 = new THREE.Vector2(FACE, SHADE.at - 0.75);
  const b1 = new THREE.Vector2(FACE - SHADE.out + 0.06, SHADE.lip - 0.03);
  const len = b0.distanceTo(b1);
  const ang = Math.atan2(b1.x - b0.x, b1.y - b0.y);
  const n = 7;
  for (let i = 0; i < n; i++) {
    const z = SHADE.z0 + 0.35 + ((SHADE.z1 - SHADE.z0 - 0.7) * i) / (n - 1);
    if (z > D0 - 0.4 && z < D1 + 0.4) continue; // (none in front of the doors)
    k.add('box', steel, {
      p: [(b0.x + b1.x) / 2, (b0.y + b1.y) / 2, z],
      r: [0, 0, -ang],
      s: [0.035, len, 0.035],
    });
    k.add('box', steel, {
      p: [FACE - (SHADE.out - 0.06) / 2, SHADE.lip + (SHADE.at - SHADE.lip) / 2 - 0.04, z],
      r: [0, 0, Math.atan2(SHADE.at - SHADE.lip, SHADE.out)],
      s: [SHADE.out, 0.03, 0.035],
    });
    boxAt(steel, [FACE - 0.012, FACE, z - 0.06, z + 0.06], SHADE.at - 0.82, SHADE.at - 0.68, 1);
  }
  // two tube lights on the wall under it, over the windows, their battens screwed to the plaster
  for (const [z0, z1] of TIFFIN.windows) {
    const z = (z0 + z1) / 2;
    house.addGeo(tiledBox(0.05, 0.06, 1.28), batten, {
      p: [FACE - 0.025, SHADE.at - 0.23, z],
    });
    house.add('cyl', tube, {
      p: [FACE - 0.06, SHADE.at - 0.26, z],
      r: [Math.PI / 2, 0, 0],
      s: [0.026, 1.2, 0.026],
    });
  }

  // ---- the shutter: rolled up in its box over the doors, its guides down either side ----
  // (in the sunshade's own tin: one draw between them)
  boxAt(tin, [FACE - 0.34, FACE, D0 - 0.2, D1 + 0.2], F + 2.44, SHADE.at - 0.06, 0.9);
  for (const z of [D0 - 0.12, D1 + 0.12]) boxAt(steel, [FACE - 0.09, FACE, z - 0.04, z + 0.04], F, F + 2.44, 1);
  // (its bottom slat peeping under the box, with the pull handle a shutter is hauled down by)
  boxAt(steel, [FACE - 0.1, FACE - 0.03, D0 - 0.1, D1 + 0.1], F + 2.4, F + 2.44, 1);
  for (const z of [ZC - 0.5, ZC + 0.5])
    k.add('box', steel, {
      p: [FACE - 0.12, F + 2.38, z],
      s: [0.03, 0.05, 0.12],
    });

  // ---- the step: Kota stone over a granite nosing, the kolam on the paving before it ----
  const kota = k.mat('tf-kota', { color: 0xb8bfa8, roughness: 1.2 });
  const stepReady = low ? null : lay(kota, 'slab');
  boxAt(kota, [X0 - 0.62, FACE, D0 - 0.5, D1 + 0.5], 0, F - 0.004, 0.8);

  // (the AC's brackets, for the unit that's loaded)
  if (!low) for (const z of [Z1 - 1.42, Z1 - 0.78]) boxAt(steel, [FACE - 0.42, FACE, z - 0.02, z + 0.02], F + 3.06, F + 3.1, 1);
  k.build(front);

  // ---- what's loaded: the banana plants, the cart, the AC's outdoor unit ----
  let light = null;
  if (!low) {
    // the front's lamp: the tube lights' light, falling on the step, the doors and the plants
    // (out under the sheet's lip, over the step, not at the toran: at 0.7 m out and 9 it lit the toran
    // and the plants' leaves white as the camera passed under it)
    light = new THREE.PointLight(0xfff2de, 4, 8, 2);
    light.position.set(FACE - 1.15, SHADE.lip - 0.12, ZC);
    // (in the house's group, not the front's: the front is put out of sight indoors, and a light
    // hidden and shown has every material in the scene built again)
    group.add(light);
  }
  const lo = !['high', 'ultra'].includes(detail);
  const url = (name) => `${GATE}/${lo ? 'lod/' : ''}${name}.glb`;
  const put = (model, size, [x, y, z], ry = 0) => {
    const o = fitted(model, size);
    o.position.set(x, y, z);
    o.rotation.y = ry;
    front.add(o);
    return o;
  };
  const models = Promise.all([loadGltf(url('banana'), { renderer }), loadGltf(url('cart'), { renderer }), low ? null : loadGltf('/kit/city/prop.glb', { renderer })])
    .then(([banana, cart, prop]) => {
      if (gone) return;
      // a banana plant tied either side of the doors, leaning a little out over the step
      // (narrowed across the wall's line, so no leaf comes through the plaster into the hall: TIFFIN.plants;
      // the two one instanced draw)
      if (banana?.scene) {
        const places = TIFFIN.plants.map(([x, z], i) => {
          const o = fitted(banana.scene, 2.7);
          o.position.set(x, 0, z);
          o.rotation.set(0, i ? Math.PI : 0, (i ? 1 : -1) * 0.04);
          o.scale.set(0.55, 1, 1);
          o.updateMatrixWorld(true);
          return o;
        });
        places[0].traverse((m) => {
          if (!m.isMesh) return;
          const im = new THREE.InstancedMesh(m.geometry, m.material, places.length);
          places.forEach((o, i) => im.setMatrixAt(i, o.getObjectByName(m.name)?.matrixWorld ?? m.matrixWorld));
          im.computeBoundingSphere();
          front.add(im);
        });
      }
      // the cart at the forecourt's corner, its long side along the front, its handles to the court
      if (cart?.scene) put(cart.scene, 2.0, [TIFFIN.cart[0], 0, TIFFIN.cart[1]], Math.PI / 2);
      // the AC's outdoor unit on the front wall, high by the north corner, on its brackets
      const ac = low ? null : prop?.scene?.getObjectByName('Prop_ACUnit');
      if (ac) put(ac, 0.82, [FACE - 0.2, F + 3.1, Z1 - 1.1], -Math.PI / 2);
    })
    .catch(() => {});

  return {
    group: front,
    light,
    ready: Promise.all([tinReady, stepReady, models]),
    dispose() {
      gone = true;
      k.dispose();
      light?.removeFromParent();
      front.removeFromParent();
    },
  };
}
