// What every room is built from (the design’s §4.4 and §4.14): the castle’s
// surfaces as materials on the house look, the photo-scanned stone, flags,
// oak and iron worn over them in the world (lib/three/coreNodes’ triplanar
// scans, so a box needs no UVs to look like masonry), and a builder that
// takes a room’s static boxes, cylinders and shapes and bakes them, merged,
// one mesh a material: a room of a few hundred pieces is a few dozen draws.
// What moves or repeats in hundreds (candles, owls, jars, books) is
// instanced by the room itself; what the walk can’t pass is a collider.
//
//   MATS: { name: { colour, scan, from, metres, strength, normal, rough, metal } }
//   createRoomKit({ tier, lowColourScans }) → kit (the house’s look goes on when the room’s group is adopted)
//     kit.mat(name) → the material (made once a kit; a scan worn when it loads)
//     kit.tune(name, fn) → fn(material) on the named material and its square twin (after the build: a room's own toning)
//     kit.paint(hex, opts) → a plain material in the look, by colour (paint; opts.wash: true or { top, amp }, a
//       plastered surface's limewash, parts/surfaces.js, mid and up)
//     kit.cloth(hex, { rough, side, weave, nap, sheen, glow }) → cloth by colour, woven and napped (parts/surfaces.js;
//       on low a plain colour)
//     kit.glow(hex, k) → an unlit material for flames and lit glass
//     kit.box(mat, x, y, z, w, h, d, { ry, rx, rz }) (y: the box’s foot)
//     kit.cyl(mat, x, y, z, r0, r1, h, { seg, ry, rx, rz, open }) (y: the foot)
//     kit.add(mat, geometry, { at, ry, rx, rz, scale }) (the geometry is the kit’s from then on)
//     kit.solid(x, z, r) → a circle the walk can’t enter (A’s walk takes circles)
//     kit.wall(x0, z0, x1, z1, r) → a run of circles along a line
//     kit.build(group) → { meshes, draws, triangles }: the buckets merged and added
//       (where scans are worn, a piece of a scanned material whose every face is square to the world's axes, a wall,
//       a floor, a board, goes to the material's square twin, which reads its scan once a pixel, not three times:
//       coreNodes' `single`; anything curved, sloped or turned off the square keeps the three)
//       (a stone or wooden surface takes a baked tint at its vertices, parts/tint.js: on low, where no scan is worn,
//       in its place; on the others, fainter, under the scan, so its repeat doesn't band a long wall; its big boxes
//       are cut into cells a few metres across so a wall has more than four corners)
//     kit.colliders → [{ at: [x, z], r }]
//     kit.materials() → every material the kit made (for the room’s reflection, parts/env.js)
//     kit.dispose() → the merged geometry and the materials freed
//   tinted(geometry, material) → the geometry, with low's tint at its vertices where the material takes one
//   instanced(geometry, material, transforms, { colours }) → THREE.InstancedMesh
//     transforms: [{ at: [x, y, z], ry, rx, rz, s }]
//   countOf(object) → { draws, triangles }: what a group draws, for the budgets

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshBasicNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu';
import { loadTexture } from '../../../lib/three/textures';
import { coreFiles, loadCore, wear } from '../../../lib/three/coreNodes';
import { tintAt, tintColours } from './parts/tint';
import { clothMaterial, stoneGrain, washed } from './parts/surfaces';
import { chamferBox } from './parts/chamfer';
import { armOnto, masonryPatina, plankFloor } from './parts/patina';

