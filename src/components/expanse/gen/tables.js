// What the expanse is made of, as data: the stars, the planets, who holds
// a system (by how far out from home it is), what's dangerous there and the
// wonders between the systems. sector.js draws from these by weight. Pure.
//
// STAR_CLASSES: [{ class, color: '#rrggbb', size: [least, most] map units, weight }]
// PLANET_TYPES: [{ type, radius: [least, most], colors: ['#rrggbb'…], moons: [least, most], rings: chance, weight }]:
//   the kinds, and the old law's draw, kept as it was: a planet's slot (the place the old law laid it, by which
//   its system's claim and everything placed by that claim stand) and PLANET_SIZE are by it
// PLANET_SIZE_OF: { type: [least, most] }: a planet's radius by its kind since 2026-12-08, a giant well under
//   any star (planetsOf also holds every planet under GIANT_OF_STAR of its own star's size)
// GIANT_OF_STAR: the most of its star's size a planet may be
// ZONES: [{ zone, inside, bare?, weights: { type: w } }], from the star out: a planet is in the first zone
//   whose `inside` its orbit over its star's full light (starlight.js's fullOf) is under; a bare zone's
//   planets keep no moons or rings
// HOSTS: { class: { type: × } }: what a star of a class makes more or less of than a sun like ours
// kindsAt(zone, starClass) → [{ ...PLANET_TYPES row, weight }]: the kinds a planet there is drawn from
// FACTIONS: [{ upTo: Chebyshev distance in sectors, list: [{ id, name, weight }] }];
//   factionBand(d) → that band's list. The id 'generated' stands for a
//   faction sector.js names there and then.
// HAZARDS: [null, 'storm', 'pirates', 'minefield']; hazardWeights(d) → [[hazard, weight]…]
// WONDERS: [{ kind, size: [least, most] (its radius), weight }]; WONDER_KINDS: their kinds
// STATION_NAMES: what a station is called after its system's name
// THING_NAMES: what a thing round a system is called after it (lane 4a's: a field, an ice field,
//   a rig, a fleet, a shipyard); a comet is its system's own

export const STAR_CLASSES = [
  { class: "O", color: "#9bb0ff", size: [320, 420], weight: 0.4 },
  { class: "B", color: "#aabfff", size: [260, 360], weight: 1 },
  { class: "A", color: "#cad7ff", size: [200, 300], weight: 2 },
  { class: "F", color: "#f8f7ff", size: [160, 240], weight: 3 },
  { class: "G", color: "#fff4ea", size: [130, 200], weight: 4 },
  { class: "K", color: "#ffd2a1", size: [100, 170], weight: 5 },
  { class: "M", color: "#ffb56c", size: [80, 140], weight: 7 },
  { class: "white dwarf", color: "#e8f0ff", size: [60, 90], weight: 0.8 },
  { class: "neutron", color: "#b8f4ff", size: [60, 80], weight: 0.3 },
];

export const PLANET_TYPES = [
  {
    type: "rock",
    radius: [18, 50],
    colors: ["#8a7f73", "#6f6a64", "#a39383", "#5c544c"],
    moons: [0, 2],
    rings: 0.03,
    weight: 5,
  },
  {
    type: "ice",
    radius: [20, 60],
    colors: ["#d8ecf5", "#b9d9ea", "#eaf6fb", "#9cc4d9"],
    moons: [0, 2],
    rings: 0.08,
    weight: 3,
  },
  {
    type: "gas",
    radius: [80, 140],
    colors: ["#d9b38c", "#c99c6e", "#a7c4d9", "#e0c9a6", "#b5a0d0"],
    moons: [1, 6],
    rings: 0.3,
    weight: 3,
  },
  {
    type: "lava",
    radius: [18, 45],
    colors: ["#5a1d0f", "#7a2a12", "#3d140b"],
    moons: [0, 1],
    rings: 0,
    weight: 1.5,
  },
  {
    type: "ocean",
    radius: [30, 70],
    colors: ["#1f5f8b", "#2a7bb0", "#174a6e"],
    moons: [0, 3],
    rings: 0.05,
    weight: 1.5,
  },
  {
    type: "desert",
    radius: [24, 60],
    colors: ["#d4a96a", "#c28f4f", "#e3c08a"],
    moons: [0, 2],
    rings: 0.05,
    weight: 2,
  },
  {
    type: "forest",
    radius: [28, 65],
    colors: ["#3f7a3a", "#2f6a3f", "#5a8a3c"],
    moons: [0, 2],
    rings: 0.03,
    weight: 1,
  },
  {
    type: "ringed",
    radius: [70, 130],
    colors: ["#e6d3a3", "#c8b48a", "#d1c2e0"],
    moons: [1, 5],
    rings: 1,
    weight: 1,
  },
];

