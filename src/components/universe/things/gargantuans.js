// The gargantuans near: a mesh of its own for each, built when one first
// comes within its mesh reach (expanse/scene/giants.js's giantK) and faded in
// as the far layer's discs fade out, every material made transparent at the
// start so the fade never changes a program mid-flight. Stock materials only
// (the site's GLSL is at its budget), but the black hole, which is the Maw's
// own shaders. Each sits at its row's place in doubles, turned so its own up
// is its axis.
//
// A quasar (a list's row, catalogue 25, no gargantuan) is built here too: it
// is a black hole feeding, so it is the same drawing by its own numbers
// (QUASAR, in its sizes: its shadow is the core its solid always was, its
// disk and jets where its hot disc and its cones were) inside the glare it
// is seen across a sector by. It comes in over the last of its near reach,
// as lane 4a's things do, not by giantK.
//
// createGiantDrawer's `lens()` → the black hole built nearest the camera at the last update,
//   { id, at: [x, y, z], r, disk, axis, k (its fade), d (how far) }, or null: the scene traces the light round
//   it (post.js's hole, holeLens.js), and `traced(id, take)` fades its shadow and disk as the trace takes them
//   over; `holes()` → every one built, [{ id, at, r, disk, axis, k (its fade) }], for what pulls
//   a ship (../holes.js) and what lights what's near it (../lighting.js's holeLight)
// holeOf(row) → { r, disk, axis, jet } | null: a hole's or a quasar's black hole, from its row
//
// GIANT_KINDS: the five forms
// createGiantDrawer(kind, group, { prepare, budget }) → { update(entries, camera, t), shown(), dispose() }
//   entries are lane 2's near entries ({ id, at, size, d, row }); budget a thunk giving
//   universe/budget.js's row (`gargantuan`'s detail, `thingKinds.panels` a Dyson swarm's collectors)
//   - a black hole: the Maw's own drawing at its size (../blackHole.js): its shadow, the far side
//     of its disk bent round it, the disk swirling, hot inside, and its jets
//   - a ringworld arc: a band of land and walls along its arc, lights along its rim
//   - a derelict hulk: a capital ship's, broken amidships, built from the hull's kit (../wrecks.js)
//   - a supergiant: a banded ball and its thin air
//   - a Dyson swarm: its star, half hidden, and a shell of collectors facing it

import * as THREE from 'three';
import { detailLevel } from '../../../lib/detail';
import { dreadnought } from '../places/shipWrecks';
import { TILE, wreckMesh } from '../wrecks';
import { hot } from '../../../lib/three/canvasTexture';
import { KINDS, traitsOf } from '../../expanse/shared/gen';
import { giantK, levelWeights } from '../../expanse/shared/levels';
import { seededRng } from './layout';
import { softDot } from './shapes';
import { blackHoleParts, fadeLight } from '../blackHole';

export const GIANT_KINDS = ['hole', 'arc', 'hulk', 'giant', 'dyson'];
export const QUASAR = Object.freeze({ core: 0.08, disk: 0.6, jet: 1.25, glare: 1.4 }); // (jet: its traits' length, in cores, to the jets' own: things/index.js's drain)
export function holeOf(row) {
  if (row?.kind === 'hole') return { r: row.body, disk: row.size, axis: row.axis, jet: undefined };
  if (row?.kind !== 'quasar') return null;
  const tr = traitsOf(row);
  return { r: row.size * QUASAR.core, disk: row.size * QUASAR.disk, axis: tr.axis, jet: tr.jet * QUASAR.jet };
}
const DETAIL = { low: 0.5, mid: 0.75, high: 1 };
// a giant's hulk: its plan's length (dreadnought, about ninety); its plating repeats with the plan's plates (the
// kit's TILE, as the wreck field's), so the map's panels lie on the plates it is built of
export const HULK = Object.freeze({ length: 92 });
// (the device's detail level, for the maps; a test in Node has no device to ask)
const levelNow = () => {
  try {
    return detailLevel();
  } catch {
    return 'high';
  }
};
const TAU = 2 * Math.PI;
const frac = (x) => x - Math.floor(x);

const fade = (m, opacity = 1) => {
  m.transparent = true;
  m.userData.opacity = opacity;
  m.opacity = 0;
  m.depthWrite = opacity >= 1;
  return m;
};
const glow = (hex, k, opacity = 1, side = THREE.FrontSide) => fade(new THREE.MeshBasicMaterial({ color: hot(hex, k), toneMapped: false, blending: THREE.AdditiveBlending, side }), opacity);
const solid = (o) => fade(new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0.3, ...o }));

