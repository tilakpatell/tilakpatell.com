// A generated world's ground cover thick round the eye (lib/land/flight/tufts.js):
// the cover's own model, the kit's (./kitClutter.js loaded it, recoloured),
// and blades in two levels of detail (./tuftGrass.js). A grass cover grows just
// the blades here. Its heavier kit model stays in the sparse clutter.
// A tuft per 3 m cell within 90 m on High and Ultra, lighter blades within
// 20 m on Mid and a touch screen, thinning toward the edge, none on Low. Made a 30 m chunk at a
// time by the terrain worker under groundCore's WORKER, asked behind every
// leaf, cover and map raster (TUFT_PRIORITY), one at a time: the pool never
// stops a job it has started, so a leaf asked waits one short tuft job at
// most, whatever else is queued. A chunk the eye leaves a chunk behind is
// dropped, its ask cancelled, its tufts gone the same frame. A chunk is
// shown only over the finest ground (`depthUnder` MAX_DEPTH at its corners):
// never on a stale parent or one of the stream's covers, which stand off it.
// None while the eye is higher over the ground than the radius (nothing
// would be in it) or faster than TUFT_FAST (a tuft would be a smear):
// nothing is asked or drawn then. A crash's way (`clear`, ./ground.js's
// onClear: its capsules and circles, held for the visit) takes the tufts in
// it, by groundCore's own inClearing, so a tree and a tuft go by one shape;
// a chunk that comes in later is cleared as it is drawn. Drawn in two instanced levels: the full model within
// tuftFull (20 m, Mid's 10), its LOD1 beyond, each tuft scaled in over the last metres
// before its own `appear` (none blinks into place). They take the ground's
// shadows and cast none, and are no solids: nothing stands on them.
//
// Under the ground's root, in world metres, as the kit's clutter is.
//
//   createTuftField(root, { workers, spec, tier, touch, n, kitOf, depthUnder, heightUnder }) → {
//     update(ship), setWind(t, strength), stats() → { chunks, flying, waiting (chunks wanted and not yet in), drawn: [full, lod1], grass, grassFar, tris,
//       landed (chunks come in), jobMs, jobMax (the worker's time on one, mean and most) },
//     dispose() }
//   kitOf(pack) → the kit ./kitClutter.js loaded (null: none, no tufts)
//   depthUnder(x, z) → the drawn leaf's depth there, heightUnder(x, z) → its height (./groundCore.js's)
//   ship: { x, z, y?, speed? } (the eye)

import * as THREE from 'three';
import { clutterKitOf } from '../../../lib/land/flight/landmarkTables';
import { TUFT, fadeOf, grassBase, tuftBase, tuftFull, tuftRadius } from '../../../lib/land/flight/tufts';
import { WORKER, inClearing } from './groundCore';
import { tuftGrass } from './tuftGrass';
import { MAX_DEPTH } from '../../../lib/land/flight/quadtree';

// behind the ground's leaves (their depth, 0…6), its covers and the map's rasters (20)
export const TUFT_PRIORITY = 30;
export const TUFT_FLYING = 1;
export const TUFT_FAST = 150; // m/s
const MOVE = 0.5; // metres the eye moves before the tufts are written again
const JUMP = 500; // metres in a frame that are a jump, not flight
const CAP = 512; // a level's instances to start (it grows by half again)

const keyOf = (ix, iz) => `tuft:${ix}:${iz}`;

