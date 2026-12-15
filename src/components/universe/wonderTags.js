// The wonders named as the generated places are: a tag over the flight with the name and how far
// (places/placeTags.js, laid out with the places' own by chartLabels.js), where each once had a name of its
// own drawn in the sky, in spaced capitals over a line (deepspace.js). The owner, 2026-12-07: “there aren't
// older labels like the wanderer in the sky. Everything should have the same label system with the
// exception of the custom worlds/portals”. The hand-made worlds keep their buttons (UniverseMap.jsx) and the
// portals their names in the sky (deepspace.js).
//
// Named when the old names showed: what the pilot picked, aimed at or is going to, wherever it is; else,
// out of the home system and well clear of it (1.5 of its reach), one the scene names (aim.js's nameShows,
// through the scene's `named`: within NAME_CONE of the nose, or itself and no longer a star). Only those in
// the ship's sector.
//
// TAGGED → [{ id, name, at, reach, sector }]: every wonder but the portals, a row each (its `at` the wonder's
//   own, followed as the worlds go round: deep.js's WONDERS move theirs). A sun's name lists the worlds that
//   go round it (finding.js's sunName, by systems.js): a far world is a point or nothing now, so its sun is
//   where it is looked for
// WORLDS_OF → { sun id: [the names of its worlds, as each world is called (universes.js: `world`, else `label`)] }
// wonderTags(out, { sector, cam: [x, y, z], focus: [id | null], named(id, at) → bool, home }, list = TAGGED)
//   → out, emptied and filled with the rows to name, in list's order: read the same frame, kept for none

import { DEEP, WONDERS, reachOf } from './deep';
import { SOLAR_SOLIDS } from './solarGoals';
import { sunName } from './finding';
import { systemOf } from './systems';
import { UNIVERSES } from './universes';

const UNNAMED = new Set(['portal']); // (named in the sky still: deepspace.js)
const CLEAR = 1.5; // (of its reach: nearer, it's a place you're at, not a name on the sky)

export const WORLDS_OF = Object.freeze(
  UNIVERSES.reduce((by, u) => {
    const star = u.kind === 'core' ? null : systemOf(u.id)?.star;
    if (star && star !== 'sun') (by[star] ??= []).push(u.world ?? u.label);
    return by;
  }, {}),
);
export const TAGGED = [
  ...WONDERS.filter((w) => !UNNAMED.has(w.kind)).map((w) => ({ id: w.id, name: sunName(w.name, WORLDS_OF[w.id]), at: w.at, reach: reachOf(w), sector: w.sector ?? 'main', w })),
  ...SOLAR_SOLIDS.map((body) => ({ ...body, sector: 'main' })),
];

export function wonderTags(out, { sector = 'main', cam, focus = [], named = () => false, home = DEEP.system } = {}, list = TAGGED) {
  out.length = 0;
  if (!cam) return out;
  const outside = Math.sqrt(cam[0] * cam[0] + cam[2] * cam[2]) > home;
  for (const t of list) {
    if (t.sector !== sector) continue;
    if (t.w) t.at = t.w.at; // (the wonder's own place, wherever it has gone round to)
    if (focus.includes(t.id)) {
      out.push(t);
      continue;
    }
    if (!outside) continue;
    const dx = t.at[0] - cam[0];
    const dy = t.at[1] - cam[1];
    const dz = t.at[2] - cam[2];
    if (dx * dx + dy * dy + dz * dz <= (t.reach * CLEAR) ** 2) continue;
    if (named(t.id, t.at)) out.push(t);
  }
  return out;
}