// The castle’s surfaces. Colours are the albedo under the scan (sRGB); a
// scan’s detail is centred on its mean, so the colour is what the eye reads.
export const MATS = {
  stone: { colour: '#77787a', scan: 'stone', metres: 2.6, strength: 0.6 },
  stonedark: { colour: '#55565a', scan: 'stone', metres: 2.6, strength: 0.6 },
  stonewarm: { colour: '#857c70', scan: 'stone', metres: 2.2, strength: 0.6 },
  ashlar: { colour: '#8e8c88', scan: 'stone', metres: 1.6, strength: 0.5 },
  // (the castle’s own coursed blocks and its rough stacked stone: public/cc0/castle/, the walls’ scans outside)
  // (patina: the macro mottle, mortar joints in running bond and the soot of a high wall; rough the scan's ARM map scales)
  masonry: { colour: '#9c8d77', scan: 'ashlar', from: 'castle', metres: 2.5, strength: 0.8, normal: 1, rough: 0.88, patina: true },
  masonrydark: { colour: '#5f5b55', scan: 'ashlar', from: 'castle', metres: 2.5, strength: 0.8, normal: 1, rough: 0.88, patina: true },
  rubble: { colour: '#7b756b', scan: 'rubble', from: 'castle', metres: 2.5, strength: 0.8, normal: 1, rough: 0.9, patina: true },
  // (dressed stone is smooth, and wears no scan: on the mouldings, shafts and tracery a scan read three ways at
  // every pixel was a fifth of the Great Hall’s frame for a grain nobody could see)
  // (it takes a lighter tint than the scanned stone, uncut: it is the most of the Grand Staircase and the Great
  // Hall's stone, and plain on low it read as a drawing of stone beside the tinted walls)
  freestone: { colour: '#b5a58b', rough: 0.85, tint: { amp: 0.16, foot: 0.12, cells: false }, grain: true },
  // (worn flags: polished by feet, glossy enough that the candles and the windows' cool sheen lie on them)
  flags: { colour: '#6b655c', scan: 'tiles', metres: 2.2, strength: 0.7, rough: 0.46 },
  rock: { colour: '#55524c', scan: 'rock', metres: 3, strength: 0.75 },
  oak: { colour: '#5c3e27', scan: 'wood', metres: 1.4, strength: 0.6, rough: 0.7 },
  darkoak: { colour: '#3a2719', scan: 'wood', metres: 1.4, strength: 0.6, rough: 0.65 },
  roofoak: { colour: '#2f1e12', scan: 'wood', metres: 2.2, strength: 0.55, rough: 0.8 },
  // (a waxed dark-oak plank floor: boards with their seams and staggered joints, a gloss the fire and the candles lie on)
  planks: { colour: '#46301d', scan: 'wood', metres: 1.4, strength: 0.45, rough: 0.34, planks: true },
  board: { colour: '#7a5a3a', scan: 'wood', metres: 1.2, strength: 0.65, rough: 0.8 },
  iron: { colour: '#2c2b29', scan: 'metal', metres: 0.8, strength: 0.5, rough: 0.55, metal: 0.7 },
  brass: { colour: '#b08a3e', rough: 0.35, metal: 0.95 },
  gold: { colour: '#d4ac4f', rough: 0.28, metal: 1 },
  pewter: { colour: '#8d8f92', rough: 0.4, metal: 0.9 },
  slate: { colour: '#3b3f45', scan: 'rock', metres: 1.4, strength: 0.5 },
  plaster: { colour: '#c8bca6', scan: 'concrete', metres: 2, strength: 0.4, wash: true },
  wax: { colour: '#efe6d2', rough: 0.6 },
  parchment: { colour: '#d9c9a3', rough: 0.9 },
};

const CASTLE = { base: '/cc0/castle', index: { ashlar: { arm: true }, rubble: { arm: true }, slate: { arm: true } } };

