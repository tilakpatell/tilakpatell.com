// Which region a sector of the universe is in: the Core (sector 0, 0, 0),
// a hand-made neighbourhood (a sector any of its worlds or landmarks is
// in: neighbourhoods.js), or past them the Expanse's generated regions
// (lib/space/regions.js), forever. Pure, tested in Node. Loading this
// hands it to the market (market/areas.js's setRegions), and the scene
// takes areaOf from here so it does; regionNote is what the HUD says on
// crossing into a sector.
//
// regionOf([sx, sy, sz]) → { id, kind: 'core' | 'neighbourhood' | 'portal' | a region kind, name, danger, richness }
//   (the two portals' neighbourhoods, the Maelstrom and the Curve Rift, are kind 'portal': the market's)
// regionNote(sectorKey) → 'The Varn Rime · E:4,1' (or the neighbourhood's name), or null for no sector
// areaOf: market/areas.js's, with these regions in

import { generatedRegion } from '../../lib/space/regions';
import { parseSectorKey, sectorAt } from '../../lib/space/address';
import { NEIGHBOURHOODS, memberAt } from './neighbourhoods';
import { areaOf, setRegions } from './market/areas';

const CORE = Object.freeze({ id: 'core', kind: 'core', name: 'The Core', danger: 0, richness: 0 });
const PORTALS = new Set(['maelstrom', 'rift']);
// (the hand-made neighbourhoods: how dangerous and rich each is, by what's there)
const FEEL = { heroes: [0.3, 0.45], oldroads: [0.2, 0.4], earthside: [0.15, 0.35], stage: [0.05, 0.3], arcade: [0.15, 0.35], rift: [0.4, 0.5], maelstrom: [0.45, 0.5] };

// every sector a neighbourhood's worlds and landmarks are in
const OWN = new Map();
for (const n of NEIGHBOURHOODS) {
  for (const id of [...Object.keys(n.members), ...Object.keys(n.landmarks)]) {
    const at = memberAt(id);
    OWN.set(sectorAt(...at).join(','), n);
  }
  OWN.set(sectorAt(...n.centre).join(','), n);
}

export function regionOf(sector) {
  if (!Array.isArray(sector) || sector.length < 3 || !sector.every(Number.isFinite)) return CORE;
  const [sx, sy, sz] = sector;
  if (!sx && !sy && !sz) return CORE;
  const n = OWN.get(`${sx},${sy},${sz}`);
  if (n) {
    const [danger, richness] = FEEL[n.id] ?? [0.2, 0.3];
    return { id: n.id, kind: PORTALS.has(n.id) ? 'portal' : 'neighbourhood', name: n.name, danger, richness };
  }
  return generatedRegion(sector);
}

export function regionNote(key) {
  const at = parseSectorKey(key);
  if (!at) return null;
  const r = regionOf(at);
  return r.kind === 'core' ? null : `${r.name} · ${key}`;
}

setRegions(regionOf);

export { areaOf };
