// The flight's landmarks as data: which walkable site's places stand on each
// POI (planetTables.js's, from docs/research/2026-10-09-planet-geographies.md),
// what stands on the ones no site has (catalog kinds and kit models), and the
// kit models each planet's clutter is drawn as.
//
// Why here and not in the walkable sites: a site's places are a few hundred
// metres apart round a landing spot; the flight's POIs are kilometres apart
// on a planet. Each POI takes the things of the places named for it, each
// kept where it stands relative to its place's middle.
//
// A POI planetTables.js already builds (a world's `landmarks`: Mos Eisley,
// Cloud City, the Senate, drawn by the flight module from the film-made
// models) isn't listed here: one set of buildings a place.
//
// Pure: plain data and a few helpers, no three.js.
//
//   SITE_PLACES[planetId][poiId] → { site, places: [placeId…] | '*', centre?,
//     extra? } (centre: [x, z] in the site, for '*': the whole site round
//     that point; extra: rows as LANDMARKS', for a place the site keeps bare)
//   LANDMARKS[planetId][poiId] → [{ kind | kit: { kit, name }, at: [x, z]
//     (relative to the POI), yaw, scale, opts? }]
//   CLUTTER_KIT[type], CLUTTER_KIT_OF[planetId] → { [kind]: { kit, name, size } }
//     (size: the model's scale for a row of scale 1, so it stands as tall
//     as the code-built shape it replaces)
//   FLORA_TRUNKS, TREE_HEIGHT → a generated forest's trees; COVER_KIT[floraFamily], COVER_PER_KM2,
//     coverOf(spec) → a generated planet's ground cover (in the debris' place) | null
//   clutterKitOf(spec) → that planet's, its own over its type's

export const LANDMARK_NEAR = 6000; // m: a landmark is drawn within this of its POI
export const LANDMARK_FREE = 1.3; // …and freed past this many times it
export const LANDMARK_PREFETCH = 2; // …and its files fetched from this many times it
export const LANDMARK_CAP = 4; // the nearest this many at once
export const LANDMARK_MIN = 3; // a POI stands with at least this many things…
export const LANDMARK_MAX = 80; // …and at most this many, the nearest its middle
export const DROP_Y = 3; // m: a site's thing standing this far off the flight's ground goes

// (Jabba's palace in the site is its gate and walls: the skiff and its crates are the flight's)
const JABBA_YARD = [
  { kind: 'skiff', at: [70, 40], yaw: 0.8, scale: 1 },
  { kind: 'crates', at: [60, -50], yaw: 0.2, scale: 1 },
  { kind: 'barrel', at: [66, -40], yaw: 0, scale: 1 },
];

// (a stand round a place's middle, for a site whose own stand is drawn there
// as scatter rows, which the flight doesn't read: Sorgan's deep woods,
// Nevarro's lava rocks; galaxy/surface/sites/outerRows.js)
const stand = (kind, n, r, scale = 1, phase = 0) =>
  Array.from({ length: n }, (_, i) => {
    const a = phase + (i / n) * Math.PI * 2;
    return { kind, at: [Math.round(Math.sin(a) * r), Math.round(Math.cos(a) * r)], yaw: Math.round(a * 100) / 100, scale };
  });

