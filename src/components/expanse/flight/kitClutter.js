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
// puff made in the crown's tones. A generated forest is a stand of Astra's
// eighteen trees, each chosen where it stands by its climate
// (./woodlandRules.js) and drawn at its own height and spread on every tier:
// forked stems and folded leaf shoots near, simpler branches past them, a
// shaded crown beyond, in the tier's ranges (STANDS), swaying in the wind.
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
import { clutterKitOf, TREE_HEIGHT } from '../../../lib/land/flight/landmarkTables';
import { canopyOf } from './canopy';
import { astraCoverKit, astraFormKit, crownTones } from './astraTrees';
import { rockKit } from './rockKit';
import { climateOf } from './woodlandClimate';
import { FORM_HEIGHT, TREE_FORMS, standOf } from './woodlandRules';

// [near, mid]: the full model within near, its LOD1 to mid, its puff to
// twice that; the clutter lives on the two finest leaves, within a few
// hundred metres of the ship, its puffs out to 1.8 km where the code-built shapes would still show
const BANDS = [150, 900];
const CAP = 256; // a pool's instances to start (it grows)
const TREE = CLUTTER_KINDS.indexOf('trunk');
const FORM = -1; // a stand's forms are kinds of their own, below the planet's: form i is FORM - i
// A stand's ranges by tier: [its full branches to, its simpler ones to], its
// shaded crowns to `reach`. The terrain plants trees out to its depth-4
// leaves on High and Ultra (some 3.7 and 4.2 km) and its depth-5 ones below
// (1.6 km), so a reach is where the rows end; nothing is drawn fake past it.
// Every level's near trees cast shadows where its light draws them: a level
// cuts ranges and map sizes, never a tree's shadow.
export const STANDS = {
  ultra: { bands: [120, 420], reach: 4200, shadows: true },
  high: { bands: [90, 365], reach: 3700, shadows: true },
  mid: { bands: [55, 240], reach: 1650, shadows: true },
  low: { bands: [35, 160], reach: 1650, shadows: true },
};
const GREENS = [[0.05, 0.12, 0.04], [0.1, 0.22, 0.07]]; // a crown's tones where the planet names none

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

const reducedMotion = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

