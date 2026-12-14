// The ground's clutter as the kits' models where the planet names one
// (lib/land/flight/landmarkTables.js's clutterKitOf): a forest's trees, a
// rock world's boulders, drawn through lib/three/kit.js's keyed pools (one
// key a leaf, its LOD1 and its puff far off), in place of ./ground.js's
// code-built shapes for those kinds. Until a kind's model is in, and on low,
// and for a kind the planet has no model for, its rows stay with the
// code-built pools: nothing is ever missing while a file loads, and a model
// that won't load leaves its kind code-built for the flight, said once. Each
// kind come in moves `epoch()` on, so the ground puts the clutter of leaves
// already shown in again (./groundCore.js): a stand-in made before its model
// was in doesn't stand for the leaf's life.
//
// A generated planet's trees and boulders wear its own colours
// (lib/land/flight/floraLook.js): the kit is loaded with the look's
// recolours for its leaves and its rocks, and a tree's far stand-in is a
// puff made in the crown's tones. Generated forests on High and Ultra
// use Astra's forked stems and folded leaf shoots inside 70 or 90 m, then
// simpler branches out to 300 or 365 m. Nearby rocks use the full kit mesh
// with blended normals and scanned grain. Both keep their collision solids.
//
// Under the ground's root, in world metres (the root moves with the
// origin), so its pools sort by the ship's own place.
//
//   createKitClutter(root, { spec, tier, load, makePool, makePuff }) → {
//     add(rows) → { key (null: none taken), rest (the rows it left), kitted },
//     free(key), update(ship), epoch() (a count, on by one as each kind comes in),
//     extent(kindIndex) → { r, h } as the kit draws it (a row's scale 1) | null,
//     settled (a promise: every kind in, or given up on; the flight's prepare waits on it, bounded),
//     stats() → { ready (kinds in), kinds (their names), items, drawn ([full, LOD1, puff]) },
//     kit(pack) → the kit it loaded for a pack (null: none; ./tuftField.js draws the cover's
//     tufts from it), dispose() }
//   rows: the worker's [x, y, z, yaw, scale, kindIndex] each

import { createPool, loadKit } from '../../../lib/three/kit';
import { puffFor } from '../../../lib/three/puffs';
import { byteOf, linearOf, luma } from '../../../lib/colour';
import { soilPalette } from '../../../lib/land/flight/biomeTint';
import { floraLookOf } from '../../../lib/land/flight/floraLook';
import { CLUTTER_KINDS } from '../../../lib/land/flight/leafMesh';
import { clutterKitOf } from '../../../lib/land/flight/landmarkTables';
import { canopyOf, secondTree, understoryOf } from './canopy';
import { astraTreeKit, astraCoverKit, treeFormFor } from './astraTrees';
import { rockKit } from './rockKit';

// [near, mid]: the full model within near, its LOD1 to mid, its puff to
// twice that; the clutter lives on the two finest leaves, within a few
// hundred metres of the ship, its puffs out to 1.8 km where the code-built shapes would still show
const BANDS = [150, 900];
const CAP = 256; // a pool's instances to start (it grows)
const TREE = CLUTTER_KINDS.indexOf('trunk');
const UNDERSTORY = -1;

// The mean daylight colours of Astra's leaf maps in linear light, adjusted
// for the vertex shading on the native foliage and the distant spray map.
// astraTrees uses a quarter of the planet's tint as a multiplier.
const LEAVES = { pine: [0.096, 0.176, 0.015], ash: [0.105, 0.23, 0.023], oak: [0.129, 0.245, 0.02] };
function canopyTones(spec, name, tones) {
  const rgb = LEAVES[treeFormFor(name, spec).leaf];
  return tones.map((tone) => tone.map((v, i) => rgb[i] * (0.76 + 0.24 * v)));
}

// Carry the same mineral colour through all three levels. Dark turquoise
// forest palettes need some neutral stone to keep shadow detail visible.
function rockTint(spec, colour) {
  const mineral = linearOf(soilPalette(spec, { rock: colour }).rock);
  const lift = 0.32 * Math.max(0, 1 - luma(mineral) / 0.14);
  return '#' + mineral.map(v => byteOf(v + (0.37 - v) * lift).toString(16).padStart(2, '0')).join('');
}