export const SITE_PLACES = {
  hoth: {
    'echo-base': { site: 'hoth', places: ['echobase', 'shieldgen'] },
    trench: { site: 'hoth', places: ['trenches'] },
    'ion-cannon': { site: 'hoth', places: ['ioncannon'] },
  },
  tatooine: {
    lars: { site: 'tatooine', places: ['homestead'] },
    jabba: { site: 'tatooine', places: ['palace'], extra: JABBA_YARD },
  },
  endor: { bunker: { site: 'endor', places: ['bunker'] } },
  yavin: {
    'great-temple': { site: 'yavin', places: ['temple', 'hangar'] },
    'landing-field': { site: 'yavin', places: ['field'] },
    ruin: { site: 'yavin', places: ['ruin'] },
  },
  mustafar: {
    mining: { site: 'mustafar', places: ['facility'] },
    fortress: { site: 'mustafar', places: ['fortress'] },
  },
  naboo: {
    // (not the falls: they pour off a cliff the flight's Theed plateau hasn't got)
    theed: { site: 'naboo', places: ['palace', 'hangar'] },
    varykino: { site: 'naboo', places: ['varykino'], extra: [{ kind: 'statue', at: [24, 10], yaw: 2, scale: 1 }, { kind: 'lamp', at: [-20, 14], yaw: 0, scale: 1 }] },
    gungan: { site: 'naboo', places: ['sacred'] },
    battle: { site: 'naboo', places: ['battle', 'droids'] },
  },
  kashyyyk: {
    kachirho: { site: 'kashyyyk', places: ['kachirho', 'command', 'village'] },
    beach: { site: 'kashyyyk', places: ['beach', 'lagoon'] },
  },
  geonosis: {
    arena: { site: 'geonosis', places: ['arena', 'battle'] },
    foundry: { site: 'geonosis', places: ['foundry', 'hangar'], extra: [{ kind: 'battledroid', at: [30, 20], yaw: 3, scale: 1 }, { kind: 'crates', at: [-26, 18], yaw: 0.5, scale: 1 }] },
    hive: { site: 'geonosis', places: ['hive'], extra: [{ kind: 'geohive', at: [40, -30], yaw: 1, scale: 1 }] },
  },
  scarif: {
    citadel: { site: 'scarif', places: ['citadel'] },
    pads: { site: 'scarif', places: ['pad9', 'uwing'] },
    outpost: { site: 'scarif', places: ['beach'] },
  },
  nevarro: { 'lava-flats': { site: 'nevarro', places: ['lava'], extra: stand('lavarock', 10, 38, 3) } },
  mandalore: { camp: { site: 'mandalore', places: ['covert'] } },
  lothal: {
    factory: { site: 'lothal', places: ['factory'], extra: [{ kind: 'impcrate', at: [40, 24], yaw: 0.3, scale: 1 }, { kind: 'lamp', at: [-36, 20], yaw: 0, scale: 1 }] },
    tower: { site: 'lothal', places: ['tower'] },
  },
  sorgan: {
    village: { site: 'sorgan', places: ['village'] },
    raiders: { site: 'sorgan', places: ['raiders'] },
    clearing: { site: 'sorgan', places: ['woods'], extra: [...stand('sorganfern', 8, 14, 1.5, 0.4), ...stand('sorganfir', 9, 24, 1.2, 0.2), ...stand('sorganbirch', 9, 42, 1.2, 0.7)] },
  },
};

// ── the POIs no site has: a few shapes of place, from the catalog and the kits ──

const k = (name, pack = 'space') => ({ kit: pack, name });
const one = (thing, at = [0, 0], yaw = 0, scale = 1) => ({ ...(typeof thing === 'string' ? { kind: thing } : { kit: thing }), at, yaw, scale });
// `n` of a thing round the middle at `r` metres, each turned to face it, from `phase`
const ring = (thing, n, r, scale = 1, phase = 0) =>
  Array.from({ length: n }, (_, i) => {
    const a = phase + (i / n) * Math.PI * 2;
    return one(thing, [Math.round(Math.sin(a) * r), Math.round(Math.cos(a) * r)], a + Math.PI, scale);
  });

