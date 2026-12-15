// A generated planet's wonders drawn (lib/land/flight/wonders.js's plan):
// each kind a code-built shape, a few parts each (stone, what glows, an
// isle's grassy top, a vent's steam), every part one instanced draw for all
// of that kind round the ship; an arch, the bones, the standing stones, the
// columns and an isle become the models Meshy made once they load
// (./wonderModels.js): whole in the cells next to the ship, their light
// copies past them, two draws a kind. They stand in cells round the ship, out to a
// reach the tier sets, on the planet's own field (the ground's numbers, so
// a wonder stands where the ground drawn will be), each on the lowest ground
// its footprint covers (wonders.js's seatOf) so no edge hangs over a slope,
// and none in the sea or on a cliff; what floats bobs, and what glows breathes.
//
// Under the ground's root, in world metres (the root moves with the origin).
// The ship can fly into what's solid (an arch's legs, a needle, an isle):
// `hit` says which, for the module's crash; through an arch's gap is clear.
// The first time the ship comes near a kind, `spotted` names it once.
//
//   createWonders(root, { spec, heightAt, tier, load, adopt(material) }) → { materials, update(ship, dt),
//     solidsAt(x, z, y, tall) → [{ x, z, r }]: what a walker there meets, hit(ship) → name | null, spotted(ship) → name | null, stats() → { kinds, placed }, dispose() }

import * as THREE from 'three';
import { beacon, cloudWorld, plume } from './astraGiant';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { creased, lumpy } from '../../../lib/three/grain';
import { stoneDetail } from './stoneDetail';
import { loadGLTF } from '../../../lib/three/gltfCache';
import { MODELLED, TURN, fitTo, lightUrl, modelGeometry, tintOf, wonderUrl } from './wonderModels';
import { CELL, WONDER_KINDS, seatOf, solidsOf, wondersIn, wondersOf } from '../../../lib/land/flight/wonders';

// cells out from the ship's, by tier
const REACH = { low: 3, mid: 4, high: 6, ultra: 6 };
// how near the ship (m, past a wonder's own size) a model is drawn whole; past
// that its light copy, which a kilometre off looks the same (eight or nine
// thousand triangles a model: whole out to the reach, a frame at mid drew 2.2
// million triangles where the shapes had drawn 0.8). The line is drawn again
// each `REFILL` the ship goes.
export const WHOLE = 900;
const REFILL = 100;
const SPOT = 600; // m: how near a wonder is to be named

// a geometry moved into place: rotated (x, y, z), scaled and put at [x, y, z]
function put(geo, { at = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1] } = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.scale(...scale);
  g.rotateX(rot[0]);
  g.rotateY(rot[1]);
  g.rotateZ(rot[2]);
  g.translate(...at);
  // (merged parts must all carry the same attributes)
  g.deleteAttribute('uv');
  return g;
}
const merge = (parts) => {
  const out = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  // (smooth where a part rounds, sharp where it turns: a crystal keeps its planes)
  return creased(out);
};

