// The small things of the endless space (gen/things.js's lattice: rocks,
// ice, derelicts, rogue worlds, a thing a 6,000-unit cell at most), and the
// middle layer's wonders but its nebulae: found round the camera by their
// cells, not by looking at every one, then drawn. Within MESH_NEAR of its
// size a thing is a mesh, one instanced draw a kind (none when there are
// none); further out, to THING_DISC, the far layer's disc (discs.js), a
// rocky one lumpy. (The generator's THING_NEAR, 8 sizes, would have a thing
// a disc 440 px across before its mesh came; at 30 the hand-over is at about
// 120 px, and no baseline pose has a thing that near, so none gains a draw
// call: at 100 they had 2 to 17 each.)
// A kind with a drawer of its own (lane 4a's, `drawers`) is handed its rows
// instead and draws them its own way.
// Lane 4a's: a sector's list rows (gen/extras) of a kind drawn near
// (catalogue KINDS[kind].near) are entries too, at where they are now
// (rowAt) within THING_NEAR of their sizes, nearest by the share of that
// reach; and the gargantuans in view (`giants`) within giants.js's mesh
// reach, outside the cap. Each entry carries its generator `row`, and what's
// solid is the catalogue's (rowSolids; a gargantuan's gargantuanKeeps). The
// legacy wonders keep lane 2's own looks, solids and reach: a lane doesn't
// change another's drawing on the way past.
//
// thingsAround(sectorAt, cam, reach, visit): every lattice thing whose cell is
//   within `reach` of the camera; sectorAt(sx, sy, sz) → a loaded sector or null;
//   visit(sector, i, dist) for each, i its index in the sector's ThingSet
// MESH_NEAR (sizes), THING_DISC (units)
// drawnScale(kind) → how big its mesh is drawn, in its sizes (a rock's and an ice shard's is the catalogue's body: its solid)
// pickNear(sectorAt, sectors, cam, { max, t = 0, giants = [] }) → [{ id, kind, at, size, look, row, d }]
//   (a middle-layer wonder's entry has no row: `legacy`, and the wonder itself as `wonder`):
//   things and wonders within MESH_NEAR × their size, list rows within THING_NEAR × theirs, the
//   nearest `max` by the share of their reach, and every gargantuan within its mesh reach
// latticeRow(sector, i) → a lattice thing's generator row (things.js's thingRow), kept with its sector
// createNearThings(group, { drawers = {}, prepare = null, tier }) → { update(rows, camera, t, surfaceTime),
//   warmLattice() for the launch pass, solids() → [{ id, at, r, reach }], surface(id, toward) → { at, out } | null (the drawn surface of a
//   rock or shard facing `toward`: what breaks off it breaks off there), dispose() }

import * as THREE from 'three';
import { SECTOR } from '../../../lib/space/address.js';
import { grained, rockMaterial, stone } from '../../../lib/three/rock';
import { KINDS, lookOf, rowSolids } from '../gen/catalogue';
import { gargantuanKeeps } from '../gen/gargantuans';
import { rowAt } from '../gen/paths';
import { WONDER_DRAWN } from '../gen/tables';
import { THING_BASE, THING_CELLS, THING_KINDS, THING_NEAR, thingRow } from '../gen/things';
import { GIANT } from './giants';
import { THING_DISC } from './levels';

export const MESH_NEAR = 30;
export { THING_DISC }; // (levels.js's, where it's pure)
const CELL = SECTOR / THING_CELLS;
const HALF = SECTOR / 2;
const SLOTS = THING_CELLS ** 3;
// (the middle layer's wonders, near: sectors.js's sizes for them)
const WONDER_NEAR = { pulsar: { r: WONDER_DRAWN.pulsar, color: '#b8f4ff' }, derelict: { r: WONDER_DRAWN.derelict, color: '#6d727c' }, rogue: { r: WONDER_DRAWN.rogue, color: '#4a3f38' } };

// a sector's cell → index in its ThingSet (-1: none), made once a sector
const indexes = new WeakMap();
const indexOf = (sector) => {
  let ix = indexes.get(sector);
  if (!ix) {
    ix = new Int32Array(SLOTS).fill(-1);
    const t = sector.things;
    for (let i = 0; i < t.count; i++) ix[t.slot[i]] = i;
    indexes.set(sector, ix);
  }
  return ix;
};