const TREE = k('CommonTree_2', 'naturemega');
const PINE = k('Pine_3', 'naturemega');
const BUSH = k('Bush_Common', 'naturemega');
const HOUSE = k('House_Single');
const LONG = k('House_Long');
const DOME = k('GeodesicDome');
const TOWER = k('Building_L');
const BASE = k('Base_Large');
const STRUT = k('MetalSupport');
// a model of the site's own by its file (public/models/c137/rm/<name>.glb), its longest side `metres`
const glb = (name, at, yaw, metres, dir = 'models/c137/rm') => ({ kind: 'rock', url: `/${dir}/${name}.glb`, metres, at, yaw, scale: 1 });
// (the quiver trees the map's Gazorpazorp landing scatters: games/models/quiver-tree.glb, 5.3 m)
// (Gazorpazorp's boulder: a 4K scan, its scanned ground cut away, bedded a tenth of its height into the ground:
// models/rm-astra/boulder-red.glb)
const redStone = (at, yaw, metres) => ({ ...glb('boulder-red', at, yaw, metres, 'models/rm-astra'), y: -0.12 * metres * 0.55 });
const stones = (n, r, metres, phase = 0) => ring('rock', n, r, 1, phase).map((t, i) => redStone(t.at, t.yaw, metres * (0.85 + (i % 3) * 0.15)));
// (the spiky rosettes of atlas entry 20, knee to waist high: PlantCatalog's beaked yucca, models/rm-astra/rosette.glb)
const rosettes = (n, r, phase) => ring('rock', n, r, 1, phase).map((t, i) => glb('rosette', [t.at[0] + ((i * 7) % 5) - 2, t.at[1] + ((i * 3) % 5) - 2], t.yaw * 3, 1.1 + (i % 3) * 0.3, 'models/rm-astra'));
// (two buttes off the plain: GoochFauxRock's drone scan of a sandstone mesa in Utah, CC BY, its scanned ground cut away,
// bedded a few metres into the ground: models/rm-astra/mesa.glb; `metres` is its width, about 0.7 of it its height)
const mesa = (at, yaw, metres) => ({ ...glb('mesa', at, yaw, metres, 'models/rm-astra'), y: -0.03 * metres });
const quivers = (n, r, phase) => ring('rock', n, r, 1, phase).map((t, i) => glb('quiver-tree', t.at, t.yaw, 4.6 + (i % 3) * 0.7, 'games/models'));

// a town of houses round a square, its trees beyond
const town = (house, n, r, tree = TREE, scale = 3) => [one('lamp'), ...ring(house, n, r, scale, 0.3), ...ring(tree, n, r * 1.6, 1.4)];
// a camp: tents round a fire
const camp = (tents = 3) => [one('fire'), ...ring('tent', tents, 12), one('crates', [16, 4], 0.4), one('barrel', [-14, 8])];
// a base: a block in the middle, domes and panels round it
const base = (r = 40) => [one(TOWER, [0, 0], 0, 4), ...ring(DOME, 3, r, 2.5, 0.5), ...ring(k('SolarPanel_Ground'), 4, r * 1.5, 3), ...ring('lamp', 4, r * 0.7)];
// a pad: the platform, ships and lamps on it
const pad = (deck, ships = []) => [one(deck), ...ships.map((s, i) => one(s, [i % 2 ? 14 : -14, 6], 1.2)), ...ring('lamp', 2, 18)];