// each kind's parts, a unit in size (its `size` in metres scales it), its foot at y = 0
const SHAPES = {
  arch: () => ({
    body: merge([
      put(new THREE.TorusGeometry(0.5, 0.09, 12, 20, Math.PI), { scale: [1, 1.05, 1.7] }),
      put(new THREE.BoxGeometry(0.24, 0.1, 0.3), { at: [0.5, 0.02, 0] }),
      put(new THREE.BoxGeometry(0.24, 0.1, 0.3), { at: [-0.5, 0.02, 0] }),
    ]),
  }),
  crystal: () => {
    const shards = [];
    const lay = [[0, 0, 1, 0, 0], [0.16, 0.05, 0.7, 0.35, 0.2], [-0.14, 0.1, 0.62, -0.4, -0.1], [0.05, -0.17, 0.55, 0.1, -0.45], [-0.08, -0.12, 0.45, -0.2, 0.5], [0.2, -0.1, 0.38, 0.6, -0.3]];
    for (const [x, z, h, rx, rz] of lay) shards.push(put(new THREE.CylinderGeometry(0, 0.09, h, 6), { at: [x, h / 2 - 0.02, z], rot: [rx, 0, rz] }));
    return { shine: merge(shards) };
  },
  bones: () => {
    const parts = [put(new THREE.CylinderGeometry(0.025, 0.03, 1.1, 12), { at: [0, 0.05, 0], rot: [Math.PI / 2, 0, 0] })];
    for (let k = 0; k < 7; k++) {
      const z = -0.38 + k * 0.11;
      const r = 0.3 - Math.abs(z + 0.05) * 0.35;
      parts.push(put(new THREE.TorusGeometry(r, 0.018, 12, 14, Math.PI), { at: [0, 0.04, z] }));
    }
    parts.push(put(lumpy(0.09, { detail: 2, seed: 3, amount: 0.12 }), { at: [0, 0.07, 0.6], scale: [0.8, 0.7, 1.4] }));
    return { body: merge(parts) };
  },
  henge: () => {
    const parts = [];
    const n = 10;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      parts.push(put(new THREE.BoxGeometry(0.08, 0.3, 0.05), { at: [Math.cos(a) * 0.42, 0.14, Math.sin(a) * 0.42], rot: [0, -a, 0] }));
      if (k % 3 === 0) {
        const b = a + Math.PI / n;
        parts.push(put(new THREE.BoxGeometry(0.06, 0.04, 0.3), { at: [Math.cos(b) * 0.42, 0.31, Math.sin(b) * 0.42], rot: [0, -b, 0] }));
      }
    }
    parts.push(put(new THREE.BoxGeometry(0.2, 0.05, 0.1), { at: [0, 0.03, 0] }));
    return { body: merge(parts) };
  },
  fungus: () => {
    const stalks = [];
    const caps = [];
    for (const [x, z, h, r] of [[0, 0, 0.62, 0.3], [0.32, 0.12, 0.42, 0.2], [-0.2, 0.28, 0.3, 0.15]]) {
      stalks.push(put(new THREE.CylinderGeometry(0.045 * (r / 0.3), 0.07 * (r / 0.3), h, 12), { at: [x, h / 2, z] }));
      caps.push(put(new THREE.SphereGeometry(r, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2), { at: [x, h - 0.02, z], scale: [1, 0.5, 1] }));
    }
    return { pale: merge(stalks), shine: merge(caps) };
  },
  vent: () => ({
    body: merge([put(new THREE.ConeGeometry(0.5, 0.3, 12, 1, true), { at: [0, 0.15, 0] }), put(new THREE.CylinderGeometry(0.14, 0.16, 0.04, 12), { at: [0, 0.26, 0] })]),
    glow: merge([put(new THREE.CylinderGeometry(0.12, 0.12, 0.03, 12), { at: [0, 0.28, 0] })]),
    steam: merge([put(new THREE.CylinderGeometry(0.34, 0.1, 1.5, 12, 1, true), { at: [0, 1.02, 0] })]),
  }),
  needle: () => ({
    glass: merge([
      put(new THREE.ConeGeometry(0.08, 1, 4), { at: [0, 0.5, 0] }),
      put(new THREE.ConeGeometry(0.05, 0.55, 4), { at: [0.1, 0.27, 0.05], rot: [0.1, 0.4, -0.12] }),
      put(new THREE.ConeGeometry(0.04, 0.4, 4), { at: [-0.08, 0.2, -0.06], rot: [-0.15, 0.9, 0.1] }),
    ]),
  }),
  colonnade: () => {
    const parts = [put(new THREE.BoxGeometry(0.5, 0.03, 1), { at: [0, 0.015, 0] })];
    const heights = [0.62, 0.3, 0.55, 0.18, 0.6, 0.42, 0.24, 0.58];
    heights.forEach((h, k) => {
      const x = k % 2 ? 0.18 : -0.18;
      const z = -0.4 + Math.floor(k / 2) * 0.27;
      parts.push(put(new THREE.CylinderGeometry(0.035, 0.04, h, 12), { at: [x, h / 2 + 0.03, z] }));
    });
    parts.push(put(new THREE.CylinderGeometry(0.035, 0.04, 0.5, 12), { at: [0.42, 0.04, 0.1], rot: [0, 0.4, Math.PI / 2] }));
    parts.push(put(new THREE.BoxGeometry(0.46, 0.04, 0.08), { at: [-0.18, 0.66, -0.4] }));
    return { body: merge(parts) };
  },
  orb: () => ({
    glow: merge([put(new THREE.IcosahedronGeometry(0.5, 2))]),
    steam: merge([put(new THREE.IcosahedronGeometry(0.85, 2))]),
  }),
  // (on a giant's deck, spec.soft: a heap of cloud instead, two lumps in one part, smooth, its
  // belly greyer than its top: 160 triangles in one draw)
  isle: (soft) => (soft ? { cloud: heap() } : {
    body: merge([
      put(new THREE.ConeGeometry(0.5, 0.65, 12, 2), { at: [0, -0.32, 0], rot: [Math.PI, 0, 0] }),
      put(lumpy(0.1, { detail: 2, seed: 9, amount: 0.28 }), { at: [0.2, 0.08, -0.1] }),
      put(new THREE.ConeGeometry(0.12, 0.3, 5), { at: [-0.25, -0.5, 0.15], rot: [Math.PI, 0, 0] }),
    ]),
    top: merge([put(new THREE.CylinderGeometry(0.5, 0.48, 0.06, 12), { at: [0, 0.02, 0] })]),
  }),
};