export function thingsAround(sectorAt, cam, reach, visit) {
  const n = Math.ceil(reach / CELL);
  const lo = cam.map((v) => Math.floor((v + HALF) / CELL) - n);
  const hi = lo.map((v) => v + 2 * n);
  const first = lo.map((v) => Math.floor(v / THING_CELLS));
  const last = hi.map((v) => Math.floor(v / THING_CELLS));
  const width = last[0] - first[0] + 1;
  const height = last[1] - first[1] + 1;
  // Resolve each loaded sector once per query. A missing sector can arrive
  // before the next frame, so only its immutable cell index is kept longer.
  const sectors = [];
  for (let sz = first[2]; sz <= last[2]; sz++)
    for (let sy = first[1]; sy <= last[1]; sy++)
      for (let sx = first[0]; sx <= last[0]; sx++) sectors.push(sectorAt(sx, sy, sz));

  for (let z = lo[2]; z <= hi[2]; z++) {
    const sz = Math.floor(z / THING_CELLS);
    const iz = z - sz * THING_CELLS;
    for (let y = lo[1]; y <= hi[1]; y++) {
      const sy = Math.floor(y / THING_CELLS);
      const iy = y - sy * THING_CELLS;
      const sectorRow = width * ((sy - first[1]) + height * (sz - first[2]));
      const cellRow = THING_CELLS * (iy + THING_CELLS * iz);
      // Consecutive x cells share an index until the row crosses a sector
      // face. Keep visiting in z, y, x order even when a row spans sectors.
      for (let sx = first[0]; sx <= last[0]; sx++) {
        const sector = sectors[sectorRow + sx - first[0]];
        if (!sector?.things?.count) continue;
        const index = indexOf(sector);
        const t = sector.things;
        const o = sector.origin;
        const start = cellRow + Math.max(0, lo[0] - sx * THING_CELLS);
        const end = cellRow + Math.min(THING_CELLS - 1, hi[0] - sx * THING_CELLS);
        for (let slot = start; slot <= end; slot++) {
          const i = index[slot];
          if (i < 0) continue;
          const dx = o[0] + t.at[i * 3] - cam[0];
          const dy = o[1] + t.at[i * 3 + 1] - cam[1];
          const dz = o[2] + t.at[i * 3 + 2] - cam[2];
          const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if (d <= reach + t.size[i]) visit(sector, i, d);
        }
      }
    }
  }
}

const reachFor = Math.max(...THING_KINDS.map((k) => k.size[1])) * MESH_NEAR;

// (a lattice thing's generator row, made once a slot and kept with its sector: its name's seed is ~20 µs)
const rowsOf = new WeakMap();
export const latticeRow = (sector, i) => {
  let m = rowsOf.get(sector);
  if (!m) rowsOf.set(sector, (m = new Map()));
  let r = m.get(i);
  if (!r) m.set(i, (r = thingRow(sector, i)));
  return r;
};
const look = (kind) => {
  const l = lookOf(kind);
  return { color: l.color, lit: l.lit };
};

export function pickNear(sectorAt, sectors, cam, { max, t = 0, giants = [] }) {
  const out = [];
  thingsAround(sectorAt, cam, reachFor, (sector, i, d) => {
    const th = sector.things;
    if (d > th.size[i] * MESH_NEAR) return;
    const k = THING_KINDS[th.kind[i]];
    const o = sector.origin;
    out.push({ id: `${sector.id}:w${THING_BASE + th.slot[i]}`, kind: k.kind, at: [o[0] + th.at[i * 3], o[1] + th.at[i * 3 + 1], o[2] + th.at[i * 3 + 2]], size: th.size[i], look: k.look, d, share: d / (th.size[i] * MESH_NEAR), sector, slot: i });
  });
  for (const s of sectors) {
    for (const w of s.wonders) {
      const wl = WONDER_NEAR[w.kind];
      if (!wl) continue;
      const size = w.size * wl.r;
      const d = Math.hypot(w.at[0] - cam[0], w.at[1] - cam[1], w.at[2] - cam[2]);
      if (d <= size * MESH_NEAR) out.push({ id: w.id, kind: w.kind, at: w.at, size, look: { color: wl.color, lit: w.kind !== 'pulsar' }, d, share: d / (size * MESH_NEAR), legacy: true, wonder: w });
    }
    for (const rows of Object.values(s.extras ?? {}))
      for (const row of rows) {
        if (!KINDS[row.kind]?.near) continue;
        const at = rowAt(row, t);
        const d = Math.hypot(at[0] - cam[0], at[1] - cam[1], at[2] - cam[2]);
        const reach = THING_NEAR * row.size;
        if (d <= reach) out.push({ id: row.id, kind: row.kind, at, size: row.size, look: look(row.kind), d, share: d / reach, row });
      }
  }
  out.sort((a, b) => a.share - b.share);
  if (out.length > max) out.length = max;
  for (const e of out)
    if (e.sector) {
      e.row = latticeRow(e.sector, e.slot);
      e.sector = undefined;
    }
  for (const g of giants) {
    const d = Math.hypot(g.at[0] - cam[0], g.at[1] - cam[1], g.at[2] - cam[2]);
    if (d - g.size <= 1.2 * GIANT.near) out.push({ id: g.id, kind: g.kind, at: g.at, size: g.size, look: look(g.kind), d, row: g });
  }
  return out;
}