// How big each kind is, against its star: a sun-like star (G, 130 to 200) is two to three times a gas
// giant across and four to ten times a rocky world, where the old law's giants (PLANET_TYPES' 80 to 140)
// were as big as their star, and in one system in ten bigger. The true ratios (a tenth for Jupiter, a
// hundredth for the Earth) would leave a world a speck beside its sun, so they are pressed together:
// the order holds, a giant two or three rocky worlds across, a super-Earth the biggest rock.
export const PLANET_SIZE_OF = Object.freeze({
  rock: Object.freeze([14, 42]),
  ice: Object.freeze([14, 44]),
  gas: Object.freeze([54, 96]),
  lava: Object.freeze([12, 36]),
  ocean: Object.freeze([22, 52]),
  desert: Object.freeze([18, 48]),
  forest: Object.freeze([22, 50]),
  ringed: Object.freeze([48, 88]),
});
export const GIANT_OF_STAR = 0.55;

// Where each kind forms, by how much of its star's light it takes. `inside` is the orbit over the
// distance at which the star lights a world as the Sun lights the Earth (its full, starlight.js),
// pressed as the sizes are (the true distances' square root): the Sun's zones are Mercury's 0.39 AU
// (0.62), the habitable belt from Venus to Mars (0.88 to 1.25), the frost line at 2.7 AU (1.65) where
// water freezes and the giants form, and past Saturn's 10 AU (3.2) the ice giants and the icy worlds.
// Lava worlds only skim their star; the living worlds keep to the habitable belt; giants form past the
// frost line (a hot one inside it is rare, as hot Jupiters are); ice is far out. Close in, a planet's
// moons and rings are torn off or boiled away, so a scorched world has none.
export const ZONES = Object.freeze([
  { zone: 'scorched', inside: 0.62, bare: true, weights: { lava: 5, rock: 3, desert: 1.2, gas: 0.25 } },
  { zone: 'hot', inside: 0.88, weights: { rock: 3, desert: 3, lava: 1, ocean: 0.3, gas: 0.2 } },
  { zone: 'temperate', inside: 1.25, weights: { ocean: 3, forest: 2.5, desert: 1.5, rock: 1.5, ice: 0.1, gas: 0.25 } },
  { zone: 'cool', inside: 1.65, weights: { rock: 3, desert: 2, ice: 1.5, ocean: 0.3, gas: 0.4 } },
  { zone: 'giants', inside: 3.2, weights: { gas: 5, ringed: 2.5, ice: 1.5, rock: 0.6 } },
  { zone: 'cold', inside: Infinity, weights: { ice: 4, gas: 3, ringed: 1.5, rock: 0.5 } },
].map((z) => Object.freeze({ ...z, weights: Object.freeze(z.weights) })));

// What a star makes more or less of. A red dwarf's disc is light: few giants, many rocky worlds. The
// hottest stars burn out in millions of years, too soon for life. A white dwarf is what a sun leaves:
// its near worlds were swallowed as it swelled, and what is left is cores, ice and the giants far out.
// A pulsar's worlds are bare rock and ice, under its wind.
export const HOSTS = Object.freeze({
  O: Object.freeze({ forest: 0, ocean: 0.3 }),
  B: Object.freeze({ forest: 0, ocean: 0.5 }),
  A: Object.freeze({ forest: 0.5, gas: 1.2, ringed: 1.2 }),
  F: Object.freeze({ gas: 1.2, ringed: 1.2 }),
  G: Object.freeze({}),
  K: Object.freeze({ gas: 0.7, ringed: 0.7 }),
  M: Object.freeze({ gas: 0.25, ringed: 0.2, rock: 1.4, ocean: 1.3 }),
  'white dwarf': Object.freeze({ forest: 0, ocean: 0.2, lava: 0.3, rock: 1.6 }),
  neutron: Object.freeze({ forest: 0, ocean: 0, desert: 0.3, lava: 0.2, rock: 3, gas: 0.3, ringed: 0.3 }),
});

