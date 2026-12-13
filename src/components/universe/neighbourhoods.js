// The universe's neighbourhoods: where the fandoms' worlds live, out past
// the Core. Pure numbers, tested in Node: layout.js puts each world at its
// neighbourhood's centre plus its own offset, deep.js its landmarks, and
// regions.js makes each one a region.
//
// The Core (sector 0, 0, 0) holds the home system: the sun and the site's own
// stations (Home, Experience, Projects, Résumé, Contact, Terminal), where
// every new pilot starts, with a handful of wonders round it (the Maw,
// Aurelia, Glacia, the Wanderer, the Graveyard) and the rim. The fandoms
// are out in the Expanse, one to three and a half sectors away (a sector is
// 120,000), each neighbourhood bunched loosely round a landmark, with the
// generated systems all round and between them. The jump gets you there.
//
// Round a star, a neighbourhood's worlds are a system: each at its own
// distance from it, a thousand and more apart (Hero Reach's 4,100, 5,700 and
// 7,500 from Ember; Earthside's 4,100 to 8,200 from Halcyon), so the nearest
// is in more of its light and the farthest in less (lighting.js's
// worldShare, systems.js; laid so on 2026-12-05: till then all sat about
// 5,700 out). A neighbourhood lit by a glow has no star to be a system of.
//
// Each centre sits where the Expanse's old middle layer (expanse/gen's
// makeSector, fingerprinted and never moved) left the most room in that
// part of the sky: neighbourhoods.test.js holds every member clear of every
// old system and wonder near it. The newer generator (expanse/gen/space.js)
// keeps out of the members by itself (keepOuts.js).
//
// NEIGHBOURHOODS: [{ id, name, centre: [x, y, z], members: { id: [dx, dy, dz] },
//   landmarks: { wonderId: [dx, dy, dz] }, light?: { at: [dx, dy, dz], colour }, beacon?: wonderId, about }]
//   (light: what lights a neighbourhood with no star among its landmarks,
//   lighting.js; a light alone, nothing drawn or solid there: none has, since
//   every world has a sun. beacon: the landmark its region's beacon stands
//   by, regions.js, where the middle of its members would be on a world's ring)
// NEIGHBOURHOOD_OF: id (a world or a wonder) → its neighbourhood's id
// memberAt(id) → [x, y, z] for a member or a landmark, null for anything else

import { sectorAt } from '../../lib/space/address';