export const LANDMARKS = {
  bespin: { 'gas-platform': [...pad('bespinplatform', ['cloudcar']), one('crates', [-10, 8], 0.4)] },
  mustafar: { arm: [one('lavacollector', [0, 0], 0.6), one('droidplatform', [22, 8], -0.3), one(STRUT, [-18, 10], 0, 3), one(STRUT, [-18, -10], 0, 3), one('barrel', [10, -16]), one('lamp', [-6, 20])] },
  coruscant: { platform: pad('cplatform', ['airspeeder', 'airspeeder']) },
  kamino: { platform: [...pad('kpad'), one('cratecube', [12, 6], 0.3), one('barrel', [-10, 9])] },
  kashyyyk: { clearing: [one('wookieehouse'), one('fire', [14, 6]), one('log', [18, -4], 0.6), one('log', [-12, 12], 2), one('crates', [-10, -12], 0.3)] },
  nevarro: { covert: [...camp(3), one('barricade', [24, -6], 1.3), one('barricade', [-22, -10], 1.9)] },
  lothal: {
    temple: [one('lothtemple'), one('stonehead', [30, 10], 2.4), one('ruins', [-28, 16], 0.7)],
    depot: [one('commandpost'), ...ring('impcrate', 8, 60, 1, 0.2), ...ring('empirecrate', 6, 100, 1), ...ring('lamp', 6, 140)],
  },
  // (the women's gate is the owner's model, as the map's landing stands it, retextured as real stone (models/rm-astra/:
  // scripts/meshy-rm-worlds.mjs), with a Gazorpian ship parked on the flat
  // outside; the men's pit a ring of the walkable site's boulders; quiver trees as the landing scatters them)
  gazorpazorp: {
    gate: [mesa([100, -96], 0.7, 84), glb('gazorpgate', [0, 0], 0, 16, 'models/rm-astra'), glb('gazorp-ship', [-46, -38], 2.4, 22, 'models/rm-astra'), ...stones(5, 70, 9.5, 0.4), ...stones(4, 48, 4.6, 1.1), ...rosettes(9, 34, 0.15), ...rosettes(7, 62, 0.5), ...quivers(6, 95, 0.2)],
    arena: [mesa([-92, 88], 2.6, 72), ...stones(10, 16, 4.2), redStone([-26, -8], 0.9, 9.5), ...rosettes(8, 30, 0.3), ...quivers(5, 60, 0.5)],
  },
  squanch: { venue: [one(TOWER, [0, 0], 0, 5), ...ring(k('House_Cylinder'), 5, 60, 3), ...ring('lamp', 6, 35), one('stall', [20, -20])] },
  birdworld: { nest: [...ring(k('GiantPine_4', 'naturemega'), 7, 45, 2), ...ring('log', 6, 18, 2), one('fire')] },
  gearworld: { monument: [one('statue', [0, 0], 0, 3), ...ring(STRUT, 8, 50, 5), ...ring(k('Roof_Antenna'), 4, 80, 4)] },
  pluto: { hq: [one(DOME, [0, 0], 0, 6), ...ring(k('SolarPanel_Ground'), 6, 60, 3), ...ring(k('Rover_1'), 2, 40, 2)] },
  snakeplanet: { capital: town(k('House_Cylinder'), 8, 90, k('Plant_1_Big', 'naturemega'), 4) },
  nuptia: { centre: [one(BASE, [0, 0], 0, 6), ...ring(DOME, 4, 80, 4), ...ring('lamp', 8, 50)] },
  resort: { resort: [...ring(LONG, 6, 90, 4), ...ring('palm', 10, 140), one('stall', [0, 30]), ...ring('lamp', 4, 40)] },
  // (the Smiths' street, Cronenberged: the owner's Smith house and car, the suburb's own houses either side of the
  // road, dead trunks and brush as the map's landing scatters them, and the family's barricade in the road)
  cronenberg: {
    street: [
      glb('cronhouse', [0, 24], Math.PI, 18),
      glb('croncar', [9, 9], 0.6, 4.8),
      ...[-1, 1].flatMap((side) => [
        glb(side < 0 ? 'suburb-colonial' : 'suburb-ranch', [side * 26, 25], Math.PI, 17),
        glb('suburb-split', [side * 52, 24], Math.PI, 16),
        glb(side < 0 ? 'suburb-ranch' : 'suburb-colonial', [side * 14, -25], 0, 17),
        glb('suburb-split', [side * 40, -24], 0, 16),
      ]),
      ...[-52, -26, 0, 26, 52].map((x, i) => glb('street-lamp', [x + 13, i % 2 ? 9 : -9], i % 2 ? Math.PI : 0, 6.5, 'games/models')),
      // (the street's trees, the walkable site's: the kit's three common trees between the lots)
      ...[-64, -39, -13, 13, 39, 64].flatMap((x, i) => [one(k(`CommonTree_${(i % 3) + 1}`, 'naturemega'), [x, 14], i * 0.7, 1), one(k(`CommonTree_${((i + 1) % 3) + 1}`, 'naturemega'), [x + 6, -14], i * 0.9, 1)]),
      one('barricade', [-4, 0]),
      ...ring('rock', 6, 95, 1, 0.3).map((t, i) => glb('dead-trunk', t.at, t.yaw, 5 + (i % 3) * 0.6, 'games/models')),
    ],
  },
  purge: {
    village: [...town(HOUSE, 7, 70), one('barricade', [20, 10], 0.4), one('fire', [-10, -16])],
    lighthouse: [one('lothtower'), one('lamp', [14, 6]), one('crates', [-12, 10], 0.4)],
  },
  cybertron: {
    iacon: [one(TOWER, [0, 0], 0, 8), ...ring(TOWER, 6, 180, 5, 0.4), ...ring(k('Roof_Antenna'), 6, 110, 6)],
    hydrax: [one(BASE, [0, 0], 0, 8), ...ring(k('House_Cylinder'), 6, 140, 5), ...ring(STRUT, 6, 90, 6)],
    kaon: [one('fortress', [0, 0], 0, 2), ...ring(STRUT, 8, 150, 6), ...ring('smoke', 3, 80)],
  },
  'middle-earth': {
    hobbiton: [...ring('tathouse', 7, 70, 1, 0.2), ...ring(TREE, 8, 120, 1.6), ...ring(k('Flower_3_Group', 'naturemega'), 6, 45, 2), one(k('CommonTree_5', 'naturemega'), [0, 0], 0, 2.4)],
    bree: town('nevarrohouse', 8, 55, PINE, 1),
    weathertop: [one('ruins'), one('stonehead', [14, -8], 1), one('fire', [-6, 4])],
    rivendell: [one('theed', [0, 0], 0, 1), ...ring('theed', 4, 70, 1, 0.5), ...ring(k('Pine_4', 'naturemega'), 8, 110, 1.6), one('waterfall', [0, -100])],
    moria: [one('ruins'), one('statue', [-24, -10], 0, 2), one('statue', [24, -10], 0, 2), one('stonehead', [0, 20], Math.PI)],
    'amon-hen': [one('ruins'), one('statue', [-14, 0], 0, 2), one('statue', [14, 0], 0, 2)],
    'barad-dur': [one('fortress', [0, 0], 0, 2), ...ring('lavarock', 6, 70, 2), ...ring('smoke', 3, 40)],
  },
  caribbean: {
    tortuga: [...ring('stilthut', 8, 70, 1, 0.3), ...ring('palm', 8, 120), one('barrel', [10, 0]), one('crates', [-10, 6], 0.4), one('fire', [0, -12])],
    'port-royal': [...ring('nevarrohouse', 8, 70, 1), one('barrel', [0, 0]), ...ring('lamp', 4, 40), one('keelboat', [0, 110], 1.6)],
    'isla-de-muerta': [one('ruins'), ...ring('palm', 5, 40), one('crates', [8, 6], 0.7), one('barrel', [-6, 8])],
  },
  albuquerque: {
    'car-wash': [one(LONG, [0, 0], 0, 4), one('speedertruck', [20, 18], 0.3), one('landspeeder', [-18, 20], 2.6), one('lamp', [26, -10])],
    'cook-site': [one(k('Rover_1'), [0, 0], 0.8, 2), one('barrel', [10, -6]), one('tent', [-14, 8], 0.4), one(k('Rock_Large_1'), [20, 22], 0, 2)],
    lab: [one(TOWER, [0, 0], 0, 4), one(BASE, [30, 10], 0, 3), one('speedertruck', [-20, 16], 1.2), one('lamp', [14, -20])],
  },
  scranton: {
    office: [one(LONG, [0, 0], 0, 5), ...ring('speedertruck', 4, 40, 1, 0.6), ...ring(TREE, 6, 80, 1.4), ...ring('lamp', 4, 26)],
    schrute: [one(HOUSE, [0, 0], 0, 4), one('stall', [30, 10], 1.2), ...ring(k('Pine_5', 'naturemega'), 10, 70, 1.6), one('tent', [-30, -10])],
  },
  avengers: {
    compound: [one(TOWER, [0, 0], 0, 6), ...ring(LONG, 3, 120, 5, 0.5), ...ring(BASE, 2, 180, 4, 1), ...ring('lamp', 8, 70)],
    helipad: pad('pad', ['lambda']),
  },
  invincible: {
    hq: base(60),
    graysons: [one(HOUSE, [0, 0], 0, 4), ...ring(TREE, 5, 40, 1.2), ...ring(BUSH, 4, 22, 1.4)],
  },
  'c-137': {
    smiths: [one(HOUSE, [0, 0], 0, 4), one('speedertruck', [18, 10], 1.6), ...ring(TREE, 5, 40, 1.2), ...ring(BUSH, 4, 22, 1.4)],
    school: [one(LONG, [0, 0], 0, 6), ...ring(TREE, 6, 70, 1.4), ...ring('lamp', 4, 40)],
    blips: [one(k('House_Cylinder'), [0, 0], 0, 5), ...ring('lamp', 6, 40), ...ring('speedertruck', 3, 60, 1, 0.4)],
  },
  'dot-matrix': {
    castle: [one('theedpalace'), one('statue', [-30, 60], 0, 2), one('statue', [30, 60], 0, 2), ...ring(PINE, 10, 150, 2)],
    'bob-omb': [...ring(k('Rock_Large_2'), 6, 30, 3), ...ring(PINE, 6, 50, 1.6)],
  },
};

