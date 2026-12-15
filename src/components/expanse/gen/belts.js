// A system's belt: rubble in a gap of its planets, going round its star. The
// generator made no belt (its `field` list is a clump out at a share of the
// system's reach); a system read as a star with planets strung on it and
// nothing between. This is a layer over what is there, from a stream of the
// system's own, so nothing the system had is touched: no id, nothing solid,
// never stored. It is scenery, as a mined moon's workings are.
//
// A belt lies in the widest gap between two neighbouring planets' whole
// reaches (their moons' and rings' too), or past the last planet where no gap
// is wide enough, and keeps BELT.clear off each: the universe parks a ship at
// a system on the edge of a planet's band (places/park.js's gapRadius, 56
// past its extent), which is inside that margin, so no park is in a belt.
//
// A region leans its belts, which is how its systems differ at a glance: how
// likely a system is to have one, how wide, and what it is made of. The Rime's
// are ice, a forge's worked rock, a graveyard's dark wreckage, a nursery's
// thick dust; the Quiet has few.
//
// BELT: its numbers; BELT_LEAN: { [region kind]: { share, kind, wide } }, a region's lean
//   (share multiplies the chance, wide the width)
// BELT_KINDS: { [kind]: { colours: [bright, dark], dust } } what each is made of: its rocks' two
//   tones and how thick its dust lies (0 … 1)
// gapsOf(system) → [{ inner, outer }]: the room between its planets that no planet's reach comes
//   within BELT.clear of, widest first
// beltOf(system, region = null) → null | { inner, outer, mid, thick, kind, colours, dust, seed, revs }
//   (system: an addBodies'd row; region: lib/space/regions.js's, or null in the Core). thick is its
//   depth above and below its plane; seed a number the drawing scatters its rocks from; revs its
//   turns a cycle, its middle's by the orbits' own law

import { ASTRA_WORLDS } from '../../../lib/space/astraWorlds.js';
import { extentOf } from './extent';
import { revsFor } from './orbits';
import { hash64, range, rngOf } from './seed';

export const BELT = Object.freeze({ share: 0.5, clear: 60, least: 70, width: [70, 280], outer: [1.12, 1.3], thick: [5, 16] });
export const BELT_KINDS = Object.freeze({
  rock: Object.freeze({ colours: ['#8a7f73', '#544b43'], dust: 0.35 }),
  ice: Object.freeze({ colours: ['#cfe3ee', '#8fa7b6'], dust: 0.5 }),
  ore: Object.freeze({ colours: ['#a8744e', '#5e4534'], dust: 0.4 }),
  wreck: Object.freeze({ colours: ['#5d6068', '#2b2d33'], dust: 0.25 }),
  dust: Object.freeze({ colours: ['#b79a78', '#7a6650'], dust: 0.9 }),
});
export const BELT_LEAN = Object.freeze({
  reef: Object.freeze({ share: 1, kind: 'rock', wide: 1 }),
  grave: Object.freeze({ share: 1.3, kind: 'wreck', wide: 1.1 }),
  cradle: Object.freeze({ share: 1.7, kind: 'dust', wide: 1.5 }),
  ice: Object.freeze({ share: 1.6, kind: 'ice', wide: 1.2 }),
  forge: Object.freeze({ share: 1.5, kind: 'ore', wide: 1 }),
  haven: Object.freeze({ share: 0.9, kind: 'wreck', wide: 0.9 }),
  deep: Object.freeze({ share: 0.35, kind: 'rock', wide: 0.8 }),
});
const PLAIN = Object.freeze({ share: 1, kind: 'rock', wide: 1 });

export function gapsOf(system) {
  // each planet's band, its reach and the clear margin either side; a giant's can swallow a small
  // neighbour's whole, so the room is what no band covers, not what lies between two neighbours
  const bands = (system.planets ?? []).map((p) => [p.orbit * (1 - (p.inwardShare ?? 0)) - extentOf(p) - BELT.clear, p.orbit + extentOf(p) + BELT.clear]).sort((a, b) => a[0] - b[0]);
  const gaps = [];
  let covered = bands.length ? bands[0][1] : 0;
  for (let i = 1; i < bands.length; i++) {
    if (bands[i][0] - covered >= BELT.least) gaps.push({ inner: covered, outer: bands[i][0] });
    covered = Math.max(covered, bands[i][1]);
  }
  return gaps.sort((a, b) => b.outer - b.inner - (a.outer - a.inner));
}

export function beltOf(system, region = null) {
  const lean = BELT_LEAN[region?.kind] ?? PLAIN;
  const rng = rngOf(hash64(system.seed, 'belt'));
  // (every draw is made whatever the lean, so a system's belt is the same belt in any region, only kept or not)
  const roll = rng();
  const want = range(rng, ...BELT.width);
  const place = rng();
  const out = range(rng, ...BELT.outer);
  const thick = range(rng, ...BELT.thick);
  const own = rng();
  const seed = Math.floor(rng() * 4294967296);
  if (roll >= BELT.share * lean.share) return null;
  // (a gap out past three of its star's sizes, as the old law's first planet always stood: a system packed close,
  // its bodies Astra's, can open one nearer in, systems.js)
  const [gap] = ASTRA_WORLDS ? gapsOf(system).filter((g) => g.inner > system.star.size * 3) : gapsOf(system);
  let inner;
  let outer;
  if (gap) {
    const width = Math.min(gap.outer - gap.inner, want * lean.wide);
    inner = gap.inner + (gap.outer - gap.inner - width) * place;
    outer = inner + width;
  } else {
    // no gap wide enough: out past everything the system holds
    const last = (system.planets ?? []).reduce((m, p) => Math.max(m, p.orbit + extentOf(p)), system.star.size * 3);
    inner = last * out + BELT.clear;
    outer = inner + want * lean.wide;
  }
  // (one system in five keeps a plain rock belt whatever its region, so a region leans and is not a rule)
  const kind = own < 0.2 ? 'rock' : lean.kind;
  const mid = (inner + outer) / 2;
  return { inner, outer, mid, thick, kind, colours: BELT_KINDS[kind].colours, dust: BELT_KINDS[kind].dust, seed, revs: revsFor(mid) };
}
