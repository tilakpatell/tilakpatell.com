// The Scranton office in 3D: its materials and props, built to the set as the
// show's own photographs have it. Honey maple laminate desks on wood drawer
// pedestals, each with a black flat panel showing the Dunder Mifflin Digital
// Hub, a white blotter, a black keyboard and a Cisco phone; navy task chairs;
// blue-grey carpet, cream walls, a drop ceiling with fluorescent troffers;
// Michael's darker cherry desk and the curved reception counter.
//
// Surfaces are photographed PBR textures and a few props (the wall clock, the
// plants, legal pads, pens) scanned models, all CC0 from Poly Haven and
// ambientCG (scripts/build-office.py builds them into public/). Loaded only
// when the office is drawn in 3D. Anything that fails to load is replaced by
// a plain stand-in, so the office is never missing a piece.

import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng } from '../../lib/texture';
import { SCREENS, mugBand, nameplate, paper, paperBox, screens, sign, speckle } from './paint';
import { gltfLoader } from '../../lib/three/gltf';
import { disposeTree } from '../../lib/three/renderer';
import { loadTexture, sharpen } from '../../lib/three/textures';
import { counterSection, faceGeometry, upholstery, workstationFaces } from './workstations';

// The scanned models and how big they are in the office (metres, the larger
// of width and depth unless `h` gives the height instead).
const MODELS = {
  clock: { h: 0.34 },
  plant: { h: 0.82 },
  notepads: { w: 0.3 },
  stationery: { w: 0.24 },
};

const TEXTURES = ['carpet', 'ceiling', 'wall', 'fabric', 'plastic', 'tiles', 'wood'];

// Merge geometries into one, whatever they were built as: each made
// non-indexed with just position, normal and uv, so any mix of three's
// shapes can be joined into a single draw.
export function merge(list) {
  const flat = list.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') n.deleteAttribute(k);
    n.clearGroups();
    return n;
  });
  return mergeGeometries(flat, false);
}

// A box's faces (BoxGeometry's order: +x, -x, +y, -y, +z, -z) made to read
// one spot (u, v) of its texture: a plain part of a label, so a box that's
// printed on some sides only needs just the one material.
export function plainFaces(geo, faces, u, v) {
  const uv = geo.attributes.uv;
  for (const f of faces) for (let i = 0; i < 4; i++) uv.setXY(f * 4 + i, u, v);
  uv.needsUpdate = true;
  return geo;
}

export async function loadKit(renderer, options) {
  // (decoded off the main thread, as sharp at a slant as the device's tier
  // allows, and shared between the office from above and the one you walk)
  const tex = (url, srgb) => loadTexture(url, { renderer, color: srgb, wrap: true }).catch(() => null);
  const sets = {};
  await Promise.all(
    TEXTURES.map(async (name) => {
      const [map, normalMap, roughnessMap] = await Promise.all([
        name === 'plastic' ? null : tex(`/textures/office/${name}_color.webp`, true),
        tex(`/textures/office/${name}_normal.webp`, false),
        tex(`/textures/office/${name}_rough.webp`, false),
      ]);
      sets[name] = { map, normalMap, roughnessMap };
    }),
  );

  const gltf = gltfLoader();
  const models = {};
  await Promise.all(
    Object.keys(MODELS).map((name) =>
      gltf
        .loadAsync(`/models/office/${name}.glb`)
        .then((g) => (models[name] = fit(g.scene, MODELS[name])))
        .catch(() => (models[name] = null)),
    ),
  );

  // the light: an office HDRI, prefiltered for reflections and ambient light
  let env = null;
  try {
    const hdr = await new HDRLoader().loadAsync('/hdri/office.hdr');
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    const pmrem = new THREE.PMREMGenerator(renderer);
    env = pmrem.fromEquirectangular(hdr).texture;
    pmrem.dispose();
    hdr.dispose();
  } catch {
    env = null;
  }

  return makeKit(sets, models, env, options);
}

