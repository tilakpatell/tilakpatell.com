// The Tiffin House's doors, drawn and moving: the front's pair of glass
// shop doors (the city kit's `Door_2`, Quaternius's Downtown City MegaKit,
// CC0: a bronze frame with a kick plate round a pane of glass, a long pull
// handle at its meeting edge), in an anodised frame lining the opening, on
// pivots at its jambs, over a steel threshold; and the kitchen's swing door,
// the kit's panelled `Door_1` painted the house's green, with its round
// window, opening into the kitchen. ./doorway.js says where each wants to be
// (open as someone comes up to it, from either side, and shut behind them)
// on the world's clock; reduced motion
// has them there at once. Until the kit's file is in, each leaf is a plain one
// of the same size, so the doors are there from the first frame.
//
// The glass is its own draw, one pane a leaf: sorted with the house's other
// panes by three's own back-to-front order (never merged with them, where one
// draw can't be both in front and behind), its depth not written, drawn
// after what's solid.
//
// buildDoors(group, { detail, renderer, glass, steel, k, boxAt }) → {
//   update(dt, people, { reduced }), leaves: [Object3D], ready, dispose }
//   people: [[x, z], …] whoever could come to a door (you, the house's people)
//   (the walk's solids for the leaves are ./plan.js's `doorSolids`)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { loadGltf } from '../../../lib/three/gltf';
import { aim, step } from './doorway';
import { FLOOR, TIFFIN, WALL, FRONT_LEAF, SWING_LEAF, OPEN } from './plan';

const F = FLOOR;
const t = WALL / 2;
const X0 = TIFFIN.front;
const MID = TIFFIN.partition;
const [D0, D1] = TIFFIN.door;
const [S0, S1] = TIFFIN.swing;

// a leaf from a kit model: fitted to w × h × d, its hinge edge at the pivot's
// origin and its width along the pivot's +x, its handle (the model's left
// edge as it faces you) at the far edge
function leafFrom(model, w, h, d) {
  const obj = model.clone(true);
  obj.position.set(0, 0, 0);
  obj.rotation.set(0, Math.PI, 0); // (its handle to the far edge)
  obj.scale.set(1, 1, 1);
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  const s = box.getSize(new THREE.Vector3());
  const k = new THREE.Vector3(w / s.x, h / s.y, d / s.z);
  obj.scale.copy(k);
  const wrap = new THREE.Group();
  obj.position.set(-box.min.x * k.x, -box.min.y * k.y, -(box.min.z + box.max.z) * 0.5 * k.z);
  wrap.add(obj);
  return wrap;
}