const TIER_SCANS = { low: false, mid: true, high: true, ultra: true };
// (what a scan would have given a surface, where none is worn: how far its tint goes either way, from the scan’s
// own strength, and how dark a wall’s foot goes; wood keeps its foot, and metal is too small to need either)
// (a first try at a fifth of the scan’s strength didn’t show under low’s light at all: half of it does)
const tintOf = (spec) => spec.tint ?? (!spec.scan || spec.scan === 'metal' ? null : { amp: Math.min(0.34, (spec.strength ?? 0.6) * 0.5), foot: spec.scan === 'wood' ? 0 : 0.3 });
// (where the scans are worn, the same tint at under half the strength: a scan of a metre or two repeats across a
// long wall in bands, and a mottle a few metres across under it breaks the repeat, a colour a vertex, no read)
const UNDER_SCAN = 0.45;
const tintFor = (spec, tier) => {
  const t = tintOf(spec);
  if (!t || TIER_SCANS[tier] === false) return t;
  return { ...t, amp: t.amp * UNDER_SCAN, foot: t.foot * 0.6 };
};
// (how far a wooden box's edges are chamfered: a fifth of its thinnest side, 4 to 12 mm; none for a board under 2 cm or
// anything over 4.5 m, whose tint wants cells)
const edgeOf = (w, h, d) => {
  const t = Math.min(w, h, d);
  if (t < 0.02 || Math.max(w, h, d) > 4.5) return 0;
  return Math.min(0.012, Math.max(0.004, t * 0.2));
};
// (a turn of a whole number of quarters)
const quarter = (a) => {
  const q = (((a % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2));
  return q < 1e-4 || Math.PI / 2 - q < 1e-4;
};
// (a box’s cells, when its surface is tinted: about three metres, eight at most a side)
const cells = (d) => Math.min(8, Math.max(1, Math.round(d / 3)));

export function createRoomKit({ tier = 'high', lowColourScans = [] } = {}) {
  const mats = new Map();
  const buckets = new Map(); // material → [geometry]
  const owned = new Set(); // materials the kit made (freed with it)
  const colliders = [];
  const merged = [];
  let gone = false;

  // (the house’s look goes on when the room’s group is adopted: the scan first, the look last)
  const square = new Map(); // a scanned material → its spec, and its square twin once asked for
  const make = (spec, { single = false } = {}) => {
    const m = new MeshStandardNodeMaterial({ color: new THREE.Color(spec.colour), roughness: spec.rough ?? 0.92, metalness: spec.metal ?? 0 });
    owned.add(m);
    // (smooth stone takes a grain in the shader where no scan is worn on it, parts/surfaces.js; low keeps its tint alone)
    if (spec.grain && tier !== 'low') stoneGrain(m);
    // (plaster takes its limewash's coats, cracks and smoke the same way: { top } the ceiling's height)
    if (spec.wash && tier !== 'low') washed(m, spec.wash === true ? {} : spec.wash);
    if (spec.patina && tier !== 'low') masonryPatina(m);
    if (spec.planks && tier !== 'low') plankFloor(m);
    // (wood's boxes take a chamfered edge, kit.box)
    if (spec.scan === 'wood') m.userData.wood = true;
    if (tintFor(spec, tier)) {
      m.vertexColors = true;
      m.userData.tint = tintFor(spec, tier);
    }
    if (spec.scan && TIER_SCANS[tier] !== false) {
      if (!single) square.set(m, { spec, twin: null });
      loadCore(spec.scan, spec.from === 'castle' ? CASTLE : undefined)
        .then((scan) => {
          if (gone || !scan) return;
          wear(m, scan, { metres: spec.metres ?? 2, strength: spec.strength ?? 0.6, normal: spec.normal ?? 0.85, ...(spec.mean ? { mean: spec.mean } : {}), single });
          if (spec.patina && scan.arm) armOnto(m, scan.arm, spec.metres ?? 2.5);
          m.needsUpdate = true;
        })
        .catch(() => {});
    }
    return m;
  };
  // (the square twin of a scanned material, made the first time a square piece of it comes)
  const squareOf = (m, g, sq = isSquare(g)) => {
    const s = square.get(m);
    if (!s || !sq) return m;
    if (!s.twin) {
      s.twin = make(s.spec, { single: true });
      s.twin.side = m.side;
    }
    return s.twin;
  };

  const kit = {
    colliders,
    tier,
    // (a material by name changed after the build, its square faces' twin with it: a room's own toning)
    tune(name, fn) {
      const m = kit.mat(name);
      fn(m);
      const twin = square.get(m)?.twin;
      if (twin) fn(twin);
    },
    mat(name) {
      if (!mats.has(name)) {
        const spec = MATS[name];
        if (!spec) throw new Error(`no material ${name}`);
        const mat = make(spec);
        mats.set(name, mat);
        // A room can keep the colour scan on its broad, square floor even on low.
        if (tier === 'low' && spec.scan && lowColourScans.includes(name)) {
          const files = coreFiles(spec.scan, spec.from === 'castle' ? CASTLE : undefined);
          loadTexture(files.color, { wrap: true })
            .then((map) => {
              if (!gone) wear(mat, { map }, { metres: spec.metres, strength: spec.strength, single: true });
            })
            .catch(() => {});
        }
      }
      return mats.get(name);
    },
    paint(hex, { rough = 0.9, metal = 0, side = THREE.FrontSide, scan = null, metres = 1, strength = 0.4, wash = null } = {}) {
      const key = `paint:${hex}:${rough}:${metal}:${side}:${scan}:${wash ? JSON.stringify(wash) : ''}`;
      if (!mats.has(key)) {
        const m = scan ? make({ colour: hex, scan, metres, strength, rough, metal, wash }) : new MeshStandardNodeMaterial({ color: new THREE.Color(hex), roughness: rough, metalness: metal, side });
        if (wash && !scan && tier !== 'low') washed(m, wash === true ? {} : wash);
        m.side = side;
        owned.add(m);
        mats.set(key, m);
      }
      return mats.get(key);
    },
    // (cloth: woven, napped and with a pile at its rim, parts/surfaces.js; on low as it was, the plaster's tint at
    // its vertices and no more, so low costs no more)
    cloth(hex, { rough = 0.95, side = THREE.FrontSide, weave = 0.006, nap = 0.2, sheen = 0.35, glow = 0 } = {}) {
      if (tier === 'low') {
        if (glow) return kit.glow(hex, glow);
        const m = kit.paint(hex, { rough, side, scan: 'adobe', metres: 0.4, strength: 0.4 });
        // (its tint at the corners it has: no cells cut into a long cloth for it)
        if (m.userData.tint) m.userData.tint = { ...m.userData.tint, cells: false };
        return m;
      }
      const key = `cloth:${hex}:${rough}:${side}:${weave}:${nap}:${sheen}:${glow}`;
      if (!mats.has(key)) {
        const m = clothMaterial({ colour: hex, rough, side, weave, nap, sheen, glow });
        owned.add(m);
        mats.set(key, m);
      }
      return mats.get(key);
    },
    glow(hex, k = 1, { transparent = false, opacity = 1, additive = false } = {}) {
      const key = `glow:${hex}:${k}:${transparent}:${opacity}:${additive}`;
      if (!mats.has(key)) {
        const m = new MeshBasicNodeMaterial({ color: new THREE.Color(hex).multiplyScalar(k), transparent: transparent || additive, opacity, depthWrite: !additive && !transparent, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, fog: false });
        m.userData.noHouse = true;
        owned.add(m);
        mats.set(key, m);
      }
      return mats.get(key);
    },
    // (a material made elsewhere, freed with the kit's)
    own(m) {
      owned.add(m);
      return m;
    },
    // (a material by name, or one already made)
    resolve(m) {
      return typeof m === 'string' ? kit.mat(m) : m;
    },
    add(m, geometry, { at = [0, 0, 0], ry = 0, rx = 0, rz = 0, scale = 1, square } = {}) {
      const sc = Array.isArray(scale) ? scale : [scale, scale, scale];
      geometry.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(...sc)));
      const g = clean(geometry);
      const mat = squareOf(kit.resolve(m), g, square ?? isSquare(g));
      if (!buckets.has(mat)) buckets.set(mat, []);
      buckets.get(mat).push(g);
      return kit;
    },
    box(m, x, y, z, w, h, d, { ry = 0, rx = 0, rz = 0 } = {}) {
      const mat = kit.resolve(m);
      const t = mat.userData.tint;
      // (a piece of furniture's wood with its edges chamfered, a few millimetres (parts/chamfer.js), so each edge takes a line of
      // light as worked timber does, where a bare box's corner is a cut between two flat colours; not on low, and
      // not a board too thin to round or a beam too long to be furniture)
      const ease = mat.userData.wood && tier !== 'low' ? edgeOf(w, h, d) : 0;
      if (ease) {
        const g = chamferBox(w, h, d, ease);
        g.translate(0, h / 2, 0);
        // (it reads its scan as the plain box would: the chamfer is too narrow to stretch)
        return kit.add(mat, g, { at: [x, y, z], ry, rx, rz, square: quarter(ry) && !rx && !rz });
      }
      const g = t && t.cells !== false ? new THREE.BoxGeometry(w, h, d, cells(w), cells(h), cells(d)) : new THREE.BoxGeometry(w, h, d);
      g.translate(0, h / 2, 0);
      return kit.add(m, g, { at: [x, y, z], ry, rx, rz });
    },
    cyl(m, x, y, z, r0, r1, h, { seg = 12, ry = 0, rx = 0, rz = 0, open = false } = {}) {
      const g = new THREE.CylinderGeometry(r0, r1, h, seg, 1, open);
      g.translate(0, h / 2, 0);
      return kit.add(m, g, { at: [x, y, z], ry, rx, rz });
    },
    solid(x, z, r) {
      colliders.push({ at: [x, z], r });
      return kit;
    },
    wall(x0, z0, x1, z1, r = 0.35) {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const n = Math.max(1, Math.ceil(len / r));
      for (let i = 0; i <= n; i++) colliders.push({ at: [x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n], r });
      return kit;
    },
    build(group, { shadows = tier !== 'low', receive = true } = {}) {
      let draws = 0;
      let triangles = 0;
      for (const [mat, geos] of buckets) {
        if (mat.userData.tint) for (const x of geos) tint(x, mat.userData.tint);
        const g = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
        for (const x of geos) if (x !== g) x.dispose();
        if (!g) continue;
        g.computeBoundingSphere();
        const mesh = new THREE.Mesh(g, mat);
        mesh.castShadow = shadows && !mat.userData.noHouse;
        mesh.receiveShadow = receive && !mat.userData.noHouse;
        mesh.matrixAutoUpdate = false;
        mesh.updateMatrix();
        group.add(mesh);
        merged.push(g);
        draws++;
        triangles += (g.index ? g.index.count : g.attributes.position.count) / 3;
      }
      buckets.clear();
      return { draws, triangles };
    },
    materials: () => [...owned],
    dispose() {
      gone = true;
      for (const g of merged) g.dispose();
      for (const geos of buckets.values()) for (const g of geos) g.dispose();
      for (const m of owned) m.dispose();
      merged.length = 0;
      buckets.clear();
    },
  };
  return kit;
}

