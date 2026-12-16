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
// A neighbourhood can hold several systems. Each named planet takes one
// outer orbit around its own sun, leaving the inner orbits to the seed.
// Their bands keep clear of the earlier middle layer and of one another.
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
    about: 'Capes and robots under the suns of Ember, Brio and Volt.',
    // Each world keeps a separate sun and room for its own inner planets.
    centre: [188500, 300, -152000],
    members: { marvel: [-3750, 215, 1730], invincible: [3277, -250, 5360], transformers: [2475, 585, -13416] },
    landmarks: { ember: [0, 0, 0], brio: [1601, -325, 9080], volt: [3077, 510, -17451] },
  },
  {
    id: 'oldroads',
    name: 'The Old Roads',
    about: 'Wizards and rings, in the light of the Veil.',
    centre: [-274000, -250, 126000],
    members: { middleearth: [-7800, -200, 2600], potter: [9534, -125, -8984] },
    // (The Veil, at its true size since 2026-12-16 (50 ly, nebula/size.js), lies in open space 125,000 off, where it
    // was [1200, 0, -6800] among these suns: it would have held Middle-earth, Vesper and Auryn. The point is the
    // real-galaxy lane's search, the nearest whose clear ball misses every laid place by three times its reach)
    landmarks: { veil: [-116000, 0, -51000], vesper: [-1500, 250, 7900], auryn: [10532, -200, -12940] },
  },
  {
    id: 'earthside',
    name: 'Earthside',
    about: 'Four nearby suns and the worlds most like home.',
    centre: [124000, -125, 232000],
    members: { breakingbad: [-14739, 150, 695], office: [-10133, -300, 8471], caribbean: [10656, 175, 7700] }, // (Earth, the travel world, was here: it is home now, layout.js)
    landmarks: { halcyon: [0, 0, 0], laurel: [-13991, -375, 9797], maris: [13084, 100, 10979], solano: [-18709, 75, 1637] },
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
    // (The Cradle was this neighbourhood's middle. At its true size since 2026-12-16 (25 ly, nebula/size.js) it would
    // have held Music and Chorus, so it lies in open space 57,000 off, its edge clear of them, by the same search; the
    // middle stays, so nothing here moves)
    landmarks: { cradle: [-57000, 0, -5000], chorus: [11670, 300, -500] },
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
