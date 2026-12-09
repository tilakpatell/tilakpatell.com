// Which region a sector of the universe is in: the Core (sector 0, 0, 0),
// a hand-made neighbourhood (a sector any of its worlds or landmarks is
// in: neighbourhoods.js), or past them the Expanse's generated regions
// (lib/space/regions.js), forever. Pure, tested in Node. Loading this
// hands it to the market (market/areas.js's setRegions), and the scene
// takes areaOf from here so it does; regionNote is what the HUD says on
// crossing into a sector. The Core and the neighbourhoods have names; of the
// Expanse's generated regions only a major area has one (lib/space/regions.js:
// one region in each block of 18 sectors a side, so a name is rare), said once
// as the ship crosses into it; every other sector out there is said by its
// number, as the chart reads it.
//
// regionOf([sx, sy, sz]) → { id, kind: 'core' | 'neighbourhood' | 'portal' | a region kind, name?, danger, richness }
//   (the two portals' neighbourhoods, the Maelstrom and the Curve Rift, are kind 'portal': the market's;
//   a generated region has a name only when it's a major area)
// regionNote(sectorKey, from?) → 'Hero Reach · E:9,2' in a neighbourhood; out in the Expanse 'Sector 4, 0, 1',
//   or 'The Dunara Graveyard · Sector 4, 0, 1' crossing into a major area from outside it (`from`: the
//   sector the ship was in, so a flight through its nine sectors names it once); null for the Core and
//   for no sector
// galaxyNote(sectorKey, from) → 'Between the galaxies · the nearest is The Ashune Cloud' crossing out of a
//   galaxy's band (sky/place.js's: where the sky's band is gone), 'Into The Ashune Cloud' crossing into one,
//   and null on any other line: what the sky going dark out there is, said (the owner, 2026-12-09: far from
//   home “the background got weird”)
// areaOf: market/areas.js's, with these regions in

import { generatedRegion } from '../../lib/space/regions';
import { parseSectorKey, sectorCentre } from '../../lib/space/address';
import { BAND_OUT, discOver, galaxyAt } from './sky/place';
import { neighbourhoodInSector } from './neighbourhoods';
import { areaOf, setRegions } from './market/areas';
import { CHART_WORDS } from './words';

const CORE = Object.freeze({ id: 'core', kind: 'core', name: 'The Core', danger: 0, richness: 0 });
const PORTALS = new Set(['maelstrom', 'rift']);
// (the hand-made neighbourhoods: how dangerous and rich each is, by what's there)
const FEEL = { heroes: [0.3, 0.45], oldroads: [0.2, 0.4], earthside: [0.15, 0.35], stage: [0.05, 0.3], arcade: [0.15, 0.35], rift: [0.4, 0.5], maelstrom: [0.45, 0.5] };

export function regionOf(sector) {
  if (!Array.isArray(sector) || sector.length < 3 || !sector.every(Number.isFinite)) return CORE;
  const [sx, sy, sz] = sector;
  if (!sx && !sy && !sz) return CORE;
  const n = neighbourhoodInSector([sx, sy, sz]);
  if (n) {
    const [danger, richness] = FEEL[n.id] ?? [0.2, 0.3];
    return { id: n.id, kind: PORTALS.has(n.id) ? 'portal' : 'neighbourhood', name: n.name, danger, richness };
  }
  return generatedRegion(sector);
}

const GENERATED = /^R:/;
export function regionNote(key, from = null) {
  const at = parseSectorKey(key);
  if (!at) return null;
  const r = regionOf(at);
  if (r.kind === 'core') return null;
  if (!GENERATED.test(r.id)) return `${r.name} · ${key}`;
  const was = parseSectorKey(from);
  const inside = was !== null && regionOf(was).id === r.id;
  return r.name && !inside ? `${r.name} · ${CHART_WORDS.sector(at)}` : CHART_WORDS.sector(at);
}

// (the galaxy a sector's in, or null out between them: its band is gone past BAND_OUT's far end)
const galaxyIn = (at) => {
  const p = sectorCentre(...at);
  const g = galaxyAt(p);
  return { g, id: discOver(g, p) < BAND_OUT[1] ? g.id : null };
};
export function galaxyNote(key, from = null) {
  const at = parseSectorKey(key);
  const was = parseSectorKey(from);
  if (!at || !was) return null;
  const now = galaxyIn(at);
  if (now.id === galaxyIn(was).id) return null;
  return now.id === null ? CHART_WORDS.between(now.g.name) : CHART_WORDS.into(now.g.name);
}

setRegions(regionOf);

export { areaOf };
