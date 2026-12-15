// An old generated place's id, still a place, for ever: the generated worlds are Astra's now (the owner, 2026-12-15:
// "its much superior in astra and looks better"), and a save, a shared link or a charted place that names a system
// the site's own generator made (`E:sx,sz[,sy]:i[:planet[:moon]]`, address.js) opens one Astra system, the numbered
// system `u1:mw:<n>` (docs/superpowers/specs/2026-12-14-generated-systems-are-astras-addresses-design.md, part 2):
//
//   n = 1 + i + 1024 · (zig(sx) + 512 · zig(sz) + 512² · zig(sy))
//
// zig folds a signed sector number onto the naturals (0, −1, 1, −2, 2 … to 0, 1, 2, 3, 4 …). It is one to one for
// every system number under 1,024 in every sector within 256 of the origin across (sx, sz in −256 … 255) and 16 up or
// down (sy in −16 … 15), and n stays under 2³³, inside the 10¹¹ systems Astra's browser reaches; n is never 0, which
// is Asterin, kept for the opening. addressOf hashes sectors beyond that block separately.
// Both carry the original planet and moon slots. heldBody resolves them against Astra’s actual bodies.
// A wonder's id (`:w<n>`) is not a generated system and has no number here. Pure.
//
// zig(k), unzig(z); OLD_RANGE
// astraOfOld(id) → 'u1:mw:<n>[:<planet>[:<moon>]]' or null
// addressOf(id) → an Astra address for a system anywhere on the grid, or an Astra address as given
// heldBody(planets, j, k, moonsOf) → { kind: 'planet' | 'moon', row } for that saved slot, or null
// oldOfAstra(address) → the old id it came from ('E:…'), or null for a number no old id makes

import { hash64 } from './hash64.js';
import { parseSpaceId, sectorKey } from './address.js';

export const OLD_RANGE = Object.freeze({ systems: 1024, across: 512, updown: 32 });
const MOST = OLD_RANGE.systems * OLD_RANGE.across * OLD_RANGE.across * OLD_RANGE.updown; // 2³³

export const zig = (k) => (k < 0 ? -2 * k - 1 : 2 * k);
export const unzig = (z) => (z % 2 === 1 ? -(z + 1) / 2 : z / 2);

export function astraOfOld(id) {
  const p = parseSpaceId(id);
  if (!p || p.system === undefined) return null;
  const [x, z, y] = [zig(p.sx), zig(p.sz), zig(p.sy)];
  if (p.system >= OLD_RANGE.systems || x >= OLD_RANGE.across || z >= OLD_RANGE.across || y >= OLD_RANGE.updown) return null;
  const n = 1 + p.system + OLD_RANGE.systems * (x + OLD_RANGE.across * (z + OLD_RANGE.across * y));
  return ['u1:mw:' + n, ...(p.planet !== undefined ? [p.planet] : []), ...(p.moon !== undefined ? [p.moon] : [])].join(':');
}

const ASTRA = /^u1:mw:(\d+)(?::(\d+)(?::(\d+))?)?$/;

export function oldOfAstra(address) {
  const m = typeof address === 'string' && ASTRA.exec(address);
  if (!m) return null;
  const n = Number(m[1]);
  if (!Number.isSafeInteger(n) || n < 1 || n > MOST) return null;
  let rest = n - 1;
  const system = rest % OLD_RANGE.systems;
  rest = (rest - system) / OLD_RANGE.systems;
  const x = rest % OLD_RANGE.across;
  rest = (rest - x) / OLD_RANGE.across;
  const z = rest % OLD_RANGE.across;
  const y = (rest - z) / OLD_RANGE.across;
  return [sectorKey(unzig(x) + 0, unzig(y) + 0, unzig(z) + 0), system, ...(m[2] !== undefined ? [Number(m[2])] : []), ...(m[3] !== undefined ? [Number(m[3])] : [])].join(':');
}

// Beyond the one-to-one legacy block, keep using Astra's numbered systems.
// Reserve the first 2³³ numbers for old links and hash the complete sector
// key so no direction wraps at 2³². Keep a sector's 1,024 slots distinct.
export function addressOf(id) {
  if (typeof id !== 'string') return null;
  if (ASTRA.test(id)) return id;
  const parsed = parseSpaceId(id);
  if (!parsed || parsed.system === undefined || parsed.system >= OLD_RANGE.systems) return null;
  const { sx, sy, sz, key, system, planet, moon } = parsed;
  if (![sx, sy, sz, system, planet ?? 0, moon ?? 0].every(Number.isSafeInteger)) return null;
  const old = astraOfOld(id);
  if (old) return old;
  const block = Number(hash64(key) % (2n ** 42n));
  const n = MOST + 1 + block * OLD_RANGE.systems + system;
  return ['u1:mw:' + n, planet, moon].filter((x) => x !== undefined).join(':');
}

// Only slots the old generator could write may wrap. A missing moon
// list means the worker has not restored it yet. An empty one means a
// saved visit to a moon now reaches its parent.
export function heldBody(planets, j, k, moonsOf) {
  if (!planets?.length) return null;
  const planet = planets[j < 7 ? j % planets.length : j];
  if (!planet) return null;
  if (k === undefined) return { kind: 'planet', row: planet };
  const moons = moonsOf(planet);
  if (!moons) return null;
  if (k < 9 && !moons.length) return { kind: 'planet', row: planet };
  const moon = moons[k < 9 ? k % moons.length : k];
  return moon ? { kind: 'moon', row: moon } : null;
}