const KINDS_AT = new Map();
export function kindsAt(zone, starClass) {
  const key = `${zone}|${starClass}`;
  let list = KINDS_AT.get(key);
  if (list) return list;
  const z = ZONES.find((x) => x.zone === zone) ?? ZONES[0];
  const host = HOSTS[starClass] ?? HOSTS.G;
  list = PLANET_TYPES.map((t) => ({ ...t, weight: (z.weights[t.type] ?? 0) * (host[t.type] ?? 1) })).filter((t) => t.weight > 0);
  // (a star that makes nothing a zone allows still makes rock there)
  if (!list.length) list = PLANET_TYPES.filter((t) => t.type === 'rock');
  KINDS_AT.set(key, list);
  return list;
}

// Near home the authored sides' factions hold the space (sides.js's ids);
// further out more of it's nobody's, or a faction of its own
export const FACTIONS = [
  {
    upTo: 1,
    list: [
      { id: "empire", name: "The Galactic Empire", weight: 3 },
      { id: "federation", name: "The Galactic Federation", weight: 3 },
      { id: "dea", name: "The DEA", weight: 1 },
      { id: "independent", name: "Independent", weight: 1 },
    ],
  },
  {
    upTo: 4,
    list: [
      { id: "empire", name: "The Galactic Empire", weight: 1.5 },
      { id: "federation", name: "The Galactic Federation", weight: 1.5 },
      { id: "independent", name: "Independent", weight: 3 },
      { id: "generated", name: "", weight: 3 },
    ],
  },
  {
    upTo: Infinity,
    list: [
      { id: "independent", name: "Independent", weight: 4 },
      { id: "generated", name: "", weight: 5 },
    ],
  },
];
export const factionBand = (d) => FACTIONS.find((b) => d <= b.upTo).list;
// what a generated faction calls itself after its name
export const FACTION_KINDS = [
  "Compact",
  "League",
  "Hegemony",
  "Concord",
  "Syndicate",
  "Collective",
  "Dominion",
  "Accord",
  "Free Worlds",
  "Combine",
];

export const HAZARDS = [null, "storm", "pirates", "minefield"];
export const hazardWeights = (d) => [
  [null, 10],
  ["storm", 0.5 + 0.4 * d],
  ["pirates", 0.3 + 0.5 * d],
  ["minefield", 0.1 + 0.25 * d],
];

export const WONDERS = [
  { kind: "nebula", size: [1200, 2800], weight: 3 },
  { kind: "pulsar", size: [200, 500], weight: 1 },
  { kind: "derelict", size: [300, 900], weight: 2 },
  { kind: "rogue", size: [100, 260], weight: 2 },
];
export const WONDER_KINDS = WONDERS.map((w) => w.kind);
// How much of a middle-layer wonder's size is drawn, and solid (scene/nearThings.js): a pulsar and a derelict are a
// small thing in a wide berth, a rogue world half its size through. A nebula is all of it, and nothing solid. What
// parks a ship there goes by this (universe/places/cards.js), not by the berth
export const WONDER_DRAWN = Object.freeze({ pulsar: 0.15, derelict: 0.12, rogue: 0.5 });

export const STATION_NAMES = [
  "Station",
  "Dock",
  "Exchange",
  "Port",
  "Yards",
  "Waystation",
];

export const THING_NAMES = Object.freeze({ field: 'Belt', icefield: 'Ice', rig: 'Rig', fleet: 'Fleet', shipyard: 'Yards' });
export const cometName = (system) => `${system}’s Comet`;