// (local frame: x the arc's reference, y the third way, z the axis; the same reference as gen's arcPoints)
function frameOf(axis) {
  const ax = Math.abs(axis[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const c = new THREE.Vector3(axis[1] * ax[2] - axis[2] * ax[1], axis[2] * ax[0] - axis[0] * ax[2], axis[0] * ax[1] - axis[1] * ax[0]).normalize();
  const z = new THREE.Vector3(...axis);
  const y = new THREE.Vector3().crossVectors(z, c);
  return new THREE.Matrix4().makeBasis(c, y, z);
}

function shaded(geometry, a, b, rng, bands = 9) {
  const pos = geometry.attributes.position;
  const ca = new THREE.Color(a);
  const cb = new THREE.Color(b);
  const out = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  const phase = rng() * TAU;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / Math.max(1e-6, geometry.boundingSphere?.radius ?? 1);
    const k = 0.5 + 0.5 * Math.sin(y * bands * Math.PI + phase + 0.6 * Math.sin(y * 23 + phase));
    c.copy(ca).lerp(cb, k);
    out.set([c.r, c.g, c.b], i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(out, 3));
  return geometry;
}

function build(row, detail, panels) {
  const g = new THREE.Group();
  g.name = `gargantuan:${row.id}`;
  const spinning = new THREE.Group(); // (what turns about the axis)
  g.add(spinning);
  const seg = (n) => Math.max(8, Math.round(n * detail));
  const rng = seededRng(row.seed);
  const [c0, c1] = row.colors ?? [];
  const h = holeOf(row);
  let uTime = null;
  if (h) {
    // the Maw's own drawing at this one's size (blackHole.js): its shadow, the plate of bent light
    // round it, the swirling disk about the axis and the jets along it, its light faded in by a
    // constant blend
    uTime = { value: 0 };
    const hole = blackHoleParts({ r: h.r, disk: h.disk, uTime, segments: seg(192), fade: true, jet: h.jet });
    hole.tilt.rotation.x = Math.PI / 2; // (the disk's normal, +y, onto the axis, +z here)
    hole.aim();
    g.add(hole.tilt);
    fade(hole.shadow);
    hole.shadow.userData.traced = true;
    for (const m of hole.lit) m.userData.blend = true;
    for (const m of hole.traced) m.userData.traced = true;
    for (const p of hole.parts) {
      const m = new THREE.Mesh(p.geometry, p.material);
      m.renderOrder = p.order;
      m.frustumCulled = false; // (the plate is turned to the camera in its shader)
      (p.tilted ? hole.tilt : g).add(m);
    }
    if (row.kind === 'quasar') {
      // (the glare of what's falling in: a round glow through its middle, so the shadow in front of it stays black)
      const glare = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), fade(new THREE.MeshBasicMaterial({ map: softDot(), color: hot(KINDS.quasar.color, 0.7), toneMapped: false, blending: THREE.AdditiveBlending }), 0.9));
      glare.scale.setScalar(row.size * QUASAR.glare);
      glare.userData.billboard = true;
      glare.renderOrder = 1;
      g.add(glare);
    }
  } else if (row.kind === 'arc') {
    const band = new THREE.Group();
    band.rotation.z = row.mid - row.span / 2;
    band.add(new THREE.Mesh(new THREE.TorusGeometry(row.size, row.band / 2, 16, seg(240), row.span).scale(1, 1, 1.6), solid({ color: c0 })));
    band.add(new THREE.Mesh(new THREE.TorusGeometry(row.size - row.band * 0.55, row.band * 0.06, 4, seg(240), row.span), glow(c1, 2.4, 0.9)));
    for (const z of [-1, 1]) band.add(new THREE.Mesh(new THREE.TorusGeometry(row.size + row.band * 0.1, row.band * 0.08, 4, seg(240), row.span).translate(0, 0, z * row.band * 0.8), solid({ color: '#5e6168', metalness: 0.6 })));
    g.add(band); // (held where its solid parts are, gen's arcPoints: a band that turned would leave them, and a ship parked by it, behind)
  } else if (row.kind === 'hulk') {
    // a capital ship's hulk built from the hull's kit (places/shipWrecks.js's dreadnought, through wrecks.js), its
    // length the axis's two sizes, in the capsule its solid and its far image are; dead: nothing lit aboard
    const hulk = wreckMesh(dreadnought, { level: levelNow(), detail, scale: (row.size * 2) / HULK.length, repeat: (TILE * row.size * 2) / HULK.length, dead: true, seed: `hulk-${row.seed}` });
    for (const m of hulk.materials) fade(m);
    hulk.group.rotation.set(rng() * Math.PI * 2, -Math.PI / 2, 0, 'YXZ'); // (rolled about its length, then laid along the axis, z)
    g.add(hulk.group);
  } else if (row.kind === 'giant') {
    const geo = new THREE.SphereGeometry(row.size, seg(96), seg(64));
    geo.computeBoundingSphere();
    spinning.add(new THREE.Mesh(shaded(geo, c0, c1, rng), solid({ vertexColors: true, roughness: 0.95, metalness: 0 })));
    g.add(new THREE.Mesh(new THREE.SphereGeometry(row.size * 1.035, seg(64), seg(48)), glow(c0, 0.6, 0.25, THREE.BackSide)));
  } else {
    // a Dyson swarm: its star, and its glow behind, burning through a sparse shell of collectors,
    // each a thin dark panel turned its own way off facing the star, most dark, some catching the
    // light as glints; gaps between them
    g.add(new THREE.Mesh(new THREE.SphereGeometry(row.body, seg(48), seg(32)), glow(c0, 3)));
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), fade(new THREE.MeshBasicMaterial({ map: softDot(), color: hot(c0, 1.6), toneMapped: false, blending: THREE.AdditiveBlending }), 0.8));
    halo.scale.setScalar(row.body * 7);
    halo.userData.billboard = true;
    g.add(halo);
    const n = Math.max(60, Math.round(panels * 0.45));
    const glints = Math.round(n / 12);
    const panel = new THREE.BoxGeometry(1, 0.62, 0.03);
    // (dark panels, lit by the scene at their edges; a glint is a panel catching the star, glowing)
    const mesh = new THREE.InstancedMesh(panel, solid({ color: '#ffffff', metalness: 0.85, roughness: 0.35 }), n - glints);
    const shine = new THREE.InstancedMesh(panel, glow(c0, 1.4, 0.85, THREE.DoubleSide), glints);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const tilt = new THREE.Quaternion();
    const e = new THREE.Euler();
    const p = new THREE.Vector3();
    const s = new THREE.Vector3();
    const Z = new THREE.Vector3(0, 0, 1);
    const tone = new THREE.Color();
    const spacing = row.size * Math.sqrt((4 * Math.PI) / n);
    let dark = 0;
    let lit = 0;
    for (let i = 0; i < n; i++) {
      // (a Fibonacci sphere: even, with room between; each at its own radius in the shell, turned
      // its own way off facing the star)
      const y = 1 - (2 * (i + 0.5)) / n;
      const r = Math.sqrt(1 - y * y);
      const a = i * 2.399963;
      const d = row.size * (0.8 + 0.2 * rng());
      p.set(Math.cos(a) * r * d, y * d, Math.sin(a) * r * d);
      q.setFromUnitVectors(Z, p.clone().normalize().negate());
      tilt.setFromEuler(e.set((rng() - 0.5) * 1.2, (rng() - 0.5) * 1.2, rng() * Math.PI));
      q.multiply(tilt);
      const k = spacing * (0.25 + 0.3 * rng());
      m4.compose(p, q, s.set(k, k, k));
      if (i % 12 === 5 && lit < glints) shine.setMatrixAt(lit++, m4); // (one in twelve catches the star)
      else if (dark < n - glints) {
        mesh.setMatrixAt(dark, m4);
        mesh.setColorAt(dark++, tone.set('#1e1d22').offsetHSL(0, 0, (rng() - 0.5) * 0.06));
      }
    }
    mesh.count = dark;
    shine.count = lit;
    shine.frustumCulled = false;
    spinning.add(shine);
    mesh.frustumCulled = false;
    spinning.add(mesh);
  }
  g.position.set(row.at[0], row.at[1], row.at[2]);
  g.quaternion.setFromRotationMatrix(frameOf(h?.axis ?? row.axis));
  const materials = [];
  g.traverse((o) => o.material && materials.push(o.material));
  return { group: g, spinning, materials, uTime };
}

