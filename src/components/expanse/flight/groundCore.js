// The flight's ground on the page, without three.js: which leaves to ask the
// worker for, which answers become meshes this frame (a capped few, so an
// upload never costs a frame), which are shown, which go, and the height
// under the ship. A `sink` makes and frees the meshes and the clutter
// (./ground.js's, on three.js; a fake in the test), so all of this is tested
// in Node.
//
// The leaves are lib/land/flight/quadtree.js's for the middle of the ship's
// 256 m cell (one Map a cell, not a frame); the bookkeeping is
// lib/land/flight/stream.js's (a parent drawn until its children are in);
// the answers come from the worker pool (rt.workers) under WORKER. An
// answer becomes a mesh only when the streamer still wants it (`done`): one
// for ground the ship has left is dropped with its buffers. A leaf's clutter
// shows and hides with the leaf, so a parent's spires and its children's
// never stand twice; and when the sink's `clutterEpoch()` moves on (a kit's
// model come in, ./kitClutter.js), a shown leaf's clutter is put in again,
// REDO a frame, so a code-built stand-in made before the model doesn't stay.
//
// An answer that isn't whole (a buffer the wrong length, a number not
// finite) is dropped and the leaf asked once more, then given up on; a
// worker that dies (the pool replaces it and settles its job with null) costs
// the leaf a try, and three in a row give it up with one warning. A leaf
// given up on is never asked again until a reset, and the coarser leaf over
// its ground stays drawn (stream.js's rule), so a broken leaf is never a
// hole.
//
//   createGroundCore({ workers, sink, spec, tier, touch, sun, warn }) → { update(ship, { uploads }),
//     (`sun`, the way to the sun as [x, y, z], or null: each leaf is asked with its own shade
//     baked, ./horizon.js, from the tier it starts at, kept when the tier is lowered)
//     heightUnder(x, z) → metres | NaN, depthUnder(x, z) → the finest leaf's depth | −1,
//     solidsNear(x, z, y, reach, tall) → [{ x, z, r }] (the clutter a walker there meets, its feet at y),
//     topUnder(x, z, pad, y) → metres | NaN (the ground and the top of every piece of clutter whose solid
//     holds the point: the chase camera's floor),
//     clear(shapes) (capsules { a: [x, z], b?, r } no clutter but a city's solids stands in, for the
//     visit: a crash's furrow and rest), origin(at), setTier(tier), stats() →
//     { leaves, flying, pending, clutter, failed, holes, under, stale (shown leaves whose
//     clutter is older than the kit's last model or the clearings), cleared (rows the
//     clearings took from the leaves shown) }, dispose() }
//   inClearing(x, z, shapes), cutRows(rows, leaf, shapes) → the rows less a clearing's (the
//   very rows where none touches the leaf)
//   (the ship's own ground, its cell's leaf and the whole squares a depth up round it, is asked ahead of
//   everything; then
//   ground nothing has covered yet is covered coarse first: COVER's leaves, lib/land/flight/stream.js's
//   covers, drawn until the wanted leaves under them are in; a cover is never stood on, so the height
//   under the ship is the real ground's or none)
//   wholeAnswer(answer, n) → whether a worker's answer can become a mesh
//   sink: { add(leaf, answer) → mesh, show(mesh, on), remove(mesh),
//     clutterAdd(rows, leaf) → slots, clutterFree(slots), moveTo(at), clutterEpoch?() → a count,
//     extentOf?(kind) → { r, h, b?, core? } as drawn, a row's scale 1 | null }

import { MAX_DEPTH, SPLIT, keyOf, leafOf, leavesFor, sizeAt, terrainSplit, terrainView } from '../../../lib/land/flight/quadtree.js';
import { createLeafStream } from '../../../lib/land/flight/stream.js';
import { heightOn } from '../../../lib/land/flight/sample.js';
import { CLUTTER_KINDS, SOLID } from '../../../lib/land/flight/leafMesh.js';

// a solid kind's size by its index (a row carries the index)
const SOLID_AT = CLUTTER_KINDS.map((k) => SOLID[k] ?? null);