// a kit model's solid as drawn at `size`, a row's scale 1: a rock's { r, h }, solid from its foot; a
// tree's (a manifest `trunk`) its trunk, `core`, from its foot and its crown, lib/three/puffs.js's
// sphere of `radius` under its `height`, from `b` up; a crown that reaches the ground (a pine's, a
// bush's) is a `cone`, its top falling from `h` at its middle to nothing at `r`
export function dimsOf({ radius, height, trunk = 0 }, size = 1) {
  const r = radius * size, h = height * size;
  if (!(trunk > 0)) return { r, h };
  const b = Math.max(0, height - 2 * radius) * size;
  const core = Math.min(trunk, 0.3 * radius) * size;
  return b > 0 ? { r, h, b, core } : { r, h, b, core, cone: true };
}

export function createKitClutter(root, { spec, tier = 'mid', touch = false, load = loadKit, makePool = createPool, makePuff = puffFor } = {}) {
  const table = tier === 'low' ? {} : clutterKitOf(spec);
  const look = floraLookOf(spec);
  const puffs = []; // the puffs made here: the kit frees only its own
  const kits = new Map(); // pack → kit
  const kinds = new Map(); // kind index → { pool, size, ready }
  let gone = false;
  let warned = false;
  let next = 0;
  let epoch = 0; // kinds come in, all told
  let last = null; // performance.now() at the last update
  const waits = []; // each kind's loading, settled either way

  const forest = spec.astra && spec.type === 'forest' && table.trunk?.kit === 'naturemega';
  const native = spec.astra && spec.round && !spec.soft && !touch && (tier === 'high' || tier === 'ultra');
  let cover = null;
  const seed = spec.astra?.seed ?? spec.seed;
  const trees = tier === 'high' || tier === 'ultra'
    ? { bands: [155, 530], reach: 2400, shadows: true }
    : { bands: [85, 345], reach: 1250, shadows: false };
  // Keep Astra branches in view for longer on approach. Beyond the
  // second band, shaded crowns carry the canopy to the outer hill tiles.
  const woodland = tier === 'ultra'
    ? { bands: [90, 365], reach: 3000, lod1: true }
    : { bands: [70, 300], reach: 2600, lod1: true };
  const models = Object.entries(table).map(([kind, row]) => [kind, row, CLUTTER_KINDS.indexOf(kind)]).filter(([, , i]) => i >= 0);
  if (forest) models.push(['trunk', understoryOf(table.trunk.name, seed), UNDERSTORY]);
  function species(index, x, z) {
    if (index === TREE && forest && kinds.get(UNDERSTORY)?.ready && secondTree(x, z, seed)) return UNDERSTORY;
    return index;
  }
  for (const [kind, row, index] of models) {
    if (!kits.has(row.kit)) {
      let tint = look?.tints[row.kit];
      if (spec.astra && tint?.Rocks) tint = { ...tint, Rocks: { recolour: rockTint(spec, look.rock) } };
      kits.set(row.kit, load(row.kit, tint ? { tint } : {}));
    }
    const kit = kits.get(row.kit);
    const entry = { pool: null, size: row.size, ready: false, dims: null };
    if (native && kind === 'debris' && row.kit === 'naturemega' && /^(Clover|Fern|Grass|Plant)_/.test(row.name)) {
      cover = entry.astra = astraCoverKit(kit, row.name, spec);
    }
    kinds.set(index, entry);
    const loading = Promise.resolve(kit.manifest)
      .then(() => {
        if (gone) return null;
        // (a tree's puff in the crown's tones, sized as the kit sizes its own: the model's row)
        const model = (look?.tints[row.kit] || forest) && kind === 'trunk' ? kit.info?.(row.name) : null;
        const wood = forest && model?.tones;
        const tones = look?.tones ?? model?.tones;
        const puff = wood
          ? canopyOf(model, row.name, native ? canopyTones(spec, row.name, tones) : tones, seed ^ index)
          : model?.tones ? makePuff(look.tones, { radius: model.radius, height: model.height, trunk: model.trunk, seed: index + 1 }) : null;
        if (puff) puffs.push(puff);
        if (wood && native) {
          entry.astra = astraTreeKit(kit, row.name, spec, tones);
        }
        const stone = native && kind === 'rock';
        if (stone) entry.astra = rockKit(kit, { tier, touch, spec });
        entry.pool = makePool(entry.astra ?? kit, row.name, {
          bands: BANDS, cap: CAP, shadows: false,
          ...(stone ? { bands: [tier === 'ultra' ? 540 : 380, 900], lod1: true, shadows: true } : {}),
          ...(wood ? trees : {}),
          ...(wood && native ? woodland : {}),
          ...(puff ? { puff } : {}),
        });
        root.add(entry.pool.group);
        return entry.pool.ready;
      })
      .then(() => {
        if (gone || !entry.pool) return;
        // (its footprint and height as drawn, a row's scale 1: the chase camera keeps over it)
        const m = kit.info?.(row.name);
        entry.dims = m && Number.isFinite(m.radius) && Number.isFinite(m.height) ? dimsOf(m, entry.size) : null;
        entry.ready = true;
        epoch++;
      })
      .catch((e) => {
        if (warned || gone) return;
        warned = true;
        console.warn(`flight clutter: ${row.kit}/${row.name} won't load (${e?.message ?? e}); its kind stays code-built`);
      });
    waits.push(loading);
  }
  const settled = Promise.all(waits).then(() => undefined);

  return {
    kit: (pack, name) => gone ? null : (cover && pack === table.debris.kit && name === table.debris.name ? cover : kits.get(pack) ?? null),
    add(rows) {
      let kitted = 0;
      const by = new Map(); // kind index → items
      const rest = [];
      for (let r = 0; r < rows.length; r += 6) {
        const index = species(rows[r + 5], rows[r], rows[r + 2]);
        const entry = kinds.get(index);
        if (!entry?.ready) {
          for (let c = 0; c < 6; c++) rest.push(rows[r + c]);
          continue;
        }
        if (!by.has(index)) by.set(index, []);
        by.get(index).push({ x: rows[r], y: rows[r + 1], z: rows[r + 2], yaw: rows[r + 3], scale: rows[r + 4] * entry.size });
        kitted++;
      }
      if (!kitted) return { key: null, rest: rows, kitted: 0 };
      const key = `leaf${next++}`;
      for (const [index, items] of by) kinds.get(index).pool.set(key, items);
      return { key, rest: Float32Array.from(rest), kitted };
    },
    free(key) {
      for (const e of kinds.values()) e.pool?.free(key);
    },
    epoch: () => epoch,
    // a kind's footprint radius and height as the kit draws it, a row's scale 1; null while it's code-built
    extent: (index, x, z) => {
      const e = kinds.get(x == null ? index : species(index, x, z));
      return e?.ready ? e.dims : null;
    },
    settled,
    update(ship) {
      if (gone) return;
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const dt = last == null ? 0 : (now - last) / 1000;
      last = now;
      const camera = { position: { x: ship.x, y: ship.y ?? 0, z: ship.z } };
      for (const e of kinds.values()) e.pool?.update(camera, dt);
    },
    stats() {
      // (`kinds`, the kinds the kit draws: a code-built one of them still drawn once they're in is a stand-in)
      const out = { ready: 0, kinds: [...kinds.keys()].map((i) => i === UNDERSTORY ? 'understory' : CLUTTER_KINDS[i]), items: 0, drawn: [0, 0, 0] };
      for (const e of kinds.values()) {
        if (e.ready) out.ready++;
        out.items += e.pool?.stats?.total ?? 0;
        e.pool?.stats?.levels?.forEach((n, i) => (out.drawn[i] += n));
      }
      return out;
    },
    dispose() {
      gone = true;
      for (const e of kinds.values()) {
        e.pool?.dispose();
        e.astra?.dispose();
      }
      kinds.clear();
      for (const kit of kits.values()) kit.dispose?.();
      kits.clear();
      for (const p of puffs) {
        p.geometry?.dispose?.();
        p.material?.map?.dispose?.();
        p.material?.dispose?.();
      }
      puffs.length = 0;
    },
  };
}