// a cloud heap: a broad lump and a smaller one on its shoulder (lib/three/grain.js's `lumpy`, the house
// style's lump: an icosphere of one step pushed in and out by noise, shaded round), each corner greyer
// toward the belly than on top
function heap() {
  const parts = [
    put(lumpy(0.5, { detail: 1, seed: 3, amount: 0.2, squash: [1, 0.55, 0.8] })),
    put(lumpy(0.3, { detail: 1, seed: 5, amount: 0.1, squash: [1, 0.62, 0.9] }), { at: [0.3, 0.08, 0.1] }),
  ];
  const out = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  const nrm = out.attributes.normal;
  const pos = out.attributes.position;
  const col = new Float32Array(nrm.count * 3);
  for (let i = 0; i < nrm.count; i++) {
    // (half-bright at the belly to whole on top, a little lighter or darker by a hash of the corner's
    // place, the same for every face that shares it, so no face is one flat tone)
    const t = THREE.MathUtils.smoothstep(nrm.getY(i), -0.7, 0.8);
    const h = Math.sin(pos.getX(i) * 91.7 + pos.getY(i) * 47.3 + pos.getZ(i) * 63.1) * 43758.5453;
    col.fill(Math.min(1, (0.5 + 0.5 * t) * (0.92 + 0.16 * (h - Math.floor(h)))), i * 3, i * 3 + 3);
  }
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return out;
}

// the parts' materials, from the kind's colours (the planet's: wonders.js's colourOf)
function lookOf(part, k) {
  switch (part) {
    case 'shine':
      return new THREE.MeshStandardMaterial({ color: k.colour, emissive: k.glow ?? '#000000', emissiveIntensity: 0.55, roughness: 0.35, metalness: 0.1 });
    case 'glow':
      return new THREE.MeshStandardMaterial({ color: k.glow ?? k.colour, emissive: k.glow ?? k.colour, emissiveIntensity: 1.4, roughness: 0.5 });
    case 'steam':
      return new THREE.MeshBasicMaterial({ color: k.kind === 'orb' ? (k.glow ?? '#ffffff') : '#eef2f5', transparent: true, opacity: k.kind === 'orb' ? 0.16 : 0.22, depthWrite: false, side: THREE.DoubleSide });
    case 'cloud':
      // (cloud: pale toward white, lit a little from within so its shade side isn't a hole in the sky)
      return new THREE.MeshStandardMaterial({ color: new THREE.Color(k.colour).lerp(new THREE.Color('#ffffff'), 0.45), emissive: new THREE.Color(k.colour).lerp(new THREE.Color('#ffffff'), 0.3), emissiveIntensity: 0.18, vertexColors: true, roughness: 1 });
    case 'top':
      return new THREE.MeshStandardMaterial({ color: k.top ?? k.colour, roughness: 0.95 });
    case 'pale':
      return new THREE.MeshStandardMaterial({ color: '#e6dfcc', roughness: 0.9 });
    case 'glass':
      return new THREE.MeshStandardMaterial({ color: k.colour, roughness: 0.22, metalness: 0.45 });
    default:
      return new THREE.MeshStandardMaterial({ color: k.colour, roughness: 0.92 });
  }
}

