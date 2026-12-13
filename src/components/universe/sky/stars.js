// The live stars of a place: the Expanse's own systems. Every star on the
// map's sky is a system that is there, the first few of each sector round
// the ship out to STAR_REACH sectors (expanse/gen/space.js's leadSystems:
// read alone, a fortieth of a millisecond a sector, where they are and with
// the star they have when the whole sector is made). A star's way on the
// sky is the way to it and its light falls with the square of how far it is
// (lib/space/starSky.js), so most are faint and a few are bright, a cruise
// slides the near ones past the far ones, and the nose put on one is a
// course to a real place: its id is the system's own. Nearer than the far
// plane a star hands over to the system's own speck and disc (farStars.js);
// past the reach it fades, as a far light does.
//
// They were a catalogue repeated through a lattice: stars with places, but
// no place you could go. Nothing here reads a clock or throws a die: every
// pilot at a place sees these stars, and finds them there.
//
// The book is the stars held: a block of `most` stars a sector, one block
// for each sector of a cube of space 2 × reach + 1 a side that wraps round
// the ship, so a sector's block is the same wherever the ship is in it and
// none is ever moved. As the ship crosses into a sector the blocks whose
// sector fell behind are asked for again, nearest first (the worker pool's:
// expanse/gen/job.js's leadJob); what a block held is still drawn until
// its answer comes, where it truly is, far off and all but faded.
//
// STAR_SKY → the numbers the shader and seenAt share (distances in sectors)
// starReach({ small, level }) → how many sectors out the sky's stars reach
// createStarBook({ reach, most }) → { reach, most, side, blocks, verts,
//   cell: Float32Array(3 × verts) (each star's sector), at: Float32Array(3 × verts) (its place from its sector's
//   middle, in sectors), look: Float32Array(4 × verts) (its tint, and its light: nought, no star),
//   centre(point) → true when the ship's sector changed (and the blocks left behind are asked for again),
//   next(max) → Int32Array (sx, sy, sz …) | null: the sectors to ask for now, nearest first,
//   take({ sectors, most, at, look }) → [[first vertex, count] …]: an answer written in (a sector no longer
//   wanted is let go), lost(sectors): an ask that came back empty, to be asked again in its turn (still nearest first),
//   settled() → nothing left to ask for or wait on,
//   seenAt(v, point) → { dir, bright, size, big, dist (sectors) } | null: star v from a point (the shader's sums),
//   idOf(v) → the system's id, vertexOf(id) → v | -1, holds(v, id) → whether v is that star's place, lit or not,
//   targets(point, { least, max }) → [{ id, at: [x, y, z], gen: true, sky: true, seen }]: the stars bright enough
//   from there to put the nose on, the brightest `max` of them (kept and written over from call to call) }

import { SECTOR, parseSpaceId, sectorAt, spaceId } from '../../../lib/space/address';
import { SKY_STAR, starSeen, starStops } from '../../../lib/space/starSky';

export const STAR_SKY = Object.freeze({
  // the sky's exposure: a sun like ours a sector off arrives as log2 of this many doublings
  light: 110,
  // nearer than this a star is its system's own speck and disc (the far plane is 0.375 of a sector)
  near: [0.3, 0.45],
  // the share of the reach a star begins to fade from
  edge: 0.8,
  // how bright a star is before the nose can be put on it
  aim: 0.4,
});

const REACH = { ultra: 8, high: 8, mid: 7, low: 5 };
export const starReach = ({ small = false, level = null } = {}) => (small ? REACH.low : (REACH[level] ?? REACH.mid));

// (how far, squared and over a star's light, a star can be and still be `least` bright: none past it, whatever its
// fades. Its stops then are those starSeen's line reaches `least` at; 0 where any star could be, a floor at or under
// `least`'s line)
const farCut = (least) => {
  const [floor, gain, most] = SKY_STAR.bright;
  if (!(least > floor) || !(gain > 0)) return 0;
  if (least > most) return -1;
  const stops = (least - floor) / gain;
  return Math.max(0, STAR_SKY.light / 2 ** stops);
};
const NEAR2 = STAR_SKY.near[0] * STAR_SKY.near[0];
const BRIGHT = SKY_STAR.bright; // (and none inside where a star is its system's own: faded to nothing)

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mod = (v, n) => ((v % n) + n) % n;