// a clearing's capsule, { a: [x, z], b: [x, z], r } (a circle where a is b): whether (x, z) is in it
const inCapsule = (x, z, { a, b, r }) => {
  const ux = b[0] - a[0], uz = b[1] - a[1];
  const len2 = ux * ux + uz * uz;
  const t = len2 > 0 ? Math.min(1, Math.max(0, ((x - a[0]) * ux + (z - a[1]) * uz) / len2)) : 0;
  const dx = x - (a[0] + ux * t), dz = z - (a[1] + uz * t);
  return dx * dx + dz * dz < r * r;
};
export const inClearing = (x, z, shapes) => shapes.some((c) => inCapsule(x, z, c));

// whether a leaf's square (and `reach` past it) can touch a capsule at all
const touches = (leaf, reach, { a, b, r }) =>
  Math.max(a[0], b[0]) + r >= leaf.x0 - reach && Math.min(a[0], b[0]) - r <= leaf.x0 + leaf.size + reach &&
  Math.max(a[1], b[1]) + r >= leaf.z0 - reach && Math.min(a[1], b[1]) - r <= leaf.z0 + leaf.size + reach;

// a leaf's clutter rows less those standing in a clearing (a city's solids stay: a crash
// flattens a wood, not a tower); the very rows given where nothing of the leaf is in one
export function cutRows(rows, leaf, shapes) {
  if (!rows.length || !shapes.length) return rows;
  const near = shapes.filter((c) => touches(leaf, leaf.size * 0.05, c));
  if (!near.length) return rows;
  const kept = [];
  for (let r = 0; r < rows.length; r += 6) {
    if (!SOLID_AT[rows[r + 5]] && inClearing(rows[r], rows[r + 2], near)) continue;
    for (let k = 0; k < 6; k++) kept.push(rows[r + k]);
  }
  return kept.length === rows.length ? rows : new Float32Array(kept);
}

export const WORKER = 'flight-terrain';
export const IN_FLIGHT = 6;
export const REDO = 4; // shown leaves a frame whose clutter is put in again once a kit's model is in
// the depth a cover is made at: 2 km squares, eight or so over a view (lib/land/flight/stream.js)
export const COVER = 3;
export const UPLOADS_PER_FRAME = { low: 1, mid: 2, high: 3, ultra: 3 };
// vertices a leaf's side: finer ground on the strong tiers
export const gridFor = (tier) => (tier === 'high' || tier === 'ultra' ? 65 : 33);

const CELL = sizeAt(MAX_DEPTH);
// tries a leaf gets: an answer not whole is asked once more; a dead worker, three times
export const TRIES = { bad: 2, error: 3 };

const finite = (a) => {
  for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) return false;
  return true;
};
export function wholeAnswer(a, n) {
  if (!a || a.n !== n) return false;
  const verts = n * n + 4 * n - 4;
  const { positions, normals, indices, heights, clutter, tints = null, climate = null, light = null } = a;
  if (!(positions instanceof Float32Array) || positions.length !== verts * 3) return false;
  if (!(normals instanceof Float32Array) || normals.length !== verts * 3) return false;
  if (!(indices instanceof Uint32Array) || indices.length !== ((n - 1) * (n - 1) + 4 * n - 4) * 6) return false;
  if (!(heights instanceof Float32Array) || heights.length !== n * n) return false;
  if (!(clutter instanceof Float32Array) || clutter.length % 6) return false;
  // (a round planet's leaf: its biomes' tints, four bytes a vertex)
  if (tints !== null && (!(tints instanceof Uint8Array) || tints.length !== verts * 4)) return false;
  if (climate !== null && (!(climate instanceof Uint8Array) || climate.length !== verts * 4)) return false;
  // (on High and Ultra: the ground's own shade, two bytes a vertex, or under a sun that moves its
  // horizon, three, ./horizon.js)
  if (light !== null && (!(light instanceof Uint8Array) || (light.length !== verts * 2 && light.length !== verts * 3))) return false;
  for (let i = 0; i < indices.length; i++) if (indices[i] >= verts) return false;
  return finite(positions) && finite(normals) && finite(heights) && finite(clutter);
}