export function createWonders(root, { spec, heightAt, tier = 'mid', touch = false, load = loadGLTF, adopt = null } = {}) {
  const plan = wondersOf(spec);
  const group = new THREE.Group();
  group.name = 'flight-wonders';
  root.add(group);
  const reach = REACH[tier] ?? REACH.mid;
  const sea = spec?.water ? spec.water.level : -Infinity;
  // (a giant's deck: its isles are cloud, flown through and named so)
  const soft = Boolean(spec?.soft);
  const giant = cloudWorld(spec);
  const gust = { value: 0 };
  const cloudy = (kind) => soft && kind === 'isle';
  const nameOf = (kind) => (cloudy(kind) ? 'A cloud heap' : WONDER_KINDS[kind].name);
  const kinds = new Map(); // kind → { meshes, cap, float }
  const materials = [];
  const glows = []; // (the parts that breathe)
  if (plan) {
    const side = 2 * reach + 1;
    for (const k of plan.kinds) {
      const cap = side * side * (Math.ceil(k.perCell) + 1);
      const meshes = Object.entries(SHAPES[k.kind](soft)).map(([part, geo]) => {
        // (a cloud wears the deck's pale band, not the isle's rock)
        const mat = lookOf(part, part === 'cloud' ? { ...k, colour: spec?.palette?.high ?? k.colour } : k);
        if (giant && part === 'cloud') plume(mat,gust);
        if (giant && k.kind === 'orb') beacon(mat,part === 'glow');
        materials.push(mat);
        if (part === 'glow') glows.push(mat);
        const mesh = new THREE.InstancedMesh(geo, mat, cap);
        mesh.name = `wonder-${k.kind}-${part}`;
        mesh.count = 0;
        mesh.frustumCulled = false;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        group.add(mesh);
        return mesh;
      });
      // (meshes: its shape's parts; whole and light: its model's draws, once they come)
      kinds.set(k.kind, { meshes, whole: null, light: null, cap, float: WONDER_KINDS[k.kind].float, list: [] });
    }
  }
  // the models Meshy made, each in place of its kind's shape once it comes
  // (./wonderModels.js), on the shape's footprint so its solids still hold:
  // whole in the cells next to the ship, its light copy past them. The shape
  // stays only where a file doesn't come. The low tier draws the light copy near as well as far:
  // the same rock, lighter, never the code-built stand-in (docs/health/RULES.md, every level the same picture).
  let gone = false;
  const instanced = (geo, mat, name, cap) => {
    const mesh = new THREE.InstancedMesh(geo, mat, cap);
    mesh.name = name;
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(mesh);
    return mesh;
  };
  const tintFor = (kind) => tintOf(plan.kinds.find((p) => p.kind === kind).colour);
  const boxOf = (k) => {
    const box = new THREE.Box3();
    for (const mesh of k.meshes) {
      mesh.geometry.computeBoundingBox();
      box.union(mesh.geometry.boundingBox);
    }
    return box;
  };
  // (its light copy, the planet's tint over the colours on its corners: past the near cells, and on
  // the low tier everywhere, the same rock as the model, made to run)
  const lightOf = (k, kind, light, box, whole = light.geometry) => {
    const lightMat = light.material.clone();
    lightMat.vertexColors = true;
    lightMat.color = tintFor(kind);
    stoneDetail(lightMat, { tier, touch, spec });
    materials.push(lightMat);
    adopt?.(lightMat);
    k.light = [instanced(fitTo(light.geometry, box, TURN[kind], whole), lightMat, `wonder-${kind}-light`, k.cap)];
    // (the shape is wanted no more)
    for (const mesh of k.meshes) {
      mesh.geometry.dispose();
      mesh.removeFromParent();
    }
    k.meshes = [];
  };
  const swapIn = (kind, gltf, lightGltf) => {
    const k = kinds.get(kind);
    const made = modelGeometry(gltf?.scene);
    if (gone || !k || !made) return;
    const box = boxOf(k);
    const mat = made.material.clone();
    mat.color = tintFor(kind);
    stoneDetail(mat, { tier, touch, spec });
    materials.push(mat);
    adopt?.(mat);
    k.whole = [instanced(fitTo(made.geometry, box, TURN[kind]), mat, `wonder-${kind}-model`, k.cap)];
    const light = modelGeometry(lightGltf?.scene);
    if (light) lightOf(k, kind, light, box, made.geometry);
    fill(kind, clock);
  };
  // (the low tier: the light copy alone, near and far)
  const swapLight = (kind, lightGltf) => {
    const k = kinds.get(kind);
    const light = modelGeometry(lightGltf?.scene);
    if (gone || !k || !light) return;
    lightOf(k, kind, light, boxOf(k));
    fill(kind, clock);
  };
  if (plan && load)
    for (const kind of MODELLED)
      // (a giant's isles stay cloud: the isle's model is rock)
      if (kinds.has(kind) && !cloudy(kind))
        Promise.resolve()
          .then(() =>
            tier === 'low'
              ? load(lightUrl(kind)).then((lightGltf) => swapLight(kind, lightGltf))
              : Promise.all([
                  load(wonderUrl(kind)),
                  // (a light copy that doesn't come leaves the shape past the near cells)
                  Promise.resolve()
                    .then(() => load(lightUrl(kind)))
                    .catch(() => null),
                ]).then(([gltf, lightGltf]) => swapIn(kind, gltf, lightGltf)),
          )
          .catch(() => {}); // (the shape stays)
  const cells = new Map(); // "i,j" → its wonders, each with its base height and solids, once
  let centre = null;
  let clock = 0;
  const seen = new Set(); // the kinds already named
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();

  const cellOf = (i, j) => {
    const key = `${i},${j}`;
    let got = cells.get(key);
    if (!got) {
      got = [];
      for (const w of wondersIn(plan, i, j)) {
        // (on its footprint's lowest ground, so no edge hangs; none in the sea or on a cliff)
        const base = seatOf(w, heightAt, sea);
        if (base == null) continue;
        got.push({ ...w, base, solids: solidsOf(w).map((c) => ({ ...c, y0: c.y0 + base, y1: c.y1 + base })) });
      }
      cells.set(key, got);
    }
    return got;
  };
  const matrixOf = (w, t) => {
    const bob = WONDER_KINDS[w.kind].float ? Math.sin(t * 0.35 + (w.seed % 97)) * w.size * 0.05 : 0;
    p.set(w.x, w.base + w.lift + bob, w.z);
    e.set(w.tilt, w.yaw + (WONDER_KINDS[w.kind].float ? t * 0.02 : 0), 0);
    q.setFromEuler(e);
    s.setScalar(w.size);
    return m4.compose(p, q, s);
  };
  // a kind's wonders into its draws: the near ones to its model whole, the rest to its light
  // copy, either the shape while its file hasn't come
  let here = null; // (where the ship was when the line was drawn)
  const fill = (kind, t) => {
    const k = kinds.get(kind);
    const nearTo = k.whole ?? k.light ?? k.meshes;
    const farTo = k.light ?? k.meshes;
    const counts = new Map();
    const n = Math.min(k.cap, k.list.length);
    for (let i = 0; i < n; i++) {
      const w = k.list[i];
      const near = here != null && Math.hypot(w.x - here[0], w.z - here[1]) < WHOLE + w.size;
      const to = near ? nearTo : farTo;
      const at = counts.get(to) ?? 0;
      const m = matrixOf(w, t);
      for (const mesh of to) mesh.setMatrixAt(at, m);
      counts.set(to, at + 1);
    }
    for (const to of [k.meshes, k.whole, k.light])
      for (const mesh of to ?? []) {
        mesh.count = counts.get(to) ?? 0;
        mesh.visible = mesh.count > 0;
        mesh.instanceMatrix.needsUpdate = true;
      }
  };
  const near = (ship, r = 1) => {
    const ci = Math.floor(ship.x / CELL);
    const cj = Math.floor(ship.z / CELL);
    const out = [];
    for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) out.push(...cellOf(i, j));
    return out;
  };

  return {
    materials,
    update(ship, dt = 0) {
      if (!plan || !ship) return;
      clock += dt;
      gust.value = clock;
      const ci = Math.floor(ship.x / CELL);
      const cj = Math.floor(ship.z / CELL);
      const key = `${ci},${cj}`;
      const moved = here == null || Math.hypot(ship.x - here[0], ship.z - here[1]) > REFILL;
      if (moved) here = [ship.x, ship.z];
      if (key !== centre) {
        centre = key;
        for (const k of kinds.values()) k.list = [];
        for (let i = ci - reach; i <= ci + reach; i++) for (let j = cj - reach; j <= cj + reach; j++) for (const w of cellOf(i, j)) kinds.get(w.kind)?.list.push(w);
        // (cells left far behind are let go)
        for (const k of cells.keys()) {
          const [i, j] = k.split(',').map(Number);
          if (Math.abs(i - ci) > reach + 2 || Math.abs(j - cj) > reach + 2) cells.delete(k);
        }
        for (const kind of kinds.keys()) fill(kind, clock);
      } else for (const [kind, k] of kinds) if (k.float || (moved && (k.whole || k.light))) fill(kind, clock);
      // (what glows breathes)
      const breath = 1 + 0.25 * Math.sin(clock * 1.3);
      for (const m of glows) m.emissiveIntensity = 1.4 * breath;
    },
    // what a walker at (x, z), its feet at y, would walk into: each solid its body's height meets,
    // as the walk's obstacles ({ x, z, r }); an arch's crown or a fungus's cap overhead is walked under
    solidsAt(x, z, y, tall = 2) {
      const out = [];
      if (!plan) return out;
      for (const w of near({ x, z }))
        for (const c of cloudy(w.kind) || WONDER_KINDS[w.kind].float ? [] : w.solids) if (c.y0 < y + tall && c.y1 > y && Math.hypot(x - c.x, z - c.z) < c.r + 40) out.push({ x: c.x, z: c.z, r: c.r });
      return out;
    },
    hit(ship) {
      if (!plan || !ship) return null;
      for (const w of near(ship))
        for (const c of cloudy(w.kind) ? [] : w.solids) {
          const y = ship.y - (WONDER_KINDS[w.kind].float ? Math.sin(clock * 0.35 + (w.seed % 97)) * w.size * 0.05 : 0);
          if (y >= c.y0 && y <= c.y1 && Math.hypot(ship.x - c.x, ship.z - c.z) < c.r) return WONDER_KINDS[w.kind].name;
        }
      return null;
    },
    spotted(ship) {
      if (!plan || !ship) return null;
      for (const w of near(ship)) {
        if (seen.has(w.kind)) continue;
        if (Math.hypot(ship.x - w.x, ship.z - w.z, ship.y - (w.base + w.lift)) < SPOT + w.size) {
          seen.add(w.kind);
          return nameOf(w.kind);
        }
      }
      return null;
    },
    stats: () => ({ kinds: [...kinds.keys()], placed: [...kinds.values()].reduce((n, k) => n + k.list.length, 0) }),
    dispose() {
      gone = true;
      group.removeFromParent();
      for (const k of kinds.values())
        for (const mesh of [...k.meshes, ...(k.whole ?? []), ...(k.light ?? [])]) {
          mesh.geometry.dispose();
          mesh.dispose?.();
        }
      for (const m of materials) m.dispose();
      cells.clear();
    },
  };
}