export function buildDoors(group, { detail = 'high', renderer = null, glass, steel, k, boxAt }) {
  const low = detail === 'low';
  const own = [];
  const keep = (x) => (own.push(x), x);
  let gone = false;

  // ---- the front's frame: jambs lining the opening, its head, the steel threshold ----
  // (satin, in the same finish as the house's iron: on low its plain materials share draws by finish)
  const bronze = k.mat('tf-bronze', {
    color: 0x4a4038,
    roughness: 0.7,
    metalness: 0.6,
  });
  boxAt(bronze, [X0 - t - 0.02, X0 + t + 0.01, D0 - 0.06, D0 + 0.02], F, F + 2.4, 1);
  boxAt(bronze, [X0 - t - 0.02, X0 + t + 0.01, D1 - 0.02, D1 + 0.06], F, F + 2.4, 1);
  boxAt(bronze, [X0 - t - 0.02, X0 + t + 0.01, D0 - 0.06, D1 + 0.06], F + 2.31, F + 2.4, 1);
  // (a stop along the head the leaves close against, and the threshold's steel, a hair proud of the floor)
  boxAt(bronze, [X0 - 0.03, X0 + 0.01, D0, D1], F + 2.27, F + 2.31, 1);
  boxAt(steel, [X0 - t - 0.05, X0 + t + 0.02, D0, D1], F - 0.01, F + 0.012, 1);
  // the swing door's frame: teak jambs and head lining its gap in the wall between, both faces
  const teak = k.mat('tf-doorteak', { color: 0x5a3820, roughness: 0.55 });
  boxAt(teak, [MID - t - 0.025, MID + t + 0.025, S0 - 0.06, S0], F, F + 2.36, 1);
  boxAt(teak, [MID - t - 0.025, MID + t + 0.025, S1, S1 + 0.06], F, F + 2.36, 1);
  boxAt(teak, [MID - t - 0.025, MID + t + 0.025, S0 - 0.06, S1 + 0.06], F + 2.24, F + 2.36, 1);
  boxAt(steel, [MID - t, MID + t, S0, S1], F - 0.01, F + 0.01, 1);

  // ---- the leaves ----
  // pivots: the front's at the inner face of each jamb (they open inward, into the hall), the
  // swing door's in the middle of the wall's depth (it opens into the kitchen)
  const front = [-1, 1].map((s) => {
    const p = new THREE.Group();
    p.name = 'tiffin-door';
    p.position.set(FRONT_LEAF.x, F + 0.008, s < 0 ? D0 + 0.02 : D1 - 0.02);
    p.userData = {
      base: s < 0 ? -Math.PI / 2 : Math.PI / 2,
      dir: s < 0 ? 1 : -1,
    };
    group.add(p);
    return p;
  });
  const swing = new THREE.Group();
  swing.name = 'tiffin-door';
  swing.position.set(MID, F + 0.01, S0);
  swing.userData = { base: -Math.PI / 2, dir: 1 };
  group.add(swing);
  const W = FRONT_LEAF.w;
  const HF = 2.26; // (the front's leaves, the floor to the stop)
  const SW = SWING_LEAF.w;
  const HS = 2.2;
  const paneMat = glass;
  // plain leaves until the kit's are in: a frame of bronze round a pane, a green slab with a port
  const plain = [];
  const plainLeaf = (pivot, w, h, mat, pane) => {
    const g = new THREE.Group();
    const slab = new THREE.Mesh(keep(new THREE.BoxGeometry(w, h, 0.045)), mat);
    slab.position.set(w / 2, h / 2, 0);
    g.add(slab);
    if (pane) {
      slab.scale.set(1, 0.18, 1);
      slab.position.y = h * 0.09;
      const p = new THREE.Mesh(keep(new THREE.PlaneGeometry(w - 0.16, h * 0.78)), paneMat);
      p.position.set(w / 2, h * 0.58, 0);
      p.renderOrder = 2;
      g.add(p);
    }
    pivot.add(g);
    plain.push(g);
  };
  const bronzeLeaf = keep(
    new THREE.MeshStandardMaterial({
      color: 0x4a4038,
      roughness: 0.7,
      metalness: 0.6,
    }),
  );
  const green = keep(new THREE.MeshStandardMaterial({ color: 0x2f6f5a, roughness: 0.55 }));
  for (const p of front) plainLeaf(p, W, HF, bronzeLeaf, true);
  plainLeaf(swing, SW, HS, green, false);

  const ready = loadGltf('/kit/city/door.glb', { renderer })
    .then((gltf) => {
      if (gone || !gltf) return;
      const pick = (name) => gltf.scene.getObjectByName(low ? `${name}lod1` : name) ?? gltf.scene.getObjectByName(name);
      const shop = pick('Door_2');
      const panel = pick('Door_1');
      if (!shop || !panel) return;
      for (const g of plain) g.removeFromParent();
      // (the kit's glass is a dark tint at 0.59; ours is the house's clear pane, sorted and unwritten)
      const dress = (leaf, paint) =>
        leaf.traverse((o) => {
          if (!o.isMesh) return;
          if (/glass/i.test(o.material?.name ?? '')) {
            o.material = paneMat;
            o.renderOrder = 2;
            return;
          }
          // (the kit's bronze, its roughness map as it is but no glint: a polished stile a few pixels
          // wide caught the light on one frame and not the next as the view breathed, a shimmer down
          // each leaf's meeting edge)
          const m = keep(o.material.clone());
          m.roughness = Math.max(m.roughness, 0.85);
          m.metalness = Math.min(m.metalness, 0.35);
          // (both faces: the kit's panels are one-sided, made to be seen from the street, and the swing
          // door shut showed the hall only its back, which isn't drawn: a ring hung in an empty doorway)
          m.side = THREE.DoubleSide;
          if (paint) m.color.set(paint);
          o.material = m;
        });
      // the front's two leaves: each of the kit leaf's meshes one instanced draw for both, its matrix
      // each frame its pivot's times where it sits in the leaf (`place`)
      const shopLeaf = leafFrom(shop, W, HF, 0.05);
      dress(shopLeaf, null);
      shopLeaf.updateMatrixWorld(true);
      shopLeaf.traverse((o) => {
        if (!o.isMesh) return;
        const im = new THREE.InstancedMesh(o.geometry, o.material, front.length);
        im.renderOrder = o.renderOrder;
        // (one bound round the doorway and where the leaves swing, set once: culled as anything is)
        im.boundingSphere = new THREE.Sphere(new THREE.Vector3(X0 + 0.5, F + 1.15, (D0 + D1) / 2), 2.2);
        im.name = 'tiffin-door';
        group.add(im);
        instanced.push({ im, rel: o.matrixWorld.clone() });
      });
      const leaf = leafFrom(panel, SW, HS, 0.05);
      dress(leaf, 0x6fc7a0);
      swing.add(leaf);
      // (its round window, high in the door, seen from both sides; the steel rings round it and the push
      // plates where the hands go, one draw; the window one more)
      const at = (g, x, y, z, ry = 0) => g.rotateY(ry).translate(x, y, z);
      const ports = mergeGeometries([at(new THREE.CircleGeometry(0.15, 24), SW / 2, 1.58, 0.03), at(new THREE.CircleGeometry(0.15, 24), SW / 2, 1.58, -0.03, Math.PI)], false);
      const fittings = mergeGeometries(
        [
          at(new THREE.TorusGeometry(0.155, 0.014, 6, 24), SW / 2, 1.58, 0.03),
          at(new THREE.TorusGeometry(0.155, 0.014, 6, 24), SW / 2, 1.58, -0.03),
          at(new THREE.BoxGeometry(0.12, 0.32, 0.004), SW - 0.16, 1.1, 0.028),
          at(new THREE.BoxGeometry(0.12, 0.32, 0.004), SW - 0.16, 1.1, -0.028),
        ],
        false,
      );
      const port = new THREE.Mesh(keep(ports), paneMat);
      port.renderOrder = 2;
      leaf.add(port, new THREE.Mesh(keep(fittings), steel));
      place();
    })
    .catch(() => {});

  const doors = [
    {
      pivots: front,
      open: OPEN.front,
      door: {
        mid: [X0, (D0 + D1) / 2],
        normal: [1, 0],
        reach: 2.6,
        half: (D1 - D0) / 2,
        oneWay: true,
      },
      state: { open: 0, way: 0 },
    },
    {
      pivots: [swing],
      open: OPEN.swing,
      door: {
        mid: [MID, (S0 + S1) / 2],
        normal: [1, 0],
        reach: 1.9,
        half: (S1 - S0) / 2,
        oneWay: true,
      },
      state: { open: 0, way: 0 },
    },
  ];
  const instanced = []; // ({ im, rel }: the front leaves' meshes, instanced, once the kit's are in)
  const m4 = new THREE.Matrix4();
  const place = () => {
    for (const d of doors) for (const p of d.pivots) p.rotation.y = p.userData.base + p.userData.dir * d.state.open * d.open;
    if (!instanced.length) return;
    front.forEach((p, i) => {
      p.updateMatrix();
      for (const { im, rel } of instanced) im.setMatrixAt(i, m4.multiplyMatrices(p.matrix, rel));
    });
    for (const { im } of instanced) im.instanceMatrix.needsUpdate = true;
  };
  place();
  return {
    leaves: [...front, swing],
    ready,
    update(dt, people, { reduced = false } = {}) {
      for (const d of doors) d.state = step(d.state, aim(d.door, d.state, people), dt, { reduced });
      place();
    },
    // (for the checks: how open each is, −1 to 1)
    get open() {
      return doors.map((d) => d.state.open);
    },
    dispose() {
      gone = true;
      for (const x of own) x.dispose?.();
    },
  };
}