// how big a kind's mesh is drawn, in its sizes: a lone rock and an ice shard as big as their solid (the
// catalogue's body, so the ship meets the skin it sees), a derelict at its size, the rest at twice it
export const drawnScale = (kind) => (kind === 'rock' || kind === 'ice' ? KINDS[kind].body : kind === 'derelict' ? 1 : 2);

// (a lumpy shape brought inside the unit sphere, so drawn at its solid's radius not a lump stands past the solid:
// stone()'s lumps reach 1.37 of its radius, an ice shard's 1.65, and a ship parked 4 off the solid sat inside one,
// the camera with it, and saw the sky through the rock's outward faces)
export function withinSolid(geo) {
  geo.computeBoundingSphere();
  const pos = geo.attributes.position;
  let most = 0;
  for (let i = 0; i < pos.count; i++) most = Math.max(most, Math.hypot(pos.getX(i), pos.getY(i), pos.getZ(i)));
  if (most > 1) geo.scale(1 / most, 1 / most, 1 / most);
  geo.computeBoundingSphere();
  return geo;
}

// a kind's shape: rocks and ice lumpy, a derelict a broken hull, a rogue world a ball, a pulsar a bright one
const shapeOf = (kind) => {
  // (a lone rock or ice shard is flown up to and mined, and fills the view: stone()'s finer silhouette and grain)
  if (kind === 'rock') return withinSolid(stone(7, { detail: 7 }));
  if (kind === 'ice') return withinSolid(stone(19, { detail: 7, ice: true }));
  if (kind === 'derelict') {
    const hull = new THREE.CylinderGeometry(0.22, 0.32, 1.6, 7, 1).rotateZ(Math.PI / 2);
    return hull;
  }
  return new THREE.SphereGeometry(0.5, 24, 16);
};
const materialOf = (kind, look, tier) => {
  if (kind === 'rock') return grained(rockMaterial({ tier, stone: true }));
  if (kind === 'ice') return grained(new THREE.MeshStandardMaterial({ color: look.color, roughness: 0.3, metalness: 0.05 }));
  if (!look.lit) return new THREE.MeshBasicMaterial({ color: new THREE.Color(look.color).multiplyScalar(3), toneMapped: false });
  return new THREE.MeshStandardMaterial({ color: look.color, roughness: kind === 'derelict' ? 0.55 : 0.9, metalness: kind === 'derelict' ? 0.6 : 0, flatShading: kind !== 'rogue' });
};

