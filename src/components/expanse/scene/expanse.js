// The endless space on the universe map: one 3D space of generated sectors
// (gen/space.js's fullSector) in every direction, the hand-made core
// included (its keep-outs keep generation off the site's own places), with
// no rim, no floating origin and no edge. The map draws round the camera
// every frame (universe/relative.js), so everything here sits where it is
// in the map, however far out.
//
// - Loading: the 3 × 3 × 3 sectors round the camera (runtime/chunkGrid3.js),
//   nearest and ahead first, made in the worker pool (gen/job.js), taken in
//   on the main thread a few at a time within the budget's milliseconds.
// - Drawing: each sector's stars are a slot of the far layer's one draw
//   (universe/farStars.js); the sectors past them, a ring further out, are
//   the starfield beyond, each sector's biggest stars; within the far plane
//   every body is a disc of its true size (discs.js); inside a system's reach
//   it's built whole (near.js), its star lighting what's near it.
// - Swapping: when the camera crosses into a sector, what the new centre
//   needs is staged hidden and shown in one frame once it's all in, the old
//   ones drawing till then; a place with nothing before it (the first, or
//   after a jump) fades in over half a second.
//
// createExpanse(parent, { universe, tier, workers, far, budget, prepare, onSector, keyed, drawNebula, drawers, stars, dress, space, disturb })
//   budget: universe/budget.js's row; stars: the hand-made stars (lighting.js's), lit beside the built ones
//   drawNebula(w) → { object?, dispose() }: a middle-layer nebula drawn while its sector holds a
//   slot, dispose()d when it gives it back (the universe's one nebula renderer:
//   universe/nebula/expanse.js; null, the default, draws none); drawers: nearThings.js's, a kind's own drawing;
//   dress: near.js's, each built planet and moon handed through it (null: built as they are)
//   space(at) → { colour, k } | null: the light of space at a point (the universe map's sky/place.js),
//   which a world with no star shows by (rogues.js; none: the plain night sky's)
//   disturb: where a world something has disturbed is, near.js's and discs.js's (universe/cataclysm/cosmos.js, and the
//   Maw's tearing, universe/mawEats.js; null, none); a star it calls gone has its far speck put out too (far.setSpeck);
//   a near thing, rogue or gargantuan where its optional eaten(at) says so is not drawn, solid or handed to things()
//   → { root, update({ camera, ship, t, dt, now, hidden }), loaded(), sector(), sectors(),
//       nearestSystem(at), things(), stars(), solids(), surface(id, toward), bodies(), rings(), setStep(step, floor), pops(), workMs(), reload(key), dispose() }
//   bodies() → near.js's: the built planets and moons, each with its body, row and system
//   things() → [{ id, kind, at, size, row, … }]: the near things drawn this frame, the rows pickNear
//     handed nearThings.js (the same array; empty while hidden), so a landing can read a rogue world
// sectorPools(workers, budget) → the runtime's pool with the two sector pools defined
//   (the 3 × 3 × 3's, a worker a thread the budget allows; the beyond's, one, so its
//   cache is one cache), or null where no worker can be made
//   (and LEAD_POOL, one more of its own: the sky's far stars are quick to read, and must not wait behind the beyond's sectors)
// localPool() → a worker pool's request/cancel, run here a job a turn (for Node, or where workers can't be made)
// leadAsk(workers) → (msg) → Promise<answer | null>: the sky's far stars asked of the pool (gen/job.js's leadJob), or
//   read here a job a turn where there is no pool; its `chunk`, how many sectors to ask for at once