export function createTuftField(root, { workers, spec, tier = 'mid', touch = false, n = 33, kitOf = () => null, depthUnder = () => MAX_DEPTH, heightUnder = () => NaN } = {}) {
  const full = tuftFull(tier, touch);
  const base = grassBase(spec, tier);
  const kitShare = base ? tuftBase(spec, tier, touch) / base : 0;
  const row = base > 0 ? clutterKitOf(spec)?.debris : null;
  const grassOnly = row && (!kitShare || row.name.startsWith('Grass_'));
  const flowering = /^(Plant|Clover)_/.test(row?.name);
  const kit = row && !grassOnly ? kitOf(row.kit, row.name) : null;
  const grass = grassOnly || kit ? tuftGrass(spec, tier, touch, heightUnder) : null;
  const radius = tuftRadius(tier, touch);
  const chunks = new Map(); // key → { ix, iz, rows: Float32Array | null, fine: on the finest ground }
  const flying = new Set();
  const levels = [null, null]; // [{ parts, meshes, tris }], once the model is in
  const last = { x: Infinity, z: Infinity };
  const moved = { x: NaN, z: NaN, t: 0 }; // where the eye was a frame ago, and when
  const drawn = [0, 0];
  let waiting = 0; // chunks within the radius not yet in
  let clearings = []; // a crash's way: [{ a, b, r }], groundCore's shapes
  const jobs = { landed: 0, timed: 0, ms: 0, max: 0 }; // chunks come in, and the worker's time on them
  let dirty = false;
  let gone = false;
  let capacity = CAP;

  const group = new THREE.Group();
  group.name = 'flight-tufts';
  if (grass) {
    group.add(grass.mesh);
    if (grass.farMesh) group.add(grass.farMesh);
    root.add(group);
  }

  function make(lvl, part, i) {
    const mesh = new THREE.InstancedMesh(part.geometry, part.material, capacity);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    mesh.visible = false;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.frustumCulled = true;
    mesh.name = `tuft:${row.name}:${lvl}:${i}`;
    group.add(mesh);
    return mesh;
  }
  const trisOf = (parts) => parts.reduce((t, p) => t + (p.geometry.index ? p.geometry.index.count : p.geometry.attributes.position.count) / 3, 0);

  if (kit) {
    Promise.resolve(kit.manifest)
      .then(() => Promise.all([kit.model(row.name), kit.lod1(row.name)]))
      .then(([model, lod1]) => {
        if (gone) return;
        [model.parts, lod1].forEach((parts, lvl) => {
          levels[lvl] = { parts, meshes: parts.map((p, i) => make(lvl, p, i)), tris: trisOf(parts) };
        });
        dirty = true;
      })
      .catch((e) => console.warn(`flight tufts: ${row.kit}/${row.name} won't load (${e?.message ?? e}); no tufts`));
  }

  function ask(c, key) {
    flying.add(key);
    workers.request(WORKER, { type: 'tufts', key, priority: TUFT_PRIORITY, spec, chunk: { ix: c.ix, iz: c.iz }, tier, n, touch }).then(
      (a) => {
        if (!flying.delete(key) || gone) return;
        const kept = chunks.get(key);
        if (!kept) return;
        kept.rows = a?.tufts instanceof Float32Array ? a.tufts : new Float32Array(0);
        dirty = true;
        jobs.landed++;
        if (Number.isFinite(a?.ms)) {
          jobs.ms += a.ms;
          jobs.timed++;
          jobs.max = Math.max(jobs.max, a.ms);
        }
      },
      () => {
        flying.delete(key);
        const kept = chunks.get(key);
        if (kept) kept.rows = new Float32Array(0);
      },
    );
  }

  // the chunks within the radius, nearest first; those past it and a chunk on are let go
  function stream(x, z) {
    const reach = Math.ceil(radius / TUFT.chunk) + 1;
    const cx = Math.floor(x / TUFT.chunk), cz = Math.floor(z / TUFT.chunk);
    const near = (ix, iz) => {
      const dx = Math.max(ix * TUFT.chunk - x, 0, x - (ix + 1) * TUFT.chunk), dz = Math.max(iz * TUFT.chunk - z, 0, z - (iz + 1) * TUFT.chunk);
      return Math.hypot(dx, dz);
    };
    for (const [key, c] of chunks) {
      if (near(c.ix, c.iz) <= radius + TUFT.chunk) continue;
      chunks.delete(key);
      if (flying.delete(key)) workers.cancel(WORKER, key);
      dirty = true;
    }
    const want = [];
    for (let iz = cz - reach; iz <= cz + reach; iz++)
      for (let ix = cx - reach; ix <= cx + reach; ix++) {
        const d = near(ix, iz);
        if (d < radius && !chunks.has(keyOf(ix, iz))) want.push({ ix, iz, d });
      }
    want.sort((a, b) => a.d - b.d);
    waiting = want.length + flying.size;
    for (const c of want) {
      if (flying.size >= TUFT_FLYING) break;
      const key = keyOf(c.ix, c.iz);
      chunks.set(key, { ix: c.ix, iz: c.iz, rows: null, fine: false });
      ask(c, key);
    }
  }

  // (a chunk over the finest ground at its four corners, a hair inside: its tufts stand on that leaf)
  const C = TUFT.chunk;
  function fineness() {
    for (const c of chunks.values()) {
      if (!c.rows) continue;
      const x0 = c.ix * C + 0.01, z0 = c.iz * C + 0.01, x1 = x0 + C - 0.02, z1 = z0 + C - 0.02;
      const fine = depthUnder(x0, z0) === MAX_DEPTH && depthUnder(x1, z0) === MAX_DEPTH && depthUnder(x0, z1) === MAX_DEPTH && depthUnder(x1, z1) === MAX_DEPTH;
      if (fine !== c.fine) {
        c.slopes = null;
        dirty = true;
      }
      c.fine = fine;
    }
  }

  const item = new THREE.Matrix4();
  const out = new THREE.Matrix4();
  function grow(need) {
    if (need <= capacity) return;
    while (capacity < need) capacity = Math.ceil(capacity * 1.5);
    for (const [lvl, level] of levels.entries()) {
      if (!level) continue;
      level.meshes = level.meshes.map((old, i) => {
        group.remove(old);
        old.dispose();
        return make(lvl, level.parts[i], i);
      });
    }
  }

  function write(x, z) {
    const list = [[], []];
    for (const c of chunks.values()) {
      const r = c.rows;
      if (!r || !c.fine) continue;
      for (let i = 0; i < r.length; i += 6) {
        const d = Math.hypot(r[i] - x, r[i + 2] - z);
        const f = fadeOf(d, r[i + 5]);
        if (f <= 0) continue;
        if (clearings.length && inClearing(r[i], r[i + 2], clearings)) continue;
        grass.add(c, i, d);
        // Limit expensive plant models independently from grass on tablets.
        if (!kit || (kitShare < 1 && (r[i + 3] * 127) % 1 >= kitShare)) continue;
        // Keep the fern floor. Flowers occupy one in three patches, chosen
        // from the low bits of each cell's seeded yaw at both detail levels.
        if (!flowering || Math.floor(r[i + 3] * 65536) % 3 === 0) list[d < full ? 0 : 1].push(i, c);
      }
    }
    grass.finish();
    if (!levels[0] || !levels[1]) return;
    // A decorative Astra plant grows to its own metre height. The scattered
    // clutter still fills the kit's established footprint for camera contact.
    const size = kit.tuftScale ?? row.size ?? 1;
    grow(Math.max(list[0].length, list[1].length) / 2);
    for (let lvl = 0; lvl < 2; lvl++) {
      const level = levels[lvl];
      const at = list[lvl];
      for (let k = 0; k < at.length; k += 2) {
        const i = at[k], r = at[k + 1].rows;
        const d = Math.hypot(r[i] - x, r[i + 2] - z);
        const s = r[i + 4] * size * fadeOf(d, r[i + 5]);
        const cy = Math.cos(r[i + 3]), sy = Math.sin(r[i + 3]);
        item.set(cy * s, 0, sy * s, r[i], 0, s, 0, r[i + 1], -sy * s, 0, cy * s, r[i + 2], 0, 0, 0, 1);
        for (let p = 0; p < level.parts.length; p++) {
          out.multiplyMatrices(item, level.parts[p].local);
          out.toArray(level.meshes[p].instanceMatrix.array, (k / 2) * 16);
        }
      }
      drawn[lvl] = at.length / 2;
      for (const m of level.meshes) {
        m.count = drawn[lvl];
        m.visible = drawn[lvl] > 0;
        m.instanceMatrix.needsUpdate = true;
        m.boundingSphere = null;
      }
    }
  }

  function hide() {
    grass.finish();
    for (let lvl = 0; lvl < 2; lvl++) {
      drawn[lvl] = 0;
      for (const m of levels[lvl]?.meshes ?? []) {
        m.count = 0;
        m.visible = false;
      }
    }
    dirty = true;
  }

  return {
    group,
    setWind(t, strength) {
      grass?.setWind(t, strength);
    },
    update(ship) {
      if (gone || !grass || !ship) return;
      // (too high or too fast: none drawn, none asked, till the eye comes down or slows)
      // (the speed as flown, frame to frame, or as the ship says, whichever is more)
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const dt = (now - moved.t) / 1000;
      const step = Number.isFinite(moved.x) ? Math.hypot(ship.x - moved.x, ship.z - moved.z) : 0;
      // (a jump, a respawn or a rebase is no flight: past JUMP in a frame, not counted)
      const flown = dt > 0 && step < JUMP ? step / dt : 0;
      moved.x = ship.x;
      moved.z = ship.z;
      moved.t = now;
      const h = heightUnder(ship.x, ship.z);
      const off = Math.max(ship.speed ?? 0, flown) > TUFT_FAST || (Number.isFinite(h) && Number.isFinite(ship.y) && ship.y - h > radius);
      if (off) {
        if (drawn[0] || drawn[1] || grass.mesh.count || grass.farMesh?.count) hide();
        return;
      }
      stream(ship.x, ship.z);
      fineness();
      if (!dirty && Math.hypot(ship.x - last.x, ship.z - last.z) < MOVE) return;
      last.x = ship.x;
      last.z = ship.z;
      dirty = false;
      write(ship.x, ship.z);
    },
    clear(shapes = []) {
      clearings = shapes;
      dirty = true;
    },
    stats() {
      const tris = (levels[0]?.tris ?? 0) * drawn[0] + (levels[1]?.tris ?? 0) * drawn[1] + (grass?.triangles() ?? 0);
      return { chunks: chunks.size, flying: flying.size, waiting, drawn: [...drawn], grass: grass?.mesh.count ?? 0, grassFar: grass?.farMesh?.count ?? 0, tris: Math.round(tris), landed: jobs.landed, jobMs: jobs.timed ? Math.round((jobs.ms / jobs.timed) * 100) / 100 : 0, jobMax: Math.round(jobs.max * 100) / 100, clearings: clearings.length };
    },
    dispose() {
      gone = true;
      for (const key of flying) workers.cancel(WORKER, key);
      flying.clear();
      chunks.clear();
      grass?.dispose();
      for (const level of levels) for (const m of level?.meshes ?? []) m.dispose();
      root.remove(group);
    },
  };
}