export function createGroundCore({ workers, sink, spec, tier = 'mid', touch = false, sun = null, warn = (...a) => console.warn(...a) }) {
  // (ground nothing has covered yet, on arrival or after a jump, covered coarse first: COVER's leaves,
  // stream.js's covers, drawn a moment and never stood on)
  // Keep the streaming radius fixed to the camera's fog even if the pace
  // eases the detail later. A gas giant's invisible deck only steers flight.
  const view = terrainView(spec.round ? spec : null, tier, touch);
  const wide = terrainSplit(spec, tier, touch) > SPLIT;
  const stream = createLeafStream({ inFlight: IN_FLIGHT, keep: 2, cover: COVER, covers: wide ? 3 : 2 });
  const n = gridFor(tier);
  let uploads = UPLOADS_PER_FRAME[tier] ?? 2;
  let leafTier = tier;
  let cellKey = null;
  let leaves = new Map();
  let here = null; // the ship's x, z at the last update
  let near = []; // the ship's own leaves, asked first
  // whether the finest wanted leaf under the ship is drawn
  const underShown = () => {
    if (!here) return false;
    for (let d = MAX_DEPTH; d >= 0; d--) {
      const s = sizeAt(d);
      const key = keyOf(d, Math.floor(here[0] / s), Math.floor(here[1] / s));
      if (leaves.has(key)) return Boolean(meshes.get(key)?.shown);
    }
    return false;
  };
  const pending = []; // answers in, not yet meshes: { gen, leaf, answer }
  const meshes = new Map(); // key → { leaf, mesh, answer, shown, slots }
  const tickets = new Map(); // key → the ask its answer must match
  let ticket = 0;
  const fails = new Map(); // key → tries failed in a row
  let clutter = 0;
  let disposed = false;

  // the clearings (clear()): held for the visit; `cut` moves on each time they change
  let clearings = [];
  let cut = 0;
  // (a leaf's clutter as of the clearings: its own rows where none touches it)
  const rowsOf = (m) => {
    if (m.cutAt !== cut) {
      m.rows = cutRows(m.answer.clutter, m.leaf, clearings);
      m.cutAt = cut;
    }
    return m.rows;
  };
  // (rows a clearing took out of the leaves shown)
  const clearedCount = () => {
    let n = 0;
    for (const m of meshes.values()) if (m.shown && m.cutAt === cut) n += (m.answer.clutter.length - m.rows.length) / 6;
    return n;
  };
  // (the kit's epoch and the clearings' together: the moment a shown leaf may have gone stale)
  const kitNow = () => sink.clutterEpoch?.() ?? 0;
  const epochNow = () => `${kitNow()}:${cut}`;
  let redone = epochNow(); // the epoch every shown leaf's clutter is as of
  // (a shown leaf whose clutter went in before the kit's last model, or whose rows a clearing has
  // changed since: put in again REDO a frame; a leaf no clearing reaches keeps its very rows)
  const stale = (m, kit) => m.shown && m.slots && (m.kit !== kit || m.added !== rowsOf(m));
  const staleCount = () => {
    const kit = kitNow();
    let n = 0;
    for (const m of meshes.values()) if (stale(m, kit)) n++;
    return n;
  };
  const show = (m, on) => {
    if (m.shown === on) return;
    m.shown = on;
    sink.show(m.mesh, on);
    if (on && rowsOf(m).length) {
      m.kit = kitNow();
      m.added = rowsOf(m);
      m.slots = sink.clutterAdd(m.added, m.leaf);
      clutter += m.slots.length;
    } else if (!on && m.slots) {
      sink.clutterFree(m.slots);
      clutter -= m.slots.length;
      m.slots = null;
    }
  };
  const free = (key) => {
    const m = meshes.get(key);
    if (!m) return;
    show(m, false);
    sink.remove(m.mesh);
    meshes.delete(key);
  };

  // a try failed: asked again at the next update, or given up on
  const failure = (key, gen, kind) => {
    const n = (fails.get(key) ?? 0) + 1;
    fails.set(key, n);
    stream.failed(key, gen);
    if (n < TRIES[kind]) return;
    stream.block(key);
    warn(`[flight] the ground at ${key} failed ${n} times (${kind === 'bad' ? 'an answer not whole' : 'its worker died'}); the coarser ground stays under it`);
  };

  const ask = (key) => {
    // (a cover isn't one of the wanted leaves: made from its key, as leavesFor makes them)
    const leaf = leaves.get(key) ?? leafOf(...key.split(':').map(Number));
    const gen = stream.gen;
    const mine = ++ticket;
    tickets.set(key, mine);
    stream.began(key, gen);
    // (priority is the depth: the pool takes the lowest first, so coarse
    // ground, which covers the most, comes first, as the streamer asks)
    workers.request(WORKER, { key, priority: near.includes(key) ? -2 : stream.ahead.has(key) ? -1 : leaf.d, spec, leaf, n, tier: leafTier, sun }).then(
      (answer) => {
        // (not ours any more: cancelled, or asked again since)
        if (disposed || tickets.get(key) !== mine) return;
        tickets.delete(key);
        // (null while still ours: the worker died, and the pool made another)
        if (!answer) failure(key, gen, 'error');
        else if (!wholeAnswer(answer, n)) failure(key, gen, 'bad');
        else {
          fails.delete(key);
          pending.push({ gen, leaf, answer });
        }
      },
      () => {
        if (tickets.get(key) !== mine) return;
        tickets.delete(key);
        failure(key, gen, 'error');
      },
    );
  };

  return {
    update(ship, opts = {}) {
      if (disposed) return;
      // the answers in, a few a frame, those still wanted
      let room = opts.uploads ?? uploads;
      while (room > 0 && pending.length) {
        const { gen, leaf, answer } = pending.shift();
        if (!stream.done(leaf.key, gen)) continue;
        meshes.set(leaf.key, { leaf, mesh: sink.add(leaf, answer), answer, shown: false, slots: null, cover: !leaves.has(leaf.key) });
        room--;
      }
      here = [ship.x, ship.z];
      const cx = Math.floor(ship.x / CELL), cz = Math.floor(ship.z / CELL);
      const k = `${cx},${cz}`;
      if (k !== cellKey) {
        cellKey = k;
        const split = terrainSplit(spec, leafTier, touch);
        leaves = leavesFor((cx + 0.5) * CELL, (cz + 0.5) * CELL, { view, split, circular: wide });
        // the ship's own ground, asked ahead of everything: its cell's leaf first, then the rest of the
        // squares a depth up that it and the eight round it lie in (whole squares, so the covers round
        // them fit), nearest first; only those the ground wants at that depth
        const own = new Set();
        for (let dz = -1; dz <= 1; dz++)
          for (let dx = -1; dx <= 1; dx++) {
            const px = Math.floor((cx + dx) / 2), pz = Math.floor((cz + dz) / 2);
            for (let qz = 0; qz < 2; qz++) for (let qx = 0; qx < 2; qx++) own.add(`${px * 2 + qx},${pz * 2 + qz}`);
          }
        near = [...own]
          .map((c) => c.split(',').map(Number))
          .sort((a, b) => Math.hypot(a[0] - cx, a[1] - cz) - Math.hypot(b[0] - cx, b[1] - cz))
          .map(([x, z]) => keyOf(MAX_DEPTH, x, z))
          .filter((k) => leaves.has(k));
      }
      const { ask: asks, drop, cancel } = stream.update(leaves, { first: near });
      for (const key of cancel) {
        tickets.delete(key);
        workers.cancel(WORKER, key);
      }
      for (const key of drop) free(key);
      for (const key of asks) ask(key);
      for (const [key, m] of meshes) {
        // A temporary parent has the same mesh as a regular tile at its
        // depth. When the ship moves away and that depth becomes the target,
        // use the existing triangles for contact instead of leaving a gap.
        if (m.cover && leaves.has(key)) m.cover = false;
        show(m, stream.shows(key));
      }
      // (a kit's model come in since a leaf's clutter went in: that leaf's put in again, a few a frame)
      const epoch = epochNow();
      const kit = kitNow();
      let redo = epoch === redone ? 0 : REDO;
      for (const m of meshes.values()) {
        if (!redo) break;
        if (!stale(m, kit)) continue;
        sink.clutterFree(m.slots);
        clutter -= m.slots.length;
        m.kit = kit;
        m.added = rowsOf(m);
        m.slots = sink.clutterAdd(m.added, m.leaf);
        clutter += m.slots.length;
        redo--;
      }
      // (every shown leaf's clutter as of this epoch: no look till the next)
      if (redo > 0) redone = epoch;
    },

    // how deep the finest leaf shown under (x, z) is, −1 where none is (the
    // checks read it: a walk a long way off has the finest leaves under it)
    depthUnder(x, z) {
      for (let d = MAX_DEPTH; d >= 0; d--) {
        const s = sizeAt(d);
        const m = meshes.get(keyOf(d, Math.floor(x / s), Math.floor(z / s)));
        if (m?.shown && !m.cover) return d;
      }
      return -1;
    },

    // the finest leaf shown under (x, z): what the ship sees is what it
    // hits, a city's towers among it (their tops, inside their footprints,
    // on that leaf and the eight round it)
    heightUnder(x, z) {
      for (let d = MAX_DEPTH; d >= 0; d--) {
        const s = sizeAt(d);
        const ix = Math.floor(x / s), iz = Math.floor(z / s);
        const m = meshes.get(keyOf(d, ix, iz));
        // (a cover is drawn, not stood on: until the ground under it comes, there is none to hit)
        if (!m?.shown || m.cover) continue;
        let h = heightOn(m.leaf, m.answer.heights, m.answer.n, x, z);
        for (let dz = -1; dz <= 1; dz++)
          for (let dx = -1; dx <= 1; dx++) {
            const k = meshes.get(keyOf(d, ix + dx, iz + dz));
            const rows = k?.shown ? rowsOf(k) : null;
            if (!rows) continue;
            for (let r = 0; r < rows.length; r += 6) {
              const solid = SOLID_AT[rows[r + 5]];
              if (!solid) continue;
              const sc = rows[r + 4];
              if (Math.abs(x - rows[r]) < solid.r * sc && Math.abs(z - rows[r + 2]) < solid.r * sc) h = Math.max(h, rows[r + 1] + solid.h * sc);
            }
          }
        return h;
      }
      return NaN;
    },

    // what a camera at (x, y, z) must keep over: the finest leaf shown there
    // and the top of every piece of its clutter (and its eight neighbours')
    // whose solid, `pad` metres wider all round, holds the point: the sink's
    // `extentOf(kind)` as drawn, a row's scale 1 ({ r, h }, a rock, solid from
    // its foot; a tree's { r, h, b, core, cone? }, solid within `core` of its
    // middle from its foot and within `r` from `b` up, so a camera under its
    // crown is under nothing, a `cone`'s top falling to nothing at `r`), a
    // city's towers as SOLID. `y` left out: every top whose
    // footprint covers (x, z). NaN where nothing is shown
    topUnder(x, z, pad = 0, y = Infinity) {
      const extentOf = (kind, x, z) => SOLID_AT[kind] ?? sink.extentOf?.(kind, x, z) ?? null;
      for (let d = MAX_DEPTH; d >= 0; d--) {
        const s = sizeAt(d);
        const ix = Math.floor(x / s), iz = Math.floor(z / s);
        const m = meshes.get(keyOf(d, ix, iz));
        if (!m?.shown || m.cover) continue;
        let h = heightOn(m.leaf, m.answer.heights, m.answer.n, x, z);
        for (let dz = -1; dz <= 1; dz++)
          for (let dx = -1; dx <= 1; dx++) {
            const k = meshes.get(keyOf(d, ix + dx, iz + dz));
            const rows = k?.shown ? rowsOf(k) : null;
            if (!rows) continue;
            for (let r = 0; r < rows.length; r += 6) {
              const e = extentOf(rows[r + 5], rows[r], rows[r + 2]);
              if (!e) continue;
              const sc = rows[r + 4];
              const reach = e.r * sc + pad;
              const ox = x - rows[r], oz = z - rows[r + 2];
              const d2 = ox * ox + oz * oz;
              if (d2 >= reach * reach) continue;
              const core = e.core != null ? e.core * sc + pad : 0;
              const inCore = d2 < core * core;
              const foot = e.b && !inCore ? rows[r + 1] + e.b * sc - pad : -Infinity;
              // (a cone's top falls to nothing at its rim, the pad out from it)
              const fall = e.cone && !inCore ? Math.min(1, Math.max(0, (Math.sqrt(d2) - pad) / (e.r * sc))) : 0;
              if (y >= foot) h = Math.max(h, rows[r + 1] + e.h * sc * (1 - fall));
            }
          }
        return h;
      }
      return NaN;
    },

    // the clutter round (x, z) a walker meets, its feet at y: [{ x, z, r }] in world metres, each
    // piece whose body stands within `reach` and spans the walker's height (a tree by its trunk, its
    // `core`; a rock by its whole footprint), from the finest shown leaf there and its eight
    // neighbours. Nothing is walked through (the owner, 2026-12-15); a crown overhead is walked under
    solidsNear(x, z, y, reach = 30, tall = 2) {
      const out = [];
      const extentOf = (kind, x, z) => SOLID_AT[kind] ?? sink.extentOf?.(kind, x, z) ?? null;
      for (let d = MAX_DEPTH; d >= 0; d--) {
        const s = sizeAt(d);
        const ix = Math.floor(x / s), iz = Math.floor(z / s);
        const m = meshes.get(keyOf(d, ix, iz));
        if (!m?.shown || m.cover) continue;
        for (let dz = -1; dz <= 1; dz++)
          for (let dx = -1; dx <= 1; dx++) {
            const k = meshes.get(keyOf(d, ix + dx, iz + dz));
            const rows = k?.shown ? rowsOf(k) : null;
            if (!rows) continue;
            for (let r = 0; r < rows.length; r += 6) {
              const e = extentOf(rows[r + 5], rows[r], rows[r + 2]);
              if (!e) continue;
              const sc = rows[r + 4];
              const body = (e.core ?? e.r) * sc;
              const ox = x - rows[r], oz = z - rows[r + 2];
              if (ox * ox + oz * oz > (reach + body) ** 2) continue;
              const foot = rows[r + 1];
              if (foot + e.h * sc <= y || foot >= y + tall) continue;
              out.push({ x: rows[r], z: rows[r + 2], r: body });
            }
          }
        return out;
      }
      return out;
    },

    // clearings no clutter stands in, for the visit: capsules { a: [x, z], b: [x, z], r } in
    // world metres (a circle where a is b), the whole set each call; leaves shown already are
    // stale (stats().stale) and put in again as of them, REDO a frame. A crash's arrival sets
    // its strike, furrow and rest here before the ground under them is asked for
    clear(shapes = []) {
      clearings = shapes.map(({ a, b = a, r }) => ({ a: [a[0], a[1]], b: [b[0], b[1]], r }));
      cut++;
    },

    origin(at) {
      sink.moveTo(at);
    },

    // a lower tier when the frames run late: fewer uploads a frame, thinner
    // clutter on the leaves asked from now on (the grid stays: a change
    // there would mean asking for everything again)
    setTier(t) {
      if (terrainSplit(spec, leafTier, touch) !== terrainSplit(spec, t, touch)) cellKey = null;
      leafTier = t;
      uploads = UPLOADS_PER_FRAME[t] ?? uploads;
    },

    // (`holes`: the wanted leaves with nothing drawn over their ground; `under`: whether the finest
    // wanted leaf under the ship is drawn. For the checks: worked out only when asked)
    stats: () => ({ cleared: clearedCount(), leaves: meshes.size, flying: stream.flying.size, pending: pending.length, clutter, failed: stream.blocked.size, holes: stream.holes().length, under: underShown(), stale: staleCount() }),

    dispose() {
      disposed = true;
      for (const key of stream.flying.keys()) workers.cancel(WORKER, key);
      for (const key of [...meshes.keys()]) free(key);
      pending.length = 0;
      fails.clear();
      stream.reset();
      workers.close?.(WORKER);
    },
  };
}