import * as THREE from 'three';
import { SECTOR, sectorKey } from '../../../lib/space/address.js';
import { createChunkGrid3 } from '../../../runtime/chunkGrid3';
import { beyondJob, leadJob, sectorJob, withMoons } from '../gen/job';
import { spaceTime } from '../gen/orbits';
import { NEBULA_SHOW } from '../gen/extras';
import { rowAt } from '../gen/paths';
import { UNIVERSE } from '../gen/seed';
import { createDiscs } from './discs';
import { createNear } from './near';
import { createNearThings, pickNear } from './nearThings';
import { createRogues } from './rogues';
export const POOL = 'expanse';
export const BEYOND_POOL = 'expanse-beyond';
export const LEAD_POOL = 'expanse-lead';
const NEAR_SLOTS = 54; // (the far layer's first 54 slots: the 27 shown and the 27 a crossing stages)
const BEYOND_SLOTS = 5; // (and two sets of 5 for the beyond, the one shown and the one staged)
const FADE_IN = 0.5;
const GONE_EVERY = 0.5; // (seconds between looks for a gone star's speck)
const HALF = SECTOR / 2;
const MOST_REACH = 9500; // (no generated system is built further from its star: the widest system's reach now its planets stand a whole reach apart, systems.js's WIDE_MAX of 6,500, and near.js's AHEAD of its biggest body, seven times a star of 420)
const FAR = 45000; // (the far plane: levels.js's)
// how far the camera is from a sector's cube (nought inside it)
const boxDist = (o, c) => {
  const dx = Math.max(0, Math.abs(c[0] - o[0]) - HALF);
  const dy = Math.max(0, Math.abs(c[1] - o[1]) - HALF);
  const dz = Math.max(0, Math.abs(c[2] - o[2]) - HALF);
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
};

const keyOf = (x, y, z) => `${x},${y},${z}`;
const parse = (key) => key.split(',').map(Number);
const cheb = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));

export function sectorPools(workers, budget) {
  if (!workers?.define || typeof Worker !== 'function') return null;
  const make = () => new Worker(new URL('./sector.worker.js', import.meta.url), { type: 'module' });
  workers.define(POOL, make, { size: Math.max(1, budget.workers) });
  workers.define(BEYOND_POOL, make, { size: 1 });
  workers.define(LEAD_POOL, make, { size: 1 });
  return workers;
}

export function leadAsk(workers) {
  const pool = workers ?? localPool();
  const ask = (msg) => pool.request(LEAD_POOL, { ...msg, type: 'lead' });
  // (how many sectors an ask: with no worker the reading is done here between frames, a tenth of a millisecond a sector)
  ask.chunk = workers ? 512 : 24;
  return ask;
}

export function localPool() {
  const live = new Map(); // name:key → { cancelled }
  const run = (msg) => (msg.type === 'beyond' ? beyondJob(msg, cache) : msg.type === 'lead' ? leadJob(msg) : sectorJob(msg)).answer;
  const cache = new Map();
  return {
    request(name, msg) {
      const id = `${name}:${msg.key}`;
      live.get(id) && (live.get(id).cancelled = true);
      const job = { cancelled: false };
      live.set(id, job);
      return new Promise((resolve) =>
        setTimeout(() => {
          if (live.get(id) === job) live.delete(id);
          resolve(job.cancelled ? null : run(msg));
        }, 0),
      );
    },
    cancel(name, key) {
      const job = live.get(`${name}:${key}`);
      if (job) job.cancelled = true;
    },
  };
}