// ── a generated planet's places, by kind (lib/land/flight/variety.js's poiKinds): the same
// kinds and kit models the named worlds' lists use ──
export const POI_KITS = {
  ruins: [one('ruins'), one('stonehead', [30, 10], 2.4), one('ruins', [-40, 22], 0.7), one('stonehead', [-12, -34], 0.9, 0.7)],
  wreck: [{ ...one(k('Spaceship_RaeTheRedPanda'), [0, 0], 0.6, 4), pitch: 0.35, roll: -0.5 }, one('crates', [18, 6], 0.4), one('barrel', [-14, 10]), one('fire', [8, -14])],
  outpost: base(36),
  monolith: [one(STRUT, [0, 0], 0, 9), ...ring(k('Rock_Large_1'), 5, 26, 1.2)],
  signal: [one(k('Roof_Radar'), [0, 0], 0, 5), one(k('Roof_Antenna'), [12, 4], 0.5, 5), one(k('SolarPanel_Ground'), [-14, 6], 0.4, 3), ...ring('lamp', 3, 20)],
};

// A generated forest's trees: five of the kit's families, each recoloured to the planet's own
// crown (./floraLook.js), so the kit's own leaf colours never show and any family may stand on
// any world. Stood at a height its family keeps (a giant pine a wroshyr's 76 m, a birch 55 m),
// so a wood's skyline differs as well as its crowns. The cherry blossoms and the twisted trees
// are left out: half again a giant pine's triangles at their middle distance (measured on the
// ground, docs/superpowers/evidence/planets-unique/README.md).
const TREE_TALL = { GiantPine: 76, TallThick: 70, CommonTree: 50, Pine: 56, Birch: 55 };
const TREES = [
  ...[1, 2, 4, 5].map((i) => ['GiantPine', i]),
  ...[1, 2, 3, 4, 5].map((i) => ['TallThick', i]),
  ...[1, 2, 3, 4, 5].map((i) => ['CommonTree', i]),
  ...[1, 2, 3, 4, 5].map((i) => ['Pine', i]),
  ...[1, 2, 3, 5].map((i) => ['Birch', i]),
];
// (each model's height in the kit's manifest, public/kit/naturemega/index.json; the test holds them to it)
export const TREE_HEIGHT = {
  GiantPine_1: 16.87, GiantPine_2: 16.609, GiantPine_4: 16.387, GiantPine_5: 15.643,
  TallThick_1: 14.735, TallThick_2: 14.933, TallThick_3: 15.051, TallThick_4: 15.028, TallThick_5: 18.609,
  CommonTree_1: 7.022, CommonTree_2: 7.4, CommonTree_3: 9.182, CommonTree_4: 9.196, CommonTree_5: 6.763,
  Pine_1: 7.082, Pine_2: 7.141, Pine_3: 7.157, Pine_4: 10.001, Pine_5: 8.489,
  Birch_1: 13.293, Birch_2: 13.102, Birch_3: 12.927, Birch_5: 13.29,
};
export const FLORA_TRUNKS = TREES.map(([family, i]) => {
  const name = `${family}_${i}`;
  return { ...k(name, 'naturemega'), size: Math.round((TREE_TALL[family] / TREE_HEIGHT[name]) * 10) / 10 };
});