export function createKitClutter(root, { spec, tier = 'mid', touch = false, load = loadKit, makePool = createPool, makePuff = puffFor, climate = climateOf, still = reducedMotion() } = {}) {
  const own = clutterKitOf(spec);
  // (a generated forest's trees are Astra's on every tier; Low keeps the code-built shapes for the rest)
  const wooded = Boolean(spec.astra && spec.type === 'forest' && own.trunk?.kit === 'naturemega');
  const table = tier === 'low' ? {} : wooded ? Object.fromEntries(Object.entries(own).filter(([kind]) => kind !== 'trunk')) : own;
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

  const native = spec.astra && spec.round && !spec.soft && !touch && (tier === 'high' || tier === 'ultra');
  let cover = null;
  const seed = spec.astra?.seed ?? spec.seed;
  const models = Object.entries(table).map(([kind, row]) => [kind, row, CLUTTER_KINDS.indexOf(kind)]).filter(([, , i]) => i >= 0);

  // A generated forest's stand: the flight's trees stand some four times
  // life, the planet's own tree height over the forms' mean, each form
  // keeping its share of that. A tree's species is fixed where it is planted
  // (its height known there), and remembered for the camera's clearance.
  const stand = wooded ? standOf(spec, { sample: climate(spec), scale: (TREE_HEIGHT[own.trunk.name] * own.trunk.size) / FORM_HEIGHT }) : null;
  const tones = look?.tones ?? GREENS;
  const wind = { time: { value: 0 }, strength: 1 + (spec.weather?.amount ?? 0) };
  const planted = new Map(); // 'x,z' → the form's kind, while its leaf is shown
  const leaves = new Map(); // a leaf's key → its trees' places
  const woodKit = { pack: 'astra/woodland', manifest: Promise.resolve() };
  function plant(i) {
    const form = TREE_FORMS[i];
    const model = { radius: form.r * stand.scale, height: form.h * stand.scale, trunk: form.trunk * stand.scale };
    const entry = { pool: null, size: 1, ready: false, dims: null, astra: astraFormKit(woodKit, form, tones, { scale: stand.scale, tier, wind }) };
    kinds.set(FORM - i, entry);
    const puff = canopyOf(model, form.conifer ? 'Pine' : 'Broadleaf', crownTones(form.leaf, tones), seed ^ (i + 1));
    puffs.push(puff);
    entry.pool = makePool(entry.astra, form.slug, { cap: CAP, lod1: true, puff, ...STANDS[tier] ?? STANDS.mid });
    root.add(entry.pool.group);
    const loading = Promise.resolve(entry.pool.ready)
      .then(() => {
        if (gone) return;
        // (solid at its stem and in its crown, from where the crown starts)
        entry.dims = { r: model.radius, h: model.height, b: form.base * stand.scale, core: Math.min(model.trunk, 0.3 * model.radius), ...(form.base > 0 ? {} : { cone: true }) };
        entry.ready = true;
        epoch++;
      })
      .catch((e) => {
        if (warned || gone) return;
        warned = true;
        console.warn(`flight clutter: the woodland's ${form.slug} won't load (${e?.message ?? e}); its trees stay code-built`);
      });
    return loading;
  }
  if (stand) for (const i of stand.forms()) waits.push(plant(i));
  // a row's kind as it is drawn: a tree on a stand is its form's (planted on first sight, the rule's
  // rarer forms included); `y` where it is known, else where it was planted
  function species(index, x, z, y = null) {
    if (index !== TREE || !stand) return index;
    const at = `${x},${z}`;
    if (y == null) return planted.get(at) ?? FORM - stand.pick(x, z);
    const kind = FORM - stand.pick(x, z, y);
    if (!kinds.has(kind) && !gone) plant(FORM - kind);
    return kind;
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
        const model = look?.tints[row.kit] && kind === 'trunk' ? kit.info?.(row.name) : null;
        const puff = model?.tones ? makePuff(look.tones, { radius: model.radius, height: model.height, trunk: model.trunk, seed: index + 1 }) : null;
        if (puff) puffs.push(puff);
        // (a near rock in its own smoothed mesh and scanned grain, kept full for longer: ./rockKit.js)
        const stone = native && kind === 'rock';
        if (stone) entry.astra = rockKit(kit, { tier, touch, spec });
        entry.pool = makePool(entry.astra ?? kit, row.name, {
          bands: BANDS, cap: CAP, shadows: false,
          ...(stone ? { bands: [tier === 'ultra' ? 540 : 380, 900], lod1: true, shadows: true } : {}),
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
      const places = [];
      for (let r = 0; r < rows.length; r += 6) {
        const index = species(rows[r + 5], rows[r], rows[r + 2], rows[r + 1]);
        if (index <= FORM) {
          const at = `${rows[r]},${rows[r + 2]}`;
          planted.set(at, index);
          places.push(at);
        }
        const entry = kinds.get(index);
        if (!entry?.ready) {
          for (let c = 0; c < 6; c++) rest.push(rows[r + c]);
          continue;
        }
        if (!by.has(index)) by.set(index, []);
        by.get(index).push({ x: rows[r], y: rows[r + 1], z: rows[r + 2], yaw: rows[r + 3], scale: rows[r + 4] * entry.size });
        kitted++;
      }
      if (!kitted) {
        for (const at of places) planted.delete(at);
        return { key: null, rest: rows, kitted: 0 };
      }
      const key = `leaf${next++}`;
      if (places.length) leaves.set(key, places);
      for (const [index, items] of by) kinds.get(index).pool.set(key, items);
      return { key, rest: Float32Array.from(rest), kitted };
    },
    free(key) {
      for (const e of kinds.values()) e.pool?.free(key);
      for (const at of leaves.get(key) ?? []) planted.delete(at);
      leaves.delete(key);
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
      // (the one clock every crown sways by; still where the visitor asks for less motion)
      if (!still) wind.time.value += dt;
      const camera = { position: { x: ship.x, y: ship.y ?? 0, z: ship.z } };
      for (const e of kinds.values()) e.pool?.update(camera, dt);
    },
    stats() {
      // (`kinds`, the kinds the kit draws: a code-built one of them still drawn once they're in is a stand-in)
      const out = { ready: 0, kinds: [...kinds.keys()].map((i) => i <= FORM ? TREE_FORMS[FORM - i].slug : CLUTTER_KINDS[i]), items: 0, drawn: [0, 0, 0] };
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
      planted.clear();
      leaves.clear();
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