export function createStarBook({ reach = REACH.mid, most = 6 } = {}) {
  const side = 2 * reach + 1;
  const blocks = side * side * side;
  const verts = blocks * most;
  const cell = new Float32Array(verts * 3);
  const at = new Float32Array(verts * 3);
  const look = new Float32Array(verts * 4);
  const held = new Int32Array(blocks * 3); // the sector each block is for, now
  const state = new Uint8Array(blocks); // 0 to ask for, 1 asked, 2 in
  const ids = new Array(verts).fill(null);
  let mid = null; // the ship's sector
  let queue = []; // blocks to ask for, nearest last (popped)
  let asked = 0;
  // (complete out to here: every sector within `reach` of the ship's own is held, and the ship is in its sector)
  const far = reach - 0.5;

  const nearLast = (p, q) => q[0] - p[0] || q[1] - p[1];
  const blockOf = (sx, sy, sz) => mod(sx, side) + side * (mod(sy, side) + side * mod(sz, side));

  const centre = (point) => {
    if (![0, 1, 2].every((i) => Number.isFinite(point?.[i]))) return false;
    const c = sectorAt(point[0], point[1], point[2]);
    if (mid && c[0] === mid[0] && c[1] === mid[1] && c[2] === mid[2]) return false;
    mid = c;
    queue = [];
    asked = 0;
    for (let bz = 0; bz < side; bz++)
      for (let by = 0; by < side; by++)
        for (let bx = 0; bx < side; bx++) {
          const b = bx + side * (by + side * bz);
          // the one sector of the window that is this block's
          const kx = mod(bx - c[0] + reach, side) - reach;
          const ky = mod(by - c[1] + reach, side) - reach;
          const kz = mod(bz - c[2] + reach, side) - reach;
          const w = [c[0] + kx, c[1] + ky, c[2] + kz];
          if (state[b] && held[b * 3] === w[0] && held[b * 3 + 1] === w[1] && held[b * 3 + 2] === w[2]) {
            if (state[b] === 1) asked++;
            continue;
          }
          held[b * 3] = w[0];
          held[b * 3 + 1] = w[1];
          held[b * 3 + 2] = w[2];
          state[b] = 0;
          queue.push([kx * kx + ky * ky + kz * kz, b]);
        }
    queue.sort(nearLast);
    return true;
  };

  const next = (max = 512) => {
    if (!queue.length) return null;
    const n = Math.min(queue.length, Math.max(1, Math.floor(max)));
    const out = new Int32Array(n * 3);
    for (let k = 0; k < n; k++) {
      const b = queue.pop()[1];
      out[k * 3] = held[b * 3];
      out[k * 3 + 1] = held[b * 3 + 1];
      out[k * 3 + 2] = held[b * 3 + 2];
      state[b] = 1;
      asked++;
    }
    return out;
  };

  // (the block a sector's answer is for, if it is still that sector's and still waited on)
  const waiting = (sx, sy, sz) => {
    const b = blockOf(sx, sy, sz);
    return state[b] === 1 && held[b * 3] === sx && held[b * 3 + 1] === sy && held[b * 3 + 2] === sz ? b : -1;
  };

  const take = (answer) => {
    const ranges = [];
    const n = Math.floor((answer?.sectors?.length ?? 0) / 3);
    const each = answer?.most ?? most;
    for (let k = 0; k < n; k++) {
      const sx = answer.sectors[k * 3];
      const sy = answer.sectors[k * 3 + 1];
      const sz = answer.sectors[k * 3 + 2];
      const b = waiting(sx, sy, sz);
      if (b < 0) continue;
      state[b] = 2;
      asked--;
      for (let i = 0; i < most; i++) {
        const v = b * most + i;
        const from = k * each + i;
        const has = i < each;
        cell[v * 3] = sx;
        cell[v * 3 + 1] = sy;
        cell[v * 3 + 2] = sz;
        for (let j = 0; j < 3; j++) at[v * 3 + j] = has ? answer.at[from * 3 + j] : 0;
        for (let j = 0; j < 4; j++) look[v * 4 + j] = has ? answer.look[from * 4 + j] : 0;
        ids[v] = null;
      }
      const last = ranges[ranges.length - 1];
      if (last && last[0] + last[1] === b * most) last[1] += most;
      else ranges.push([b * most, most]);
    }
    return ranges;
  };

  const lost = (sectors) => {
    const n = Math.floor((sectors?.length ?? 0) / 3);
    let back = 0;
    for (let k = 0; k < n; k++) {
      const b = waiting(sectors[k * 3], sectors[k * 3 + 1], sectors[k * 3 + 2]);
      if (b < 0) continue;
      state[b] = 0;
      asked--;
      // (back where it was by how near it is: the nearest are still the first asked for)
      const k2 = [0, 1, 2].reduce((sum, j) => sum + (held[b * 3 + j] - mid[j]) ** 2, 0);
      queue.push([k2, b]);
      back++;
    }
    if (back) queue.sort(nearLast);
  };

  const rel = [0, 0, 0];
  // (a square root, not Math.hypot: asked of every star of the book each time the aim's list is made)
  const relOf = (v, point) => {
    for (let j = 0; j < 3; j++) rel[j] = cell[v * 3 + j] + at[v * 3 + j] - point[j] / SECTOR;
    return Math.sqrt(rel[0] * rel[0] + rel[1] * rel[1] + rel[2] * rel[2]);
  };
  const fadeAt = (d) => (1 - smooth(far * STAR_SKY.edge, far, d)) * smooth(STAR_SKY.near[0], STAR_SKY.near[1], d);

  const seenAt = (v, point) => {
    const lum = look[v * 4 + 3];
    if (!(lum > 0)) return null;
    const d = Math.max(relOf(v, point), 1e-5);
    const seen = starSeen(starStops(lum, d, STAR_SKY.light));
    return { dir: [rel[0] / d, rel[1] / d, rel[2] / d], bright: seen.bright * fadeAt(d), size: seen.size, big: seen.big, dist: d };
  };

  const idOf = (v) => {
    if (!(look[v * 4 + 3] > 0)) return null;
    return (ids[v] ??= spaceId([cell[v * 3], cell[v * 3 + 1], cell[v * 3 + 2]], v % most));
  };

  // (where a star's place is in the book, lit or not)
  const placeOf = (id) => {
    const p = parseSpaceId(id);
    if (!p || p.system === undefined || p.planet !== undefined || p.system >= most) return -1;
    const b = blockOf(p.sx, p.sy, p.sz);
    const v = b * most + p.system;
    return state[b] === 2 && cell[v * 3] === p.sx && cell[v * 3 + 1] === p.sy && cell[v * 3 + 2] === p.sz ? v : -1;
  };
  const vertexOf = (id) => {
    const v = placeOf(id);
    return v >= 0 && look[v * 4 + 3] > 0 ? v : -1;
  };
  const holds = (v, id) => placeOf(id) === v;

  const pool = [];
  const list = [];
  const targets = (point, { least = STAR_SKY.aim, max = 3000 } = {}) => {
    let n = 0;
    // (most of the book is too faint to aim at from here: told by its light over the square of how far, before any
    // root or log. A star is seen no brighter than starSeen's line at its stops, and the fades only take from that)
    const cut = farCut(least);
    const px = point[0] / SECTOR;
    const py = point[1] / SECTOR;
    const pz = point[2] / SECTOR;
    for (let v = 0; v < verts; v++) {
      const lum = look[v * 4 + 3];
      if (!(lum > 0)) continue;
      if (cut > 0) {
        const dx = cell[v * 3] + at[v * 3] - px;
        const dy = cell[v * 3 + 1] + at[v * 3 + 1] - py;
        const dz = cell[v * 3 + 2] + at[v * 3 + 2] - pz;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > lum * cut || d2 <= NEAR2) continue;
      }
      const d = Math.max(relOf(v, point), 1e-5);
      // (starSeen's brightness, its sum written out: no record made for each of the thousands bright enough)
      const seen = Math.min(BRIGHT[2], Math.max(0, BRIGHT[0] + BRIGHT[1] * starStops(lum, d, STAR_SKY.light))) * fadeAt(d);
      if (seen < least) continue;
      const t = pool[n] ?? (pool[n] = { id: null, at: [0, 0, 0], gen: true, sky: true, seen: 0 });
      t.id = idOf(v);
      for (let j = 0; j < 3; j++) t.at[j] = (cell[v * 3 + j] + at[v * 3 + j]) * SECTOR;
      t.seen = seen;
      list[n++] = t;
    }
    list.length = n;
    // (more than `max`: the brightest of them, wherever on the sky they are)
    if (n > max) {
      list.sort((a, b) => b.seen - a.seen);
      list.length = Math.max(0, max);
    }
    return list;
  };

  return { reach, most, side, blocks, verts, cell, at, look, far, centre, next, take, lost, settled: () => !queue.length && asked <= 0, seenAt, idOf, vertexOf, holds, targets };
}