// A generated planet's ground cover, in place of the code-built debris: low growth under and
// between its trees, recoloured to its own (./floraLook.js's cover). By its flora's family, then by
// its own climate: each model a `wet` (0 a dry scrub's, 1 a rain forest's ferns), and a world picks
// among the three nearest its own wetness (coverWet: its weather, and how thick its flora grows),
// so two worlds of one family under other skies grow other cover. One model a planet; sized to
// stand 1 to 3 m.
// (the naturemega kit's plant, fern, grass and clover files, in the flight's install pack,
// expanse/flight/pack.js: one material each, so a cover is one draw a level; bush.glb's bushes wear
// three or four, measured at a dozen draws more on the ground. Kept to the plants' triangles: the
// wheat, the tallest wispy grass and the larger clover, 1,190, 622 and 615, are left out)
const cover = (name, size, wet) => ({ ...k(name, 'naturemega'), size, wet });
export const COVER_KIT = {
  forest: [
    cover('Plant_1_Big', 1.1, 0.8), cover('Plant_2_Big', 0.9, 0.9), cover('Plant_4', 1.5, 0.6), cover('Plant_5', 1.6, 0.5), cover('Plant_2', 1.6, 0.7),
    cover('Fern_1', 1.3, 1), cover('Fern_2', 1.5, 0.95),
  ],
  temperate: [
    cover('Plant_4', 1.4, 0.6), cover('Plant_2', 1.5, 0.7), cover('Plant_5', 1.4, 0.5), cover('Plant_1_Big', 1, 0.8),
    cover('Grass_Common_Short', 1, 0.4), cover('Grass_Common_Tall', 1, 0.5), cover('Grass_Wide_Short', 1.1, 0.45), cover('Grass_Wide_Tall', 1, 0.55),
    cover('Grass_Wispy_Short', 1.4, 0.3), cover('Clover_1', 1.2, 0.65),
  ],
  ocean: [cover('Plant_2_Big', 0.9, 0.9), cover('Plant_1_Big', 1.1, 0.8), cover('Plant_4', 1.4, 0.6), cover('Grass_Common_Short', 1, 0.4), cover('Grass_Wide_Tall', 1, 0.55)],
  desert: [cover('Plant_6', 1.8, 0.2), cover('Plant_7_Big', 4, 0.1), cover('Plant_1', 2, 0.3), cover('Grass_Wispy_Short', 1.4, 0.15)],
};
// how thick it grows a square kilometre at a flora density of 1 (./generated.js scales it)
export const COVER_PER_KM2 = { forest: 55, temperate: 45, ocean: 35, desert: 14 };
// (thinner than this a square kilometre, a cover is a pool drawn for a handful of plants: none)
export const COVER_LEAST = 15;
// how wet a world is, 0 to 1, for its cover: its weather (rain by how hard, spores a damp air,
// snow a cool wet, none middling, dust dry), leaned by how thick its flora grows
const WEATHER_WET = { rain: [0.6, 0.4], storm: [0.6, 0.4], spores: [0.7, 0], snow: [0.5, 0], none: [0.35, 0], dust: [0.05, 0] };
export function coverWet(spec) {
  const [base, more] = WEATHER_WET[spec?.weather?.kind] ?? WEATHER_WET.none;
  const wet = base + more * (spec?.weather?.amount ?? 0.5) + ((spec?.flora?.density ?? 1) - 1) * 0.25;
  return Math.round(Math.min(1, Math.max(0, wet)) * 1000) / 1000;
}
// a planet's cover: one of the three of its flora family's nearest its own wetness, by a second
// draw from its flora's one pick (so the tree and the cover are not tied together); null where
// nothing grows low or too little of it grows
export function coverOf(spec) {
  const list = COVER_KIT[spec?.flora?.family];
  if (!list || spec.type === 'gas' || spec.type === 'ringed') return null;
  if (COVER_PER_KM2[spec.flora.family] * (spec.flora.density ?? 1) < COVER_LEAST) return null;
  const wet = coverWet(spec);
  const near = [...list].sort((a, b) => Math.abs(a.wet - wet) - Math.abs(b.wet - wet) || a.wet - b.wet).slice(0, 3);
  const t = (spec.flora.pick * 7919) % 1;
  return near[Math.min(near.length - 1, Math.floor(t * near.length))];
}

