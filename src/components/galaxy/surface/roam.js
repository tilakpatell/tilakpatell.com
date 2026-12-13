// The free roam with no edge (docs/superpowers/specs/2026-10-20-galaxy-
// living-free-roam-design.md, 3): on a world of its own ground, with no
// mission running, you can walk and ride on as far as you like. The ground's
// grid and its map lie round you and move with you: once you are MOVE metres
// from the grid's middle, a new grid round you is sampled a few rows a frame
// (terrain.js's gridBuild), the ground map painted round it the same way
// (groundmap's moveTo), and both are put in on one frame (`onMove`, the
// scene's: the mesh, the walker's ground, the ground look's square). Past the
// world's mountain ring the land breaks into ranges with lowlands between
// (layers.js's mountains `ranges`), so there is somewhere to go.
//
//   roamOn(site, mission) → whether the free roam has no edge here
//   roamGround(ground, site?) → the site's ground with its rings breaking into
//     ranges, and with the site its far land past them (lib/land/wilds.js)
//   wildsFor(site) → the kind of far land the world has
//   areaAt([x, z]) → the ground map's square round (x, z)
//   sameGround(was, now) → (x0, z0, x1, z1) → whether the ground under that
//     box is what it was across a move from one middle to another
//   createRoam({ height, grid, gridOpts, map, build, remote, onGrid, onMove, spend }) →
//     (onGrid(next): the new grid sampled, before the map is painted from it;
//     build(next) → { step(ms) → done }: more made from it over frames, the
//     ground's mesh, handed to onMove(next, made) as the ground goes in;
//     remote(centre) → Promise<{ grid, made, put() } | null>: the whole of a
//     move made off the frame (groundFar.js's worker), put in on one frame
//     with no work on the frames between; null, or none given, and it's made
//     here over frames)
//     { update(x, z, budget?) → whether the ground moved this frame, centre, moving,
//       stats: { moves, frames, swap: ms the last move's own frame took,
//         work: ms of the frame's time the last move took before it (0 off
//         the frame), off: whether it was made off the frame } }

import { wildGround, wildsOf } from '../../../lib/land/wilds.js';
import { HALF, gridBuild } from './terrain';

export const MOVE = 240; // metres from the grid's middle before a new one is begun (the fine square is ±640)
const SNAP = 16; // cells of the fine grid: a new middle on its lattice, so the fine ground's samples land where they were
const SPEND = 3; // ms a frame on the new ground, at most
const RANGES = 4200; // metres across a range and the lowland beside it

// (a site says `roam: false` where its ground is not one to walk: Coruscant's,
// the city's floor far under its platforms)
export const roamOn = (site, mission) => !mission && !site.level && !site.noGround && site.roam !== false;

// the worlds whose far land is not what their ground alone would come to
// (lib/land/wilds.js's wildsOf): Lothal's stone spires, the two airless
// rocks, Mandalore's white sand over its mesas
const WORLD_WILDS = { lothal: 'spires', polismassa: 'craters', kafrene: 'craters', mandalore: 'dunesea' };

export const wildsFor = (site) => WORLD_WILDS[site.id] ?? wildsOf({ biome: site.flora?.biome, detail: site.ground?.detail, water: site.water?.kind, layers: site.ground?.layers });

// (with the site: its far land past the rings too, of its own kind; without, the rings broken alone)
export function roamGround(ground, site = null) {
  const ranged = { ...ground, layers: (ground.layers ?? []).map((l) => (l.type === 'mountains' && l.to !== undefined && !l.ranges ? { ...l, ranges: RANGES } : l)) };
  return site ? wildGround(ranged, wildsFor(site), { reach: site.reach }) : ranged;
}

export const areaAt = ([x, z]) => ({ x0: x - HALF, z0: z - HALF, w: 2 * HALF, d: 2 * HALF });

// Whether the ground under a square is what it was across a move: inside
// the fine square both grids share (their lattices agree, SNAP), a cell in
// from its edge. The living ground lays a tile again only where it isn't.
export const sameGround = (was, now) => {
  const half = HALF - 8;
  const x0 = Math.max(was[0], now[0]) - half;
  const x1 = Math.min(was[0], now[0]) + half;
  const z0 = Math.max(was[1], now[1]) - half;
  const z1 = Math.min(was[1], now[1]) + half;
  return (ax, az, bx, bz) => ax >= x0 && bx <= x1 && az >= z0 && bz <= z1;
};

export function createRoam({ height, grid, gridOpts = {}, map = null, build = null, remote = null, onGrid, onMove, spend = SPEND }) {
  let current = grid;
  let job = null;
  const stats = { moves: 0, frames: 0, swap: 0, work: 0, off: false };
  // (the frame the new ground goes in: its cost, the one hitch a move has)
  const swap = (next, made, off, t0 = performance.now()) => {
    job = null;
    current = next;
    stats.moves++;
    stats.off = off;
    onMove?.(current, made);
    stats.swap = Math.round((performance.now() - t0) * 10) / 10;
    return true;
  };
  // (the ground made here, a frame's share at a time: the grid first, then
  // what's built from it, then the map: the map's own swap and the grid's on
  // one frame, the frame the map's last rows go in)
  const local = (budget) => {
    job.grid ??= gridBuild(height, { ...gridOpts, centre: job.centre });
    if (!job.gridDone) {
      job.gridDone = job.grid.step(budget);
      if (job.gridDone) {
        onGrid?.(job.grid.grid);
        job.map = map?.moveTo(areaAt(job.centre)) ?? null;
        job.made = build?.(job.grid.grid) ?? null;
      }
      return false;
    }
    if (job.made && !job.madeDone) {
      job.madeDone = job.made.step(budget);
      return false;
    }
    if (job.map && !job.map.step(budget)) return false;
    return swap(job.grid.grid, job.made, false);
  };
  return {
    get centre() {
      return current.centre;
    },
    get moving() {
      return Boolean(job);
    },
    stats,
    // (`budget`: ms of work this frame; Infinity moves the ground at once, as
    // the shots' dev hook does under a software GL's few frames a second)
    update(x, z, budget = spend) {
      if (!job) {
        const [cx, cz] = current.centre;
        if (Math.hypot(x - cx, z - cz) < MOVE) return false;
        const snap = current.cell * SNAP;
        const centre = [Math.round(x / snap) * snap, Math.round(z / snap) * snap];
        if (centre[0] === cx && centre[1] === cz) return false;
        const mine = (job = { centre, far: null, grid: null, map: null, made: null, gridDone: false });
        stats.work = 0;
        // (asked of the far side, if there is one: what it hands back is put
        // in whole on a later frame; nothing back, and it's made here)
        if (remote) {
          job.far = 'asked';
          Promise.resolve(remote(centre)).then(
            (got) => mine.far && (mine.far = got ?? null),
            () => (mine.far = null),
          );
        }
      }
      stats.frames++;
      // (at once: made here now, whatever the far side is still at)
      if (budget === Infinity) job.far = null;
      if (job.far === 'asked') return false;
      const t0 = performance.now();
      if (job.far) {
        // (the far side's ground: its map put in and the swap, this frame's whole cost)
        const { grid: next, made, put } = job.far;
        onGrid?.(next);
        put?.();
        return swap(next, made, true, t0);
      }
      const moved = local(budget);
      stats.work = Math.round((stats.work + performance.now() - t0 - (moved ? stats.swap : 0)) * 10) / 10;
      return moved;
    },
  };
}
