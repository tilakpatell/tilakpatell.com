// The goods there are: what a hold carries, a station trades and a field,
// a wreck or a far region gives. Common goods move along the stations' chain
// (stations.js); each area's specialties are cheap where they're made and
// worth more the further they're hauled (prices.js); the rares, found only far
// from the Core, are what a ship's Mk IV and Mk V take (ships/tiers.js's
// RARE_OF, catalog.js's GOOD_NAME: the same ids). The design:
// docs/superpowers/specs/2026-11-18-ships-market-exploration-design.md,
// section 2. Pure data.
//
// The made goods (works.js's workshop) are used, not only sold: a hull patch
// takes the hull's wear down anywhere, and a tier's parts (plating, coils,
// boards) go into a ship's Mk III to Mk V. How each good looks and reads, its
// icon, colour and story: looks.js.
//
// GOODS: { [id]: { id, family, name, base (credits a unit), one? (its name
//   for one, where its own is a plural), many? (for more, where its own is
//   singular), rare?, pure?, contraband? } }; FAMILIES; goodById(id) → a good
//   or null; isGood(id); goodName(id, n) → its name for that count

export const FAMILIES = ['raw', 'salvage', 'trade', 'refined', 'made', 'specialty', 'rare'];

const good = (id, family, name, base, extra = {}) => Object.freeze({ id, family, name, base, ...extra });