// an exotic world's own growth, from the space kit (not green, on purpose); crystal is code-built.
// Sized to the code shape it stands in for (a trunk and crown 79 m, a spire 26 m) by the
// model's own height: 3.76, 4.60 and 4.48 m (public/kit/space/index.json)
export const EXOTIC_KIT = {
  glowing: { trunk: { ...k('Tree_Light_1'), size: 21 } },
  floating: { trunk: { ...k('Tree_Floating_1'), size: 17 } },
  spires: { spire: { ...k('Tree_Spikes_2'), size: 5.8 } },
  crystal: {},
};

// a POI's rows: a named world's own list, else its kind's
export const landmarkRowsOf = (spec, poi) => LANDMARKS[spec?.id]?.[poi?.id] ?? POI_KITS[poi?.kind];

// Each kind's kit model where the planet type has one; a kind left out
// keeps its code-built shape (Hoth's ice spires, the snowspeeder debris, a
// city's towers). Sizes put a row of scale 1 at about the code shape's size
// (ground.js: a rock 7 m across, a spire 26 m tall, a trunk and its crown
// 79 m); a temperate world's trees a little under, as they're its parks' and
// gardens', not a wroshyr forest's.
export const CLUTTER_KIT = {
  ice: { rock: { ...k('Rock_Large_2'), size: 1.4 } },
  rock: { rock: { ...k('Rock_Large_1'), size: 1.5 } },
  lava: { rock: { ...k('Rock_Large_3'), size: 1.5 } },
  desert: { rock: { ...k('Rock_Big_1', 'naturemega'), size: 1 } },
  ocean: { rock: { ...k('Rock_Big_2', 'naturemega'), size: 1 } },
  forest: { rock: { ...k('Rock_Big_2', 'naturemega'), size: 1 }, trunk: { ...k('GiantPine_2', 'naturemega'), size: 4.6 } },
  temperate: { rock: { ...k('Rock_Big_1', 'naturemega'), size: 1 }, trunk: { ...k('CommonTree_3', 'naturemega'), size: 5 } },
};