export function createNearThings(group, { drawers = {}, prepare = null, tier = 'mid', max = 96 } = {}) {
  const meshes = new Map(); // kind → InstancedMesh
  const own = new Map(); // kind → a drawer's { update, dispose }
  const solidList = [];
  const drawnAt = new Map(); // (id → { kind, i }: where a lone rock or shard is in its mesh, for surface())
  const probe = new THREE.Mesh(undefined, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const ray = new THREE.Raycaster();
  const inv = new THREE.Matrix4();
  const byKind = new Map();
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const colour = new THREE.Color();

  const meshFor = (kind, look, warm = prepare) => {
    let m = meshes.get(kind);
    if (!m) {
      m = new THREE.InstancedMesh(shapeOf(kind), materialOf(kind, look, tier), max);
      // Instance colour changes the shader; the launch must see the same variant that draws in flight.
      if (kind === 'rock') m.setColorAt(0, colour.set(0xffffff));
      m.name = `things:${kind}`;
      m.count = 0;
      m.visible = false;
      m.frustumCulled = false;
      group.add(m);
      meshes.set(kind, m);
      warm?.(m);
    }
    return m;
  };

  return {
    warmLattice() {
      // The launch compiles even hidden meshes; empty pools add no draws in space.
      for (const kind of ['rock', 'ice']) if (!drawers[kind]) meshFor(kind, look(kind), null);
    },
    update(rows, camera, t, surfaceTime = t) {
      byKind.clear();
      for (const r of rows) {
        let l = byKind.get(r.kind);
        if (!l) byKind.set(r.kind, (l = []));
        l.push(r);
      }
      for (const [kind, d] of own) if (!byKind.has(kind)) d.update([], camera, t, surfaceTime);
      for (const m of meshes.values()) {
        m.count = 0;
        m.visible = false;
      }
      solidList.length = 0;
      drawnAt.clear();
      for (const [kind, list] of byKind) {
        if (drawers[kind]) {
          let d = own.get(kind);
          if (!d) own.set(kind, (d = drawers[kind](group, { prepare, tier })));
          d.update(list, camera, t, surfaceTime);
        } else {
          const m = meshFor(kind, list[0].look);
          list.forEach((r, i) => {
            if (i >= max) return;
            // (each turned its own way, from its place, and turning slowly)
            const h = Math.sin(r.at[0] * 12.9898 + r.at[2] * 78.233) * 43758.5453;
            const f = h - Math.floor(h);
            e.set(f * 6.283, f * 17.3 + t * 0.02 * (f - 0.5), f * 3.1);
            q.setFromEuler(e);
            s.setScalar(r.size * drawnScale(kind));
            m.setMatrixAt(i, m4.compose(p.set(r.at[0], r.at[1], r.at[2]), q, s));
            if (kind === 'rock') m.setColorAt(i, colour.set(r.look.color).offsetHSL(0, 0, (f - 0.5) * 0.12));
            if (r.id != null) drawnAt.set(r.id, { kind, i });
          });
          m.count = Math.min(list.length, max);
          m.visible = m.count > 0;
          m.instanceMatrix.needsUpdate = true;
          if (m.instanceColor) m.instanceColor.needsUpdate = true;
        }
        for (const r of list) {
          if (!r.row) solidList.push({ id: r.id, at: r.at, r: r.size, reach: r.size * 1.2 }); // (a legacy wonder: lane 2's)
          else if (r.row.gargantuan) for (const k of gargantuanKeeps(r.row)) solidList.push({ id: r.id, at: k.at, r: k.r, reach: k.r * 1.2 });
          else for (const so of rowSolids(r.row, r.at)) solidList.push(so);
        }
      }
    },
    solids: () => solidList,
    // the point of a drawn thing's surface facing `toward`, and the way out of it there: what breaks off a lone
    // rock breaks off where it's drawn, not off its solid round it (its lumps sit inside that: withinSolid)
    surface(id, toward) {
      const d = drawnAt.get(id);
      const m = d && meshes.get(d.kind);
      if (!m || d.i >= m.count) return null;
      m.getMatrixAt(d.i, m4);
      inv.copy(m4).invert();
      const from = p.set(toward[0], toward[1], toward[2]).applyMatrix4(inv);
      const len = from.length();
      if (!(len > 0)) return null;
      probe.geometry = m.geometry;
      ray.set(from, from.clone().multiplyScalar(-1 / len));
      ray.far = len;
      const hit = ray.intersectObject(probe, false)[0];
      if (!hit) return null;
      const at = hit.point.applyMatrix4(m4);
      const centre = new THREE.Vector3().setFromMatrixPosition(m4);
      const out = at.clone().sub(centre).normalize();
      return { at: at.toArray(), out: out.toArray() };
    },
    dispose() {
      for (const m of meshes.values()) {
        m.removeFromParent();
        m.geometry.dispose();
        m.material.dispose();
        m.dispose();
      }
      meshes.clear();
      for (const d of own.values()) d.dispose();
      own.clear();
      solidList.length = 0;
    },
  };
}