export const NEIGHBOURHOODS = Object.freeze([
  {
    id: 'heroes',
    name: 'Hero Reach',
    about: 'Capes and robots round a red giant.',
    // (2,500 further from its sector's face than it was laid, Ember and its worlds together, 2026-12-06: so
    // Cybertron's ring round Ember, 7,445 out, keeps a keep's width inside the face; till then it was held)
    centre: [188500, 300, -152000],
    members: { marvel: [-3750, 215, 1730], invincible: [3800, -250, 4200], transformers: [1560, 585, -7280] },
    landmarks: { ember: [0, 0, 0] },
  },
  {
    id: 'oldroads',
    name: 'The Old Roads',
    about: 'Wizards and rings, in the light of the Veil.',
    centre: [-274000, -250, 126000],
    members: { middleearth: [-7800, -200, 2600], potter: [5600, 350, 6600] },
    // (Vesper, the young star at the Veil's edge that lights them: out of its gas, between its two worlds.
    // The Veil drifted off the way it lay from Vesper, 2026-12-06, to 15,000 from it: its gas, 5,500 across
    // its middle, was in the way of both worlds' rings round Vesper, so they were held)
    landmarks: { veil: [1200, 0, -6800], vesper: [-1500, 250, 7900] },
  },
  {
    id: 'earthside',
    name: 'Earthside',
    about: 'The worlds most like home, round a warm sun.',
    centre: [124000, -125, 232000],
    members: { breakingbad: [-3600, 150, -1950], office: [-1200, -300, 5400], caribbean: [6500, 175, 2090], travel: [3640, 560, -7280] },
    landmarks: { halcyon: [0, 0, 0] },
  },
  {
    id: 'stage',
    name: 'The Stage',
    about: 'Music, alone with a stellar nursery.',
    centre: [-58000, 175, 295000],
    members: { music: [8200, 250, 1500] },
    // (Chorus, the newborn star out of the Cradle that lights it: clear of its gas, on Music's side. Moved in
    // beside Music, 2026-12-06, 4,000 off it, away from the Cradle and from the sector's face: Music's ring
    // round it, 8,500 out from where it was, ran through the gas and over the face, so it was held; now the
    // ring keeps 1,700 clear of the gas and 1,200 inside the face, and Music its 3,900 from every place)
    landmarks: { cradle: [0, 0, 0], chorus: [11670, 300, -500] },
  },
  {
    id: 'arcade',
    name: 'The Arcade Drift',
    about: 'Games, between a pair of suns and a pulsar.',
    centre: [-176000, 240, -196000],
    members: { gaming: [0, 125, 0] },
    landmarks: { twins: [-5200, -100, -2400], lantern: [4800, 200, 3200] },
  },
  {
    id: 'rift',
    name: 'The Curve Rift',
    about: 'Rick and Morty’s world, and the portal into the Central Finite Curve.',
    centre: [-392000, -60, -55000],
    members: { rickmorty: [0, -150, 0] },
    // (Schism, the green sun the rift's glow came from, where the glow was)
    landmarks: { schism: [-6000, 1200, 4000] }, // (under the ceiling: the autopilot parks level with it)
    // (its beacon by its sun, 2026-12-06: reckoned from its world and the portal, it stood 160 off the world, on the
    // ring the world goes round Schism on)
    beacon: 'schism',
  },
  {
    id: 'maelstrom',
    name: 'The Maelstrom',
    about: 'The hyperspace gate to a galaxy far, far away.',
    centre: [401000, 60, 54000],
    members: { starwars: [0, 0, 0] },
    // (Lodestar, the white sun whose glare the Maelstrom was lit by, where that glare came from, brought under the
    // ceiling so the autopilot parks level with it: every world has a sun, the owner's word of 2026-12-06)
    landmarks: { lodestar: [6000, 1100, -4000] },
  },
].map((n) => Object.freeze(n)));

export const NEIGHBOURHOOD_OF = Object.freeze(Object.fromEntries(NEIGHBOURHOODS.flatMap((n) => [...Object.keys(n.members), ...Object.keys(n.landmarks)].map((id) => [id, n.id]))));

const BY_ID = new Map(NEIGHBOURHOODS.map((n) => [n.id, n]));
export const neighbourhoodById = (id) => BY_ID.get(id) ?? null;

// the neighbourhood whose worlds, landmarks or middle are in a sector ([sx, sy, sz]), or null
// (light: what the chart and regionOf.js both ask, with no generator behind it)
let owned = null;
export function neighbourhoodInSector([sx, sy, sz]) {
  if (!owned) {
    owned = new Map();
    for (const n of NEIGHBOURHOODS) {
      for (const id of [...Object.keys(n.members), ...Object.keys(n.landmarks)]) owned.set(sectorAt(...memberAt(id)).join(','), n);
      owned.set(sectorAt(...n.centre).join(','), n);
    }
  }
  return owned.get(`${sx},${sy},${sz}`) ?? null;
}

export const offsetFrom = (n, [dx, dy, dz]) => [n.centre[0] + dx, n.centre[1] + dy, n.centre[2] + dz];

export function memberAt(id) {
  const n = BY_ID.get(NEIGHBOURHOOD_OF[id]);
  if (!n) return null;
  const off = n.members[id] ?? n.landmarks[id];
  return [n.centre[0] + off[0], n.centre[1] + off[1], n.centre[2] + off[2]];
}