const LIST = [
  good('iron', 'raw', 'Iron ore', 12),
  good('titanium', 'raw', 'Titanium', 24),
  good('ice', 'raw', 'Ice', 10),
  good('gas', 'raw', 'Gas', 16),
  good('organics', 'raw', 'Organics', 14), // (a forest's or an ocean's world: the planets' traits, lib/space/traits.js)
  good('scrap', 'salvage', 'Scrap', 14),
  good('components', 'salvage', 'Components', 40, { one: 'Component' }),
  good('datacores', 'salvage', 'Data cores', 70, { one: 'Data core' }),
  good('food', 'trade', 'Food', 18),
  good('medicine', 'trade', 'Medicine', 45),
  good('machinery', 'trade', 'Machinery', 55),
  good('electronics', 'trade', 'Electronics', 60),
  good('luxuries', 'trade', 'Luxuries', 90, { one: 'Luxury' }),
  good('munitions', 'trade', 'Munitions', 50),
  good('alloys', 'refined', 'Alloys', 38, { one: 'Alloy' }),
  good('fuelcells', 'refined', 'Fuel cells', 48, { one: 'Fuel cell' }),
  // (made at a station's workshop from refined goods, and used: works.js)
  good('patches', 'made', 'Hull patches', 70, { one: 'Hull patch' }),
  // (a ship's tier parts: a Mk III to Mk V takes some, ships/tiers.js's PART_OF; each worth what went into it)
  good('plating', 'made', 'Hull plating', 116),
  good('coils', 'made', 'Drive coils', 136, { one: 'Drive coil' }),
  good('boards', 'made', 'Control boards', 118, { one: 'Control board' }),
  // (a fight's aids, used from the Cargo tab: aids.js; each worth what goes into it)
  good('cells', 'made', 'Shield cells', 136, { one: 'Shield cell' }),
  good('ammo', 'made', 'Ammo packs', 138, { one: 'Ammo pack' }),
  // (each area's own: areas.js says where)
  good('vibranium', 'specialty', 'Vibranium ore', 120),
  good('energon', 'specialty', 'Energon cubes', 110, { one: 'Energon cube' }),
  good('mithril', 'specialty', 'Mithril', 130),
  good('herbs', 'specialty', 'Potion herbs', 60, { one: 'Potion herb' }),
  good('paper', 'specialty', 'Dunder Mifflin paper', 30),
  good('rum', 'specialty', 'Rum and spices', 55),
  good('pollos', 'specialty', 'Pollos chicken', 40),
  good('vinyl', 'specialty', 'Vinyl records', 70, { one: 'Vinyl record' }),
  good('rigs', 'specialty', 'Stage rigs', 85, { one: 'Stage rig' }),
  good('arcade', 'specialty', 'Arcade boards', 75, { one: 'Arcade board' }),
  good('imperialscrap', 'specialty', 'Imperial scrap', 45),
  good('spice', 'specialty', 'Spice', 150),
  good('kyber', 'specialty', 'Kyber crystals', 180, { one: 'Kyber crystal' }),
  good('bacta', 'specialty', 'Bacta', 95),
  good('tibanna', 'specialty', 'Tibanna gas', 80),
  good('portalfluid', 'specialty', 'Portal fluid', 140),
  good('plumbus', 'specialty', 'Plumbuses', 65, { one: 'Plumbus' }),
  good('kalaxian', 'specialty', 'Kalaxian crystals', 120, { one: 'Kalaxian crystal' }),
  good('megaseeds', 'specialty', 'Mega seeds', 90, { one: 'Mega seed' }),
  good('cometwater', 'specialty', 'Comet water', 35),
  good('stellargas', 'specialty', 'Stellar gas', 30),
  good('plasma', 'specialty', 'Young-star plasma', 85),
  good('contraband', 'specialty', 'Contraband', 110, { contraband: true }),
  // (each franchise's own, docks lane 4e; what each is and where it's from:
  // docs/research/2026-12-11-each-familys-goods-ships-and-hands.md)
  // Rick and Morty's: the green rock Rick lifts from the Death Stalkers (S3E2), what the fleeb gives a plumbus
  // (S2E8), and the crystal a third-dimensional being may not hold (S2E1: the Time Cops come for it)
  good('isotope322', 'specialty', 'Isotope 322', 160),
  good('fleebjuice', 'specialty', 'Fleeb juice', 45),
  good('timecrystals', 'specialty', 'Time crystals', 240, { one: 'Time crystal', contraband: true }),
  // Star Wars': Kessel's hyperfuel (Solo), the Empire's stamped ingots of Mandalorian iron (The Mandalorian),
  // Tatooine's bantha milk (A New Hope), and what's sold in the Outlander Club (Attack of the Clones)
  good('coaxium', 'specialty', 'Coaxium', 210),
  good('beskar', 'specialty', 'Beskar ingots', 260, { one: 'Beskar ingot' }),
  good('bluemilk', 'specialty', 'Blue milk', 22),
  good('deathsticks', 'specialty', 'Death sticks', 120, { one: 'Death stick', contraband: true }),
  // (the rares, and their pure grade, found 25 or more sectors out)
  // (each with its count's names where its own won't do for one, or for more: a mass noun has neither)
  ...[
    ['exotic', 'Exotic matter', 400, {}],
    ['voidcrystal', 'Void crystal', 450, { many: 'Void crystals' }],
    ['relics', 'Relics', 350, { one: 'Relic' }],
    ['silk', 'Nebula silk', 380, {}],
  ].flatMap(([id, name, base, count]) => [
    good(id, 'rare', name, base, { rare: true, ...count }),
    good(`${id}-pure`, 'rare', `Pure ${name.toLowerCase()}`, Math.round(base * 2.5), { rare: true, pure: true, ...Object.fromEntries(Object.entries(count).map(([k, v]) => [k, `Pure ${v.toLowerCase()}`])) }),
  ]),
];

export const GOODS = Object.freeze(Object.fromEntries(LIST.map((g) => [g.id, g])));
export const isGood = (id) => typeof id === 'string' && Object.hasOwn(GOODS, id);
export const goodById = (id) => (isGood(id) ? GOODS[id] : null);
// a good's name for a count: its `one` for one and its `many` for more where it has them, else its name
// (a mass noun's the same for any count: 1 titanium, 2 scrap)
export const goodName = (id, n = 2) => {
  const g = GOODS[id];
  if (!g) return String(id);
  return n === 1 ? (g.one ?? g.name) : (g.many ?? g.name);
};