// one shape for the merge: an index, a position, a normal and a uv, nothing else
function clean(out) {
  if (!out.index) {
    const n = out.attributes.position.count;
    out.setIndex([...Array(n).keys()]);
  }
  for (const k of Object.keys(out.attributes)) if (!['position', 'normal', 'uv'].includes(k)) out.deleteAttribute(k);
  if (!out.attributes.normal) out.computeVertexNormals();
  if (!out.attributes.uv) out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(out.attributes.position.count * 2), 2));
  out.morphAttributes = {};
  out.clearGroups();
  return out;
}

// every face of a piece square to the world's axes (its normals each within about a degree of one): where one
// projection of a scan is the same picture as three
export function isSquare(g) {
  const n = g.attributes.normal?.array;
  if (!n?.length) return false;
  for (let i = 0; i < n.length; i += 3) if (Math.max(Math.abs(n[i]), Math.abs(n[i + 1]), Math.abs(n[i + 2])) < 0.9998) return false;
  return true;
}

// a piece's tint, for one the kit doesn't merge (the Grand Staircase's flights, which swing): as the kit's own
// pieces take it at build, where the material takes one, its geometry tinted in place
export function tinted(g, material) {
  if (material?.userData?.tint) tint(g, material.userData.tint);
  return g;
}