// a world's own trees where its fiction has them (green ones only: the kit's
// tall thick trees are blue, its birches autumn, its twisted trees red; the
// test holds every tree here to green leaves)
export const CLUTTER_KIT_OF = {
  yavin: { trunk: { ...k('GiantPine_4', 'naturemega'), size: 4.8 } },
  kashyyyk: { trunk: { ...k('GiantPine_5', 'naturemega'), size: 5 } },
  dagobah: { spire: { ...k('DeadTree_5', 'naturemega'), size: 1.6 } },
};

export function clutterKitOf(spec) {
  if (spec?.type === 'gas' || spec?.type === 'ringed') return { ...(CLUTTER_KIT[spec.type] ?? {}), ...(CLUTTER_KIT_OF[spec.id] ?? {}) };
  const tree = spec?.flora && (spec.flora.family === 'forest' || spec.flora.family === 'temperate') ? { trunk: FLORA_TRUNKS[Math.min(FLORA_TRUNKS.length - 1, Math.floor(spec.flora.pick * FLORA_TRUNKS.length))] } : {};
  // (a generated planet's ground cover takes the debris' place: only a round one has a flora)
  const low = spec?.round ? coverOf(spec) : null;
  return { ...(CLUTTER_KIT[spec?.type] ?? {}), ...(CLUTTER_KIT_OF[spec?.id] ?? {}), ...tree, ...(low ? { debris: low } : {}), ...(EXOTIC_KIT[spec?.exotic] ?? {}) };
}