// Centre a model on its footprint, sit it on the floor and scale it to size.
function fit(root, spec) {
  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      // a clock's glass came with real transmission, which has three draw
      // every opaque thing in the scene a second time, every frame, to see
      // through it: a sheen of plain clear glass looks the same at a clock's size
      const m = o.material;
      if (m?.transmission > 0) {
        o.material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.18, depthWrite: false, normalMap: m.normalMap ?? null, roughnessMap: m.roughnessMap ?? null });
        o.castShadow = false;
        m.dispose();
      }
    }
  });
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const k = spec.h ? spec.h / size.y : spec.w / Math.max(size.x, size.z);
  const holder = new THREE.Group();
  root.position.set(-(box.min.x + size.x / 2), -box.min.y, -(box.min.z + size.z / 2));
  holder.add(root);
  holder.scale.setScalar(k);
  holder.userData.size = size.clone().multiplyScalar(k);
  return holder;
}

export function makeKit(sets, models, env, { walkthrough = false } = {}) {
  const disposables = [];
  const keep = (x) => (disposables.push(x), x);
  const mat = (o) => keep(new THREE.MeshStandardMaterial(o));
  const tex2d = (c, sharp = false) => {
    const t = keep(new THREE.CanvasTexture(c));
    t.colorSpace = THREE.SRGBColorSpace;
    if (sharp) sharpen(t);
    return t;
  };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const cyl = (rt, rb, h, seg = 16, hs = 1, open = false, ts = 0, tl = Math.PI * 2) => new THREE.CylinderGeometry(rt, rb, h, seg, hs, open, ts, tl);
  const rbox = (w, h, d, seg, r) => new RoundedBoxGeometry(w, h, d, seg, r);
  const put = (parent, geo, m, { p, r, cast, recv, track = true } = {}) => {
    const o = new THREE.Mesh(track ? keep(geo) : geo, m);
    if (p) o.position.set(p[0], p[1], p[2]);
    if (r) o.rotation.set(r[0], r[1], r[2]);
    if (cast) o.castShadow = true;
    if (recv) o.receiveShadow = true;
    parent.add(o);
    return o;
  };
  const putParts = (parent, parts) => parts.map(([geo, m, spec]) => put(parent, geo, m, spec));

  // ── Materials ────────────────────────────────────────────────────────────
  // A textured surface whose texture repeats every `tile` metres over a w×h area.
  const surface = (name, w, h, tile, extra = {}) => {
    const s = sets[name] || {};
    const rep = (t) => {
      if (!t) return null;
      const c = keep(t.clone());
      c.repeat.set(w / tile, h / tile);
      c.needsUpdate = true;
      return c;
    };
    return mat({ map: rep(s.map), normalMap: rep(s.normalMap), roughnessMap: rep(s.roughnessMap), roughness: 1, metalness: 0, ...extra });
  };
  const M = {
    plasticDark: mat({ color: 0x22252a, roughness: 0.55, metalness: 0.05, normalMap: sets.plastic?.normalMap || null, roughnessMap: sets.plastic?.roughnessMap || null }),
    plasticLight: mat({ color: 0xc9c6bd, roughness: 0.5, metalness: 0.02 }),
    metal: mat({ color: 0xa7abb0, roughness: 0.32, metalness: 0.9 }),
    chrome: mat({ color: 0xe6e8ea, roughness: 0.12, metalness: 1 }),
    fabric: mat({ color: 0x3a4566, map: sets.fabric?.map || null, normalMap: sets.fabric?.normalMap || null, roughnessMap: sets.fabric?.roughnessMap || null, roughness: 1 }),
    rubber: mat({ color: 0x141518, roughness: 0.8 }),
    white: mat({ color: 0xf2f0ea, roughness: 0.6 }),
  };
  if (M.fabric.map) M.fabric.map.repeat.set(2, 2);

  // ── Scanned models ───────────────────────────────────────────────────────
  const stand = (w, h, d, color) => {
    const g = new THREE.Group();
    put(g, box(w, h, d), mat({ color, roughness: 0.7 }), { p: [0, h / 2, 0], cast: true, recv: true });
    g.userData.size = new THREE.Vector3(w, h, d);
    return g;
  };
  const STAND_INS = { clock: [0.34, 0.34, 0.05, 0xeeeeee], plant: [0.5, 0.82, 0.5, 0x3f7d3a], notepads: [0.3, 0.02, 0.2, 0xf2e27a], stationery: [0.24, 0.05, 0.12, 0x999999] };
  // a copy of a model (geometry and materials shared), or its stand-in
  const model = (name) => {
    const src = models[name];
    if (!src) return stand(...STAND_INS[name]);
    const c = src.clone(true);
    c.userData.size = src.userData.size;
    return c;
  };

  // ── Office chair: five-star base on casters, gas lift, seat, back, arms ──
  const chairGeo = (() => {
    const fabric = [
      (walkthrough ? upholstery('seat').rotateX(-Math.PI / 2) : rbox(0.5, 0.09, 0.48, 3, 0.03)).translate(0, 0.415, 0),
      (walkthrough ? upholstery('back') : rbox(0.46, 0.56, 0.07, 3, 0.03)).rotateX(-0.12).translate(0, 0.805, -0.25),
    ];
    const dark = [cyl(0.025, 0.03, 0.225, 12).translate(0, 0.2625, 0)];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const leg = box(0.05, 0.035, 0.3);
      if (walkthrough) leg.rotateX(0.17);
      dark.push(leg.translate(0, 0.08, 0.15).rotateY(a), cyl(0.025, 0.025, 0.03, 10).rotateZ(Math.PI / 2).translate(Math.sin(a) * 0.3, 0.028, Math.cos(a) * 0.3));
    }
    for (const side of [-1, 1]) {
      dark.push(box(0.03, 0.2, 0.04).translate(side * 0.27, 0.545, -0.02), rbox(0.06, 0.03, 0.26, 2, 0.012).translate(side * 0.27, 0.655, 0));
      if (side === 1) dark.push(box(0.04, 0.3, 0.03).rotateX(-0.12).translate(0, 0.585, -0.24));
    }
    return { fabric: keep(merge(fabric)), dark: keep(merge(dark)) };
  })();
  const chair = () => {
    const g = new THREE.Group();
    putParts(g, [[chairGeo.fabric, M.fabric, { cast: true, recv: true, track: false }], [chairGeo.dark, M.plasticDark, { cast: true, recv: true, track: false }]]);
    return g;
  };

  // ── Monitor, keyboard, mouse ─────────────────────────────────────────────
  const screenSheet = tex2d(screens(), true);
  const monitorGeo = keep(merge([rbox(0.46, 0.3, 0.035, 2, 0.008).translate(0, 0.33, 0), box(0.05, 0.16, 0.03).translate(0, 0.12, -0.03), rbox(0.22, 0.015, 0.17, 2, 0.006).translate(0, 0.0075, -0.01)]));
  const screenMats = SCREENS.map((_, i) => {
    const t = keep(screenSheet.clone());
    t.repeat.set(0.25, 0.5);
    t.offset.set((i % 4) * 0.25, Math.floor(i / 4) === 0 ? 0.5 : 0);
    t.needsUpdate = true;
    return mat({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.55, roughness: 0.25, metalness: 0 });
  });
  const screenGeo = keep(new THREE.PlaneGeometry(0.42, 0.26));
  const monitor = (which = 0) => {
    const g = new THREE.Group();
    putParts(g, [[monitorGeo, M.plasticDark, { cast: true, track: false }], [screenGeo, screenMats[which % screenMats.length], { p: [0, 0.335, 0.0185], track: false }]]);
    return g;
  };
  const keyboardGeo = keep(rbox(0.44, 0.022, 0.15, 2, 0.006));
  const faceMat = walkthrough && mat({ map: keep(workstationFaces()), roughness: 0.5 });
  const keyFaces = walkthrough && keep(faceGeometry(0.425, 0.138, 0, 256, 1024, 256).rotateX(-Math.PI / 2));
  const mouseGeo = keep(new THREE.SphereGeometry(0.03, walkthrough ? 20 : 12, 8).scale(0.8, 0.45, 1.2));
  const keyboard = () => {
    const g = new THREE.Group();
    putParts(g, [
      [keyboardGeo, M.plasticDark, { p: [0, 0.011, 0], track: false }],
      [mouseGeo, M.plasticDark, { p: [0.3, 0.014, 0.02], track: false }],
      ...(walkthrough ? [[keyFaces, faceMat, { p: [0, 0.0224, 0], recv: true, track: false }]] : []),
    ]);
    return g;
  };

  // ── The wastebasket: black, fluted, open; the paper toss's target ────────
  const binGeo = (() => {
    const B = { rim: 0.15, base: 0.115, height: 0.34, wall: 0.006 };
    const pts = [[0, 0.004], [B.base, 0.004], [B.base + 0.002, 0.012], [B.rim, B.height - 0.012], [B.rim + 0.006, B.height], [B.rim - B.wall, B.height], [B.base - B.wall, 0.016], [0, 0.016]].map(([x, y]) => new THREE.Vector2(x, y));
    const g = new THREE.LatheGeometry(pts, 48);
    // flutes: ripple the wall in and out around the basket
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
      if (Math.hypot(x, z) < 0.05 || y > B.height - 0.015 || y < 0.02) continue;
      const k = 1 + 0.018 * Math.cos(Math.atan2(z, x) * 24);
      pos.setX(i, x * k);
      pos.setZ(i, z * k);
    }
    g.computeVertexNormals();
    return keep(g);
  })();
  const binMat = mat({ color: 0x1b1d21, roughness: 0.45, metalness: 0.05, side: THREE.DoubleSide, normalMap: sets.plastic?.normalMap || null });
  const bin = () => {
    const m = new THREE.Mesh(binGeo, binMat);
    m.castShadow = m.receiveShadow = true;
    return m;
  };

  // ── A crumpled sheet of paper ─────────────────────────────────────────────
  const paperTex = tex2d(paper());
  // faceted: a crumpled sheet, all creases and flat folds
  const paperMat = mat({ map: paperTex, roughness: 0.88, metalness: 0, flatShading: true });
  const ballGeos = [1, 2, 3, 4].map((seed) => {
    const g = new THREE.IcosahedronGeometry(0.036, 2);
    const r = rng(seed * 31);
    const pos = g.attributes.position;
    // crumple: push each vertex in or out, the same amount wherever it is shared
    const seen = new Map();
    for (let i = 0; i < pos.count; i++) {
      const key = `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`;
      if (!seen.has(key)) seen.set(key, 0.78 + r() * 0.36);
      const k = seen.get(key);
      pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k, pos.getZ(i) * k);
    }
    g.computeVertexNormals();
    return keep(g);
  });
  const paperBall = (seed = 0) => {
    const m = new THREE.Mesh(ballGeos[seed % ballGeos.length], paperMat);
    m.castShadow = true;
    return m;
  };

  // ── The desk fan: weighted base, neck, motor, cage, three blades, ribbons ─
  const fan = () => {
    const g = new THREE.Group();
    putParts(g, [
      [cyl(0.12, 0.14, 0.04, 28), M.plasticLight, { p: [0, 0.02, 0], cast: true }],
      [cyl(0.018, 0.018, 0.26, 12), M.chrome, { p: [0, 0.17, 0], cast: true }],
    ]);
    const head = new THREE.Group();
    head.position.set(0, 0.32, 0);
    g.add(head);
    const cageMat = mat({ color: 0xd9dde2, roughness: 0.3, metalness: 0.8 });
    // the cage: four rings and sixteen spokes, one mesh
    const cageParts = [
      ...[[0.17, 0.035], [0.17, -0.005], [0.11, 0.06], [0.05, 0.075]].map(([r, z]) => new THREE.TorusGeometry(r, 0.0035, 6, 48).translate(0, 0, z)),
      ...Array.from({ length: 16 }, (_, i) => {
        const a = (i / 16) * Math.PI * 2;
        return cyl(0.002, 0.002, 0.17, 4).rotateZ(a).translate(Math.sin(-a) * 0.085, Math.cos(a) * 0.085, 0.07);
      }),
    ];
    putParts(head, [
      [new THREE.CapsuleGeometry(0.055, 0.08, 6, 16), M.plasticLight, { p: [0, 0, -0.06], r: [Math.PI / 2, 0, 0] }],
      [merge(cageParts), cageMat],
    ]);
    const blades = new THREE.Group();
    blades.position.z = 0.015;
    const bladeShape = new THREE.Shape().moveTo(0, 0.02).quadraticCurveTo(0.07, 0.04, 0.14, 0.005).quadraticCurveTo(0.08, -0.05, 0, -0.02);
    const bladeGeo = keep(new THREE.ShapeGeometry(bladeShape, 8));
    const bladeMat = mat({ color: 0x7fb2d8, roughness: 0.35, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
    for (let i = 0; i < 3; i++) put(blades, bladeGeo, bladeMat, { r: [0, 0.35, (i / 3) * Math.PI * 2], track: false });
    head.add(blades);
    // ribbons tied to the cage: they stream the way the wind blows
    const ribbonMat = mat({ color: 0xe8453c, roughness: 0.7, side: THREE.DoubleSide });
    const ribbons = [0, 1, 2].map((i) => put(head, new THREE.PlaneGeometry(0.012, 0.2, 1, 8).translate(0, -0.1, 0), ribbonMat, { p: [(i - 1) * 0.08, 0.14, 0.04] }));
    return { group: g, head, blades, ribbons };
  };

  // ── Things on desks ──────────────────────────────────────────────────────
  const mugTex = tex2d(mugBand());
  const mug = () => {
    const g = new THREE.Group();
    putParts(g, [
      [cyl(0.042, 0.04, 0.1, 32, 1, true), mat({ map: mugTex, roughness: 0.18 }), { p: [0, 0.05, 0] }],
      [cyl(0.039, 0.037, 0.098, 32, 1, true), mat({ color: 0xf7f6f2, roughness: 0.2, side: THREE.BackSide }), { p: [0, 0.051, 0] }],
      [new THREE.CircleGeometry(0.038, 24), mat({ color: 0x3b2314, roughness: 0.1 }), { p: [0, 0.085, 0], r: [-Math.PI / 2, 0, 0] }],
      [new THREE.CircleGeometry(0.04, 24), M.white, { p: [0, 0.002, 0], r: [-Math.PI / 2, 0, 0] }],
      [new THREE.TorusGeometry(0.025, 0.007, 8, 20, Math.PI), M.white, { p: [0.042, 0.055, 0], r: [0, 0, -Math.PI / 2] }],
    ]);
    return g;
  };
  const beet = () => {
    const g = new THREE.Group();
    const pts = Array.from({ length: 13 }, (_, i) => {
      const t = i / 12;
      return new THREE.Vector2(Math.sin(t * Math.PI) ** 0.8 * 0.05 * (1 - t * 0.35), t * 0.11 - 0.02);
    }).reverse();
    put(g, new THREE.LatheGeometry(pts, 20), mat({ color: 0x7a1530, roughness: 0.55 }), { p: [0, 0.045, 0], r: [0, 0, Math.PI / 2.4], cast: true });
    const leafMat = mat({ color: 0x3f7d3a, roughness: 0.6, side: THREE.DoubleSide });
    for (let i = 0; i < 4; i++) put(g, new THREE.PlaneGeometry(0.04, 0.12), leafMat, { p: [-0.07 - i * 0.008, 0.07, (i - 1.5) * 0.02], r: [0.3 * (i - 1.5), 0, 0.9 + i * 0.1] });
    return g;
  };
  // Jim's prank: Dwight's stapler, set in a block of lime Jell-O. It's
  // see-through without transmission, which has three draw every opaque thing
  // in the office a second time, every frame the block's in view: wet-looking
  // lime, three-quarters opaque, the stapler showing through, a little lit
  // from inside and a soft sheen at its edges
  const jello = () => {
    const g = new THREE.Group();
    const st = stapler();
    st.position.set(0, 0.025, 0);
    st.rotation.y = 0.15;
    g.add(st);
    putParts(g, [
      [rbox(0.26, 0.11, 0.13, 3, 0.02), keep(new THREE.MeshPhysicalMaterial({ color: 0x8fe36a, roughness: 0.08, sheen: 0.6, sheenColor: 0xd6ffb0, sheenRoughness: 0.3, emissive: 0x3a8a22, emissiveIntensity: 0.25, transparent: true, opacity: 0.75, depthWrite: false })), { p: [0, 0.055, 0] }],
      [cyl(0.17, 0.17, 0.008, 40), M.white, { p: [0, 0.004, 0], recv: true }],
    ]);
    return g;
  };
  const plates = new Map();
  const plateGeo = keep(new THREE.PlaneGeometry(0.3, 0.056));
  const holderGeo = keep(box(0.31, 0.062, 0.03));
  const holderMat = mat({ color: 0xb9bdc1, roughness: 0.3, metalness: 0.85 });
  const nameplateFor = (name, title, light = false) => {
    const k = `${name}|${light}`;
    if (!plates.has(k)) plates.set(k, mat({ map: tex2d(nameplate(name, title, light), true), roughness: 0.35, metalness: 0.1 }));
    const g = new THREE.Group();
    putParts(g, [
      [holderGeo, holderMat, { p: [0, 0.025, -0.002], r: [-0.35, 0, 0], track: false }],
      [plateGeo, plates.get(k), { p: [0, 0.034, 0.012], r: [-0.35, 0, 0], track: false }],
    ]);
    return g;
  };

  // Dwight's stapler: a black desk stapler with its chrome magazine
  const stapler = () => {
    const g = new THREE.Group();
    const black = mat({ color: 0x18191b, roughness: 0.35, metalness: 0.2 });
    putParts(g, [
      [rbox(0.19, 0.018, 0.045, 2, 0.006), black, { p: [0, 0.009, 0] }],
      [rbox(0.18, 0.026, 0.038, 2, 0.01), black, { p: [0.004, 0.04, 0], r: [0, 0, 0.06] }],
      [box(0.16, 0.012, 0.03), M.chrome, { p: [0.006, 0.024, 0] }],
      [box(0.02, 0.03, 0.04), black, { p: [-0.085, 0.024, 0] }],
    ]);
    return g;
  };

  // ── Desks, as on the set ─────────────────────────────────────────────────
  // Honey maple laminate on a wood drawer pedestal, a modesty panel behind;
  // Michael's is the same build in a darker cherry, with two pedestals.
  const woodMat = (tint) => {
    const s0 = sets.wood || {};
    return mat({ map: s0.map || null, normalMap: s0.normalMap || null, roughnessMap: s0.roughnessMap || null, color: tint, roughness: 0.55, metalness: 0 });
  };
  const [maple, cherry, pullMat] = [woodMat(0xf6cf9c), woodMat(0x6a3424), mat({ color: 0x5a5f66, roughness: 0.3, metalness: 0.9 })];
  const deskGeo = new Map();
  const desk = ({ w = 1.5, d = 0.76, pedestals = 'right', exec = false } = {}) => {
    const key = `${w}|${d}|${pedestals}|${exec}`;
    if (!deskGeo.has(key)) {
      const wood = [rbox(w, 0.032, d, 2, 0.006).translate(0, 0.744, 0)];
      const pulls = [];
      const pedW = 0.42;
      const sides = pedestals === 'both' ? [-1, 1] : pedestals === 'left' ? [-1] : [1];
      for (const sd of sides) {
        const cx = sd * (w / 2 - pedW / 2 - 0.02);
        wood.push(box(pedW, 0.72, d - 0.06).translate(cx, 0.36, 0.01));
        // three drawers with their pulls, facing the chair (+z)
        for (let k = 0; k < 3; k++) {
          const y = 0.62 - k * 0.22;
          if (walkthrough) {
            wood.push(rbox(pedW - 0.014, 0.22 - 0.008, 0.016, 1, 0.004).translate(cx, y - 0.018, d / 2 - 0.014));
            for (const dx of [-0.052, 0.052]) pulls.push(box(0.012, 0.012, 0.024).translate(cx + dx, y, d / 2 + 0.005));
          }
          pulls.push(box(0.12, 0.012, walkthrough ? 0.011 : 0.02).translate(cx, y, d / 2 + (walkthrough ? 0.017 : -0.008)));
        }
      }
      // a leg panel at the open end, and the modesty panel along the back
      if (pedestals !== 'both') wood.push(box(0.035, 0.72, d - 0.08).translate(-sides[0] * (w / 2 - 0.04), 0.36, 0));
      wood.push(box(w - 0.1, 0.42, 0.02).translate(0, 0.48, -d / 2 + 0.05));
      deskGeo.set(key, { wood: keep(merge(wood)), pulls: keep(merge(pulls)) });
    }
    const geo = deskGeo.get(key);
    const g = new THREE.Group();
    putParts(g, [[geo.wood, exec ? cherry : maple, { cast: true, recv: true, track: false }], [geo.pulls, pullMat, { track: false }]]);
    g.userData.size = new THREE.Vector3(w, 0.76, d);
    return g;
  };

  // the white blotter under each keyboard
  const blotterGeo = keep(box(0.56, 0.004, 0.36));
  const blotterMat = mat({ color: 0xeeeeea, roughness: 0.9 });
  const blotter = () => {
    const m = new THREE.Mesh(blotterGeo, blotterMat);
    m.position.y = 0.002;
    m.receiveShadow = true;
    return m;
  };

  // a Cisco IP phone, as on every desk on the set: a silver-grey wedge with
  // its grey screen, the charcoal handset on the left
  const phoneGeo = (() => {
    const body = box(0.2, 0.05, 0.19);
    const p = body.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getZ(i) < 0) p.setY(i, p.getY(i) + (p.getY(i) > 0 ? 0.04 : 0)); // raised at the back
    body.translate(0, 0.025, 0);
    body.computeVertexNormals();
    return { body: keep(merge([body])), handset: keep(merge([rbox(0.05, 0.035, 0.2, 2, 0.015).translate(-0.12, 0.06, 0)])) };
  })();
  const phoneBodyMat = mat({ color: 0x9a9fa5, roughness: 0.38, metalness: 0.45 });
  const phoneScreenMat = mat({ color: 0x9fb0a6, emissive: 0x6f8478, emissiveIntensity: 0.25, roughness: 0.3 });
  const phoneScreenGeo = keep(walkthrough ? faceGeometry(0.16, 0.174, 0, 0, 300, 248) : new THREE.PlaneGeometry(0.1, 0.06));
  const phone = () => {
    const g = new THREE.Group();
    putParts(g, [
      [phoneGeo.body, phoneBodyMat, { track: false }],
      [phoneGeo.handset, M.plasticDark, { track: false }],
      [phoneScreenGeo, walkthrough ? faceMat : phoneScreenMat, { p: walkthrough ? [0.012, 0.0708, 0] : [0.02, 0.078, -0.035], r: [walkthrough ? -Math.PI / 2 + Math.atan2(0.04, 0.19) : -1.1, 0, 0], track: false }],
    ]);
    return g;
  };

  // a mug of pens (the pens one mesh, coloured per pen)
  const pensGeo = (() => {
    const r0 = rng(9);
    const parts = [0x1f4ea0, 0xd03a2a, 0x111111, 0xe8c12a, 0x2c8a3c, 0x1f4ea0].map((c) => {
      const pen = cyl(0.004, 0.004, 0.15, 6).rotateX((r0() - 0.5) * 0.4).rotateZ((r0() - 0.5) * 0.4).translate((r0() - 0.5) * 0.04, 0.1, (r0() - 0.5) * 0.04);
      const col = new THREE.Color(c);
      const n = pen.attributes.position.count;
      const arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) col.toArray(arr, i * 3);
      pen.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      return pen.toNonIndexed();
    });
    return keep(mergeGeometries(parts, false));
  })();
  const pensMat = mat({ vertexColors: true, roughness: 0.4 });
  const cupGeo = keep(cyl(0.035, 0.032, 0.1, 18, 1, true));
  const pencilCup = () => {
    const g = new THREE.Group();
    putParts(g, [[cupGeo, M.plasticDark, { p: [0, 0.05, 0], track: false }], [pensGeo, pensMat, { track: false }]]);
    return g;
  };

  // a black dome desk lamp, the kind on Creed's and Ryan's desks
  const deskLamp = () => {
    const g = new THREE.Group();
    putParts(g, [
      [cyl(0.07, 0.08, 0.02, 24), M.plasticDark, { p: [0, 0.01, 0], cast: true }],
      [cyl(0.008, 0.008, 0.36, 8), M.plasticDark, { p: [0, 0.19, 0], r: [0, 0, 0.25], cast: true }],
      [new THREE.SphereGeometry(0.075, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat({ color: 0x1c1d1f, roughness: 0.35, metalness: 0.4, side: THREE.DoubleSide }), { p: [-0.08, 0.36, 0], r: [0, 0, 0.5], cast: true }],
      [new THREE.SphereGeometry(0.025, 10, 8), mat({ color: 0xfff3d6, emissive: 0xffe2a8, emissiveIntensity: 1.6 }), { p: [-0.075, 0.335, 0] }],
    ]);
    return g;
  };

  // the reception counter: a curve of honey wood with a speckled laminate top
  const speckleTex = tex2d(speckle());
  speckleTex.wrapS = speckleTex.wrapT = THREE.RepeatWrapping;
  speckleTex.repeat.set(4, 1);
  const reception = () => {
    const g = new THREE.Group();
    const [R, arc] = [1.2, Math.PI * 0.62];
    const topMat = mat({ map: speckleTex, roughness: 0.4 });
    if (walkthrough) {
      const section = (inner, outer, height, start, end, edge, y, m) => put(g, counterSection(inner, outer, height, start, end, edge), m, { p: [0, y, 0], cast: true, recv: true });
      section(R - 0.2, R - 0.05, 0.09, -arc / 2, arc / 2, 0.002, 0, M.rubber);
      for (let i = 0; i < 4; i++) {
        const start = -arc / 2 + (i * arc) / 4;
        section(R - 0.19, R, 0.94, start + 0.0025, start + arc / 4 - 0.0025, 0.001, 0.09, maple);
      }
      section(R - 0.317, R + 0.037, 0.04, -arc / 2, arc / 2, 0.003, 1.03, topMat);
      return g;
    }
    putParts(g, [
      [cyl(R, R, 1.06, 40, 1, true, -arc / 2, arc), maple, { p: [0, 0.53, 0], cast: true, recv: true }],
      [new THREE.RingGeometry(R - 0.32, R + 0.04, 40, 1, -arc / 2 + Math.PI / 2, arc).rotateX(-Math.PI / 2), topMat, { p: [0, 1.07, 0], r: [0, Math.PI, 0], cast: true, recv: true }],
    ]);
    return g;
  };

  // a box of Dunder Mifflin paper
  const boxMat = mat({ map: tex2d(paperBox()), roughness: 0.8 });
  // (one material, so a room's boxes batch into one draw: the top and the
  // bottom read a plain corner of the label)
  const boxGeo = keep(plainFaces(box(0.44, 0.27, 0.3), [2, 3], 0.02, 0.98));
  const paperBoxMesh = () => {
    const m = new THREE.Mesh(boxGeo, boxMat);
    m.position.y = 0.135;
    m.castShadow = m.receiveShadow = true;
    return m;
  };

  // ── The room's own parts ─────────────────────────────────────────────────
  const signTex = tex2d(sign());
  const companySign = () => new THREE.Mesh(keep(new THREE.PlaneGeometry(2.0, 0.5)), mat({ map: signTex, roughness: 0.5 }));
  // a fluorescent troffer: an aluminium frame round a glowing diffuser
  const lightPanel = () => {
    const g = new THREE.Group();
    putParts(g, [
      [box(1.2, 0.03, 0.6), M.metal],
      [new THREE.PlaneGeometry(1.12, 0.52), mat({ color: 0xffffff, emissive: 0xf4f7ff, emissiveIntensity: 2.2, roughness: 1 }), { p: [0, -0.016, 0], r: [Math.PI / 2, 0, 0] }],
    ]);
    return g;
  };

  return {
    env,
    sets,
    M,
    surface,
    model,
    chair,
    monitor,
    keyboard,
    bin,
    paperBall,
    fan,
    mug,
    beet,
    jello,
    stapler,
    desk,
    blotter,
    phone,
    pencilCup,
    deskLamp,
    reception,
    paperBox: paperBoxMesh,
    nameplate: nameplateFor,
    companySign,
    lightPanel,
    screenCount: SCREENS.length,
    dispose() {
      for (const d of disposables) d.dispose?.();
      for (const s of Object.values(sets)) for (const t of Object.values(s)) t?.dispose?.();
      for (const m of Object.values(models)) if (m) disposeTree(m);
      env?.dispose?.();
    },
  };
}
