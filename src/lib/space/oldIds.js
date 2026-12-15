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
// is Asterin, kept for the opening. Past that range (the map goes on without end, and every system it makes is one
// of Astra's), an id is a number past 2³³ by a 64-bit hash of its sector and system, up to 2⁵³ (Astra numbers a
// system by any safe integer): not undone by oldOfAstra, and as likely to meet another as two of 10¹⁵ draws are.
// A system number past 1,023, a wonder's id or a malformed one is no place. A planet or moon index is
// carried on as Astra's suffix; one past what Astra's system holds resolves to the system (the reader's, which holds it).
// A wonder's id (`:w<n>`) is not a generated system and has no number here. Pure.
//
// zig(k), unzig(z); OLD_RANGE
// astraOfOld(id) → 'u1:mw:<n>[:<planet>[:<moon>]]' or null
// oldOfAstra(address) → the old id it came from ('E:…'), or null for a number no old id makes
// rogueOfOld(id) → a rogue world's old id ('E:sx,sz[,sy]:w<n>', any case) as Astra's: planet 0 of a numbered system
//   past 2³³ by a hash of the id, 'u1:mw:<n>:0' (Astra has no world without a star: a lone planet far out on its
//   own), or null for anything else. lib/space/world.js's addressOf asks it for a wonder that is a rogue

import { parseSpaceId, sectorKey } from './address.js';
import { hash64 } from './hash64.js';

export const OLD_RANGE = Object.freeze({ systems: 1024, across: 512, updown: 32 });
const MOST = OLD_RANGE.systems * OLD_RANGE.across * OLD_RANGE.across * OLD_RANGE.updown; // 2³³

// (a rogue world's: the 2⁴⁰ numbers just past the range's most, 2³³; past the range: from past those to the last
// safe integer, so neither meets the other or an old id's)
const ROGUE_FROM = 2 ** 33 + 1;
const ROGUE_SPAN = 2 ** 40;
const FAR_FROM = ROGUE_FROM + ROGUE_SPAN;
const FAR_SPAN = Number.MAX_SAFE_INTEGER - FAR_FROM;

export const zig = (k) => (k < 0 ? -2 * k - 1 : 2 * k);
export const unzig = (z) => (z % 2 === 1 ? -(z + 1) / 2 : z / 2);

export function astraOfOld(id) {
  const p = parseSpaceId(id);
  if (!p || p.system === undefined) return null;
  const [x, z, y] = [zig(p.sx), zig(p.sz), zig(p.sy)];
  if (p.system >= OLD_RANGE.systems) return null;
  const inside = x < OLD_RANGE.across && z < OLD_RANGE.across && y < OLD_RANGE.updown;
  const n = inside ? 1 + p.system + OLD_RANGE.systems * (x + OLD_RANGE.across * (z + OLD_RANGE.across * y)) : FAR_FROM + Number(hash64('far', p.sx, p.sy, p.sz, p.system) % BigInt(FAR_SPAN));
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

const WONDER = /^e:(-?\d+),(-?\d+)(?:,(-?\d+))?:w(\d+)$/i;

export function rogueOfOld(id) {
  const m = typeof id === 'string' && WONDER.exec(id);
  if (!m) return null;
  const key = `E:${m[1]},${m[2]}${m[3] !== undefined && Number(m[3]) !== 0 ? `,${m[3]}` : ''}:w${Number(m[4])}`;
  return `u1:mw:${ROGUE_FROM + Number(hash64('rogue:' + key) % BigInt(ROGUE_SPAN))}:0`;
}