export function createExpanse(parent, { universe = UNIVERSE, tier = 'mid', workers = null, far = null, budget, prepare = null, onSector = null, keyed = false, drawNebula = null, drawers = {}, stars: baseStars = [], dress = null, space = () => null, disturb = null } = {}) {
  const root = new THREE.Group();
  root.name = 'expanse';
  parent.add(root);
  const pool = workers ?? localPool();
  const grid = createChunkGrid3({ size: SECTOR, radius: 1, inFlight: Math.max(1, budget.workers) });
  const discs = far ? createDiscs(far.discs, { budget, keyed, disturb }) : null;
  const near = createNear(root, { budget, tier, prepare, dress, disturb });
  let paceStep = 0;
  // what lights a point out between the systems: of the stars lit now (the hand-made, and the
  // built systems'), the one that reaches it strongest, its strength falling off past its reach
  const lightOn = { at: null, colour: '#ffffff', strength: 0, full: null, reach: 0, power: 1 };
  const starFor = (at) => {
    let best = null;
    let most = -1;
    for (const s of starList) {
      const d = Math.hypot(s.at[0] - at[0], s.at[1] - at[1], s.at[2] - at[2]);
      const k = (s.strength ?? 0.7) * Math.min(1, ((s.reach ?? 1) / Math.max(d, 1)) ** 2);
      if (k > most) {
        most = k;
        best = s;
      }
    }
    if (!best) return null;
    lightOn.at = best.at;
    lightOn.colour = best.colour;
    lightOn.strength = most;
    // (and what a world with no star of its own needs to weigh it by the square: rogues.js)
    lightOn.full = best.full ?? null;
    lightOn.reach = best.reach ?? 0;
    lightOn.power = best.strength ?? 0.7;
    return lightOn;
  };
  // (a rogue world a body of its own, as a planet is: rogues.js; a caller's own drawer for it wins)
  const rogues = (g) => createRogues(g, { make: near.make, prepare, tier, most: Math.max(1, budget.systemsBuilt) + 1, starFor, step: () => paceStep, space });
  const things = createNearThings(root, { drawers: { rogue: rogues, ...drawers }, prepare, tier, max: Math.max(1, budget.thingsNear) });

  const loaded = new Map(); // grid key → { key, id, sector, stars, slot, staged, nebulae }
  const inbox = []; // answers waiting to be taken in
  const freeNear = Array.from({ length: NEAR_SLOTS }, (_, i) => i);
  const beyondSets = [Array.from({ length: BEYOND_SLOTS }, (_, i) => NEAR_SLOTS + i), Array.from({ length: BEYOND_SLOTS }, (_, i) => NEAR_SLOTS + BEYOND_SLOTS + i)];
  let beyondShown = -1; // which set is drawn (0 or 1), -1 none
  let beyondFor = null; // the centre key the staged set holds, once in
  let beyondAsked = null; // the centre key last asked for
  let centre = null; // [cx, cy, cz] the camera's sector
  let shownCentre = null; // the centre whose slots are drawn
  let hiddenNow = false;
  let lastMs = 0;

  const camAt = new THREE.Vector3();
  const cam = [0, 0, 0];
  const nearSectors = [];
  const nearSystems = [];
  const giants = []; // (the gargantuans of the 3 × 3 × 3)
  // (the near things but those something has eaten, in place: universe/mawEats.js's `eaten`, handed each
  // row, so its tearing one up near you, or its wake leaving one, is seen: cataclysm/play.js's tear)
  const uneaten = (rows) => {
    let k = 0;
    for (const r of rows) if (!disturb.eaten(r.at, r)) rows[k++] = r;
    rows.length = k;
  };
  let nearRows = []; // (the near things drawn, lent: things())
  const clouds = []; // ({ row, rec, n }: lane 4a's clouds, n their drawing while near)
  const sectorAt = (sx, sy, sz) => loaded.get(keyOf(sx, sy, sz))?.sector ?? null;
  // (how much of a sector shows: its slot's, so its discs come and go with its specks)
  const recOf = new WeakMap(); // sector → its record
  const shownOf = (sector) => {
    const rec = recOf.get(sector);
    return rec && rec.slot >= 0 && far ? far.slotShown(rec.slot) : 0;
  };
  const solidList = [];
  const starList = [...baseStars]; // (the hand-made stars from the first: the lights are worked out before the first update)

  const freeSlot = (rec) => {
    if (rec.slot < 0) return;
    far?.hideSlots([rec.slot]);
    freeNear.push(rec.slot);
    rec.slot = -1;
    rec.staged = false;
    for (const n of rec.nebulae) {
      n.object?.removeFromParent();
      n.dispose();
    }
    rec.nebulae.length = 0;
  };
  const drop = (key) => {
    const rec = loaded.get(key);
    if (!rec) return;
    freeSlot(rec);
    loaded.delete(key);
    grid.unload(key);
  };
  // A star gone (blown by the planet powers, torn up by the Maw: `disturb`'s star) has no disc and no body
  // (near.js, discs.js), and no speck past them either: its sector's slot holds a speck a system, in the
  // sector's own order (gen/job.js's starsOf), each put out while its star is gone, looked at every GONE_EVERY s
  let goneIn = 0;
  const dimGone = (dt) => {
    if (!disturb?.star || !far?.setSpeck) return;
    goneIn -= dt;
    if (goneIn > 0) return;
    goneIn = GONE_EVERY;
    for (const rec of loaded.values()) {
      if (rec.slot < 0) continue;
      const systems = rec.sector.systems;
      const out = rec.out ?? (rec.out = new Uint8Array(systems.length));
      for (let j = 0; j < systems.length; j++) {
        const gone = disturb.star(systems[j])?.gone ? 1 : 0;
        if (gone === out[j]) continue;
        out[j] = gone;
        far.setSpeck(rec.slot, j, !gone);
      }
    }
  };
  const giveSlot = (rec) => {
    if (rec.slot >= 0 || !freeNear.length || !far) return;
    rec.slot = freeNear.shift();
    far.setSlot(rec.slot, { centre: rec.sector.origin, ...rec.stars });
    rec.out = null; // (every speck lit again: dimGone puts a gone star's out)
    rec.staged = true;
    if (drawNebula) {
      for (const w of rec.sector.wonders) {
        if (w.kind !== 'nebula') continue;
        // (a nebula's drawing, given back with the sector's slot: { object?, dispose() };
        // `object`, if any, is put at the wonder's place, for its name and picks)
        const n = drawNebula(w);
        if (n.object) {
          n.object.position.set(...w.at);
          n.object.name = `wonder:${w.id}`;
          root.add(n.object);
        }
        rec.nebulae.push(n);
      }
      // (lane 4a's clouds: nebula pockets, supernova remnants and ion storms, the same renderer,
      // each handed to it only while the camera is within NEBULA_SHOW of its edge (below), so
      // none is drawn from a hand-made place, which they all keep that far off)
      for (const list of ['pocket', 'remnant', 'storm']) for (const row of rec.sector.extras?.[list] ?? []) clouds.push({ row, rec, n: null });
    }
  };
  const askBeyond = (c) => {
    const key = keyOf(...c);
    if (beyondAsked === key) return;
    beyondAsked = key;
    beyondFor = null;
    const set = beyondShown === 0 ? 1 : 0;
    const cap = BEYOND_SLOTS * (far?.slotSize ?? 400);
    pool.request(BEYOND_POOL, { type: 'beyond', key: `beyond:${key}`, universe, centre: c, ring: Math.max(1, budget.beyondRings), cap }).then((answer) => {
      if (!answer || beyondAsked !== key || !far) return;
      // the beyond's stars split across the set's slots, all from the one centre
      const per = far.slotSize ?? 400;
      const { at, color, r, count } = answer.stars;
      beyondSets[set].forEach((slot, i) => {
        const from = i * per;
        const n = Math.max(0, Math.min(per, count - from));
        far.setSlot(slot, { centre: [c[0] * SECTOR, c[1] * SECTOR, c[2] * SECTOR], at: at.subarray(from * 3, (from + n) * 3), color: color.subarray(from * 3, (from + n) * 3), r: r.subarray(from, from + n), count: n });
      });
      beyondFor = key;
    });
  };

  const api = {
    root,
    warmLattice: things.warmLattice,
    update({ camera, ship = null, t = 0, dt = 1 / 60, now = Date.now(), hidden = false }) {
      const t0 = performance.now();
      parent.updateWorldMatrix(true, false);
      parent.worldToLocal(camera.getWorldPosition(camAt));
      cam[0] = camAt.x;
      cam[1] = camAt.y;
      cam[2] = camAt.z;
      // ── what's come back taken in first, within the budget's time (so the workers it frees are asked again this frame) ──
      while (inbox.length && performance.now() - t0 < budget.expanseMs) {
        const { k, gen, answer } = inbox.shift();
        if (!grid.done(k, gen)) continue;
        const [sx, sy, sz] = parse(k);
        const rec = { key: k, id: sectorKey(sx, sy, sz), sector: withMoons(answer.sector), stars: answer.stars, slot: -1, staged: false, nebulae: [] };
        recOf.set(rec.sector, rec);
        loaded.set(k, rec);
      }
      // ── what to load: the 3 × 3 × 3 round the camera, ahead first ──
      const nose = ship && Number.isFinite(ship.heading) ? [-Math.sin(ship.heading) * Math.cos(ship.pitch || 0), Math.sin(ship.pitch || 0), -Math.cos(ship.heading) * Math.cos(ship.pitch || 0)] : null;
      const { ask, drop: gone, cancel } = grid.update({ x: cam[0] + HALF, y: cam[1] + HALF, z: cam[2] + HALF, heading: nose });
      for (const k of cancel) pool.cancel(POOL, k);
      for (const k of gone) drop(k);
      ask.forEach((k, i) => {
        const gen = grid.gen;
        grid.began(k, gen);
        const [sx, sy, sz] = parse(k);
        pool.request(POOL, { type: 'sector', key: k, priority: i, universe, sx, sy, sz }).then((answer) => {
          if (answer) inbox.push({ k, gen, answer });
          else grid.failed(k, gen);
        });
      });
      // ── the centre, and what it draws ──
      const c = grid.cellOf(cam[0] + HALF, cam[1] + HALF, cam[2] + HALF);
      const moved = !centre || cheb(c, centre) > 0;
      if (moved) {
        centre = c;
        onSector?.(sectorKey(...c));
      }
      askBeyond(centre);
      nearSectors.length = 0;
      nearSystems.length = 0;
      giants.length = 0;
      let ready = true;
      for (let z = -1; z <= 1; z++)
        for (let y = -1; y <= 1; y++)
          for (let x = -1; x <= 1; x++) {
            const rec = loaded.get(keyOf(centre[0] + x, centre[1] + y, centre[2] + z));
            if (!rec) {
              ready = false;
              continue;
            }
            giveSlot(rec);
            // (a gargantuan is on the sky from across the 3 × 3 × 3: lane 4a's)
            for (const g of rec.sector.extras?.gargantuan ?? []) giants.push(g);
            for (const g of rec.sector.extras?.arrival ?? []) giants.push(g);
            // (only a sector the far plane reaches has a disc in it, and only one a system's reach does, a body built)
            const d = boxDist(rec.sector.origin, cam);
            if (d <= FAR + MOST_REACH) nearSectors.push(rec.sector);
            if (d <= MOST_REACH) for (const s of rec.sector.systems) nearSystems.push(s);
          }
      // a jump: what's drawn is far behind, and goes at once
      if (shownCentre && cheb(centre, shownCentre) > 1) {
        for (const rec of loaded.values()) if (rec.slot >= 0 && cheb(parse(rec.key), centre) > 1) freeSlot(rec);
        if (beyondShown >= 0) far?.hideSlots(beyondSets[beyondShown]);
        beyondShown = -1;
        shownCentre = null;
      }
      const beyondIn = beyondFor === keyOf(...centre);
      const staged = [...loaded.values()].filter((r) => r.staged);
      if (far && ready && beyondIn && (staged.length || !shownCentre || keyOf(...shownCentre) !== keyOf(...centre))) {
        const set = beyondShown === 0 ? 1 : 0;
        const fresh = !shownCentre;
        const show = [...staged.map((r) => r.slot), ...(beyondShown === set ? [] : beyondSets[set])];
        if (fresh) for (const s of show) far.fadeSlot(s, FADE_IN);
        else far.showSlots(show);
        if (beyondShown >= 0 && beyondShown !== set) far.hideSlots(beyondSets[beyondShown]);
        beyondShown = set;
        for (const r of staged) r.staged = false;
        // the sectors left behind give their slots back
        for (const rec of loaded.values()) if (rec.slot >= 0 && cheb(parse(rec.key), centre) > 1) freeSlot(rec);
        shownCentre = centre;
      }
      // ── hidden (on foot, in the Rick and Morty pocket, the dive): nothing of it drawn ──
      if (hidden !== hiddenNow) {
        hiddenNow = hidden;
        root.visible = !hidden;
        const shownSlots = [...loaded.values()].filter((r) => r.slot >= 0 && !r.staged).map((r) => r.slot);
        if (beyondShown >= 0) shownSlots.push(...beyondSets[beyondShown]);
        if (hidden) far?.hideSlots(shownSlots);
        else far?.showSlots(shownSlots);
      }
      // ── the bodies: built whole within a system's reach, discs to the far plane ──
      const orbitT = spaceTime(now);
      // Orbital positions use the shared clock. A shader float at Unix time loses
      // minutes between values and rounds away the fine structure of moving clouds.
      const surfaceTime = now === 0 ? 0 : t;
      for (let i = clouds.length - 1; i >= 0; i--) {
        const c = clouds[i];
        if (c.rec.slot < 0) {
          // (its sector let its slot go)
          c.n?.dispose();
          clouds.splice(i, 1);
          continue;
        }
        const at = c.row.path ? rowAt(c.row, orbitT) : c.row.at;
        const near = !hidden && Math.hypot(at[0] - cam[0], at[1] - cam[1], at[2] - cam[2]) <= NEBULA_SHOW + c.row.size;
        if (near && !c.n) c.n = drawNebula(c.row);
        else if (!near && c.n) {
          c.n.dispose();
          c.n = null;
        }
        if (c.n && c.row.path) c.n.move?.(at); // (a storm drifts on its loop)
      }
      near.update(hidden ? [] : nearSystems, cam, orbitT, camera, dt, surfaceTime);
      nearRows = hidden ? [] : pickNear(sectorAt, nearSectors, cam, { max: Math.max(1, budget.thingsNear), t: orbitT, giants });
      if (disturb?.eaten) uneaten(nearRows);
      things.update(nearRows, camera, orbitT, surfaceTime);
      if (discs) {
        if (hidden) {
          far.discs.begin();
          far.discs.end();
        } else discs.feed(nearSectors, cam, orbitT, near.built(), sectorAt, shownOf, dt, giants);
      }
      dimGone(dt);
      solidList.length = 0;
      for (const so of near.solids()) solidList.push(so);
      for (const so of things.solids()) solidList.push(so);
      starList.length = 0;
      for (const s of baseStars) starList.push(s);
      for (const s of near.stars()) starList.push(s);
      lastMs = performance.now() - t0;
    },
    loaded: () => [...loaded.values()].map((r) => r.id),
    sector: () => (centre ? sectorKey(...centre) : null),
    sectors: () => new Map([...loaded.values()].map((r) => [r.id, r.sector])),
    nearestSystem(at) {
      let best = null;
      for (const rec of loaded.values())
        for (const s of rec.sector.systems) {
          const d = Math.hypot(s.at[0] - at[0], s.at[1] - at[1], s.at[2] - at[2]);
          if (!best || d < best.dist) best = { system: s, sector: rec.sector, dist: d };
        }
      return best;
    },
    // (dev, for the endless check: how many generated places, systems and things, are within
    // `r` of a point, and the nearest; from the sectors loaded)
    around(at, r = 9000) {
      let count = 0;
      let nearest = Infinity;
      const see = (x, y, z) => {
        const d = Math.hypot(x - at[0], y - at[1], z - at[2]);
        if (d <= r) count++;
        if (d < nearest) nearest = d;
      };
      for (const rec of loaded.values()) {
        const { systems, things, origin } = rec.sector;
        for (const s of systems) see(s.at[0], s.at[1], s.at[2]);
        for (let i = 0; i < things.count; i++) see(origin[0] + things.at[i * 3], origin[1] + things.at[i * 3 + 1], origin[2] + things.at[i * 3 + 2]);
      }
      return { count, nearest };
    },
    things: () => nearRows,
    stars: () => starList,
    solids: () => solidList,
    surface: (id, toward) => things.surface(id, toward), // (a lone rock's drawn surface facing a point: nearThings.js)
    bodies: () => near.bodies(),
    rings: () => near.rings(), // (the built systems' rings, for a ship to fly through: universe/ringScene.js)
    built: () => near.built(),
    // (the pace's quality step: the built bodies' ground; the floor is the scene's to apply)
    setStep(s) {
      paceStep = s;
      near.setStep(s);
    },
    pops: () => far?.pops() ?? { count: 0, px: 0 },
    workMs: () => lastMs,
    reload(key) {
      const rec = [...loaded.values()].find((r) => r.id === key || r.key === key);
      if (rec) drop(rec.key);
    },
    dispose() {
      for (const k of [...loaded.keys()]) drop(k);
      for (const k of grid.flying.keys()) pool.cancel(POOL, k);
      grid.reset();
      if (beyondShown >= 0) far?.hideSlots(beyondSets[beyondShown]);
      beyondShown = -1;
      near.dispose();
      things.dispose();
      nearRows = [];
      if (far) {
        far.discs.begin();
        far.discs.end();
      }
      inbox.length = 0;
      root.clear();
      root.removeFromParent();
    },
  };
  return api;
}