// a piece’s tint at its vertices, where it stands in the room (a wall’s foot is the piece’s own lowest point),
// and the piece a shade of its own, from where its middle is
function tint(g, { amp, foot }) {
  g.computeBoundingBox();
  const { min, max } = g.boundingBox;
  const k = tintAt((min.x + max.x) * 0.85 + 3, (min.y + max.y) * 0.85, (min.z + max.z) * 0.85, { amp: amp * 0.5 });
  const colours = tintColours(g.attributes.position.array, g.attributes.normal.array, { amp, foot: max.y - min.y > 2 ? foot : 0, from: min.y, k });
  g.setAttribute('color', new THREE.BufferAttribute(colours, 3));
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

export function instanced(geometry, material, transforms, { colours = null, shadows = false } = {}) {
  const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, transforms.length));
  mesh.count = transforms.length;
  transforms.forEach((t, i) => {
    _e.set(t.rx ?? 0, t.ry ?? 0, t.rz ?? 0, 'YXZ');
    _q.setFromEuler(_e);
    _p.set(...t.at);
    const s = t.s ?? 1;
    _s.set(...(Array.isArray(s) ? s : [s, s, s]));
    mesh.setMatrixAt(i, _m.compose(_p, _q, _s));
    if (colours) mesh.setColorAt(i, new THREE.Color(colours[i % colours.length]));
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = shadows;
  mesh.computeBoundingSphere();
  return mesh;
}

// what a group draws (meshes visible, instanced counted once a draw, their
// triangles times their instances): the room’s budget, measured the way
// renderer.info counts it, near enough to say in a test
export function countOf(root) {
  let draws = 0;
  let triangles = 0;
  // (what is hidden draws nothing, nor does anything under it: the hall’s trees outside Christmas week)
  const visit = (o) => {
    if (!o.visible) return;
    if (o.isMesh) {
      const g = o.geometry;
      const tris = (g.index ? g.index.count : g.attributes.position.count) / 3;
      const n = o.isInstancedMesh ? o.count : 1;
      draws += Array.isArray(o.material) ? o.material.length : 1;
      triangles += tris * n;
    }
    for (const c of o.children) visit(c);
  };
  visit(root);
  return { draws, triangles };
}