export function createGiantDrawer(kind, group, { prepare, budget = () => null } = {}) {
  const built = new Map(); // id → { group, spinning, materials }
  let shown = 0;
  let lens = null; // the black hole nearest the camera, of those built
  const lensOut = { id: null, at: null, r: 0, disk: 0, axis: null, k: 0, d: 0 };
  const taken = new Map(); // id → how much of a hole the trace draws (holeLens.js), 0 … 1
  const holes = []; // every black hole built, as what pulls a ship reads them
  const holey = kind === 'hole' || kind === 'quasar';
  const turn = new THREE.Quaternion();
  const under = new THREE.Quaternion();
  return {
    update(entries, camera, t) {
      const seen = new Set();
      shown = 0;
      lens = null;
      holes.length = 0;
      // (the camera's turn as this group has it: the scene turns the whole map by the ship's yaw, and a glow
      // turned by the camera's own alone lies flat across the sky on any heading but the first)
      const facing = camera?.getWorldQuaternion ? camera.getWorldQuaternion(turn).premultiply(group.getWorldQuaternion(under).invert()) : null;
      for (const e of entries) {
        // (a gargantuan by its own reach; a quasar over the last fifth of a near thing's, as drawers.js's kinds)
        const k = kind === 'quasar' ? (e.share > 0 ? levelWeights(e.d, { reach: e.d / e.share }).full : 1) : giantK(e.d, e.row).mesh;
        if (!(k > 0.001)) continue;
        seen.add(e.id);
        if (holey) {
          const h = holeOf(e.row);
          holes.push({ id: e.id, at: e.row.at, r: h.r, disk: h.disk, axis: h.axis, k });
          if (!lens || e.d < lens.d) lens = { id: e.id, d: e.d, at: e.row.at, r: h.r, disk: h.disk, axis: h.axis, k };
        }
        let b = built.get(e.id);
        if (!b) {
          const row = budget() ?? {};
          b = build(e.row, DETAIL[row.gargantuan] ?? 0.75, row.thingKinds?.panels ?? 900);
          built.set(e.id, b);
          group.add(b.group);
          prepare?.(b.group);
        }
        b.group.visible = true;
        // (close in, the trace draws its shadow and its disk instead: those faded out as it comes in, the shadow's
        // sphere gone once it has it, so it doesn't stand in the sky the trace looks up behind the hole)
        const took = taken.get(e.id) ?? 0;
        for (const m of b.materials) {
          const kk = m.userData.traced ? k * (1 - took) : k;
          if (m.userData.blend) {
            fadeLight(m, kk); // (a shader's light, faded by its blend: blackHole.js)
            if (m.userData.depthWhole) m.depthWrite = kk >= 1; // (its disk where it is in depth, once it's whole)
          } else m.opacity = (m.userData.opacity ?? 1) * kk;
          if (m.userData.traced && !m.userData.blend) m.visible = took <= 0.5;
        }
        if (b.uTime) b.uTime.value = t;
        b.spinning.rotation.z = TAU * frac(t / 600);
        b.group.traverse((o) => {
          if (o.userData.billboard && facing) o.quaternion.copy(b.group.quaternion).invert().multiply(facing);
        });
        shown++;
      }
      for (const [id, b] of built)
        if (!seen.has(id)) {
          b.group.removeFromParent();
          b.group.traverse((o) => {
            o.geometry?.dispose();
            o.material?.dispose();
          });
          built.delete(id);
        }
    },
    shown: () => shown,
    lens() {
      if (!lens) return null;
      lensOut.id = lens.id;
      lensOut.at = lens.at;
      lensOut.r = lens.r;
      lensOut.disk = lens.disk;
      lensOut.axis = lens.axis;
      lensOut.k = lens.k;
      lensOut.d = lens.d;
      return lensOut;
    },
    holes: () => holes,
    // how much of one the trace draws (scene.js's bend): its meshes give way to it from the next update
    traced(id, take) {
      if (take > 0) taken.set(id, take);
      else taken.delete(id);
    },
    dispose() {
      lens = null;
      holes.length = 0;
      for (const b of built.values())
        b.group.traverse((o) => {
          o.geometry?.dispose();
          o.material?.dispose();
        });
      for (const b of built.values()) b.group.removeFromParent();
      built.clear();
    },
  };
}
