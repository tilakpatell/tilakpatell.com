// Gazorpazorp, from the ground: the men's red wasteland and, on a flat to
// the north, the women's walled city behind its gate. (The galaxy's
// sites/index.js has what a site is; this one is made whole by its siteFrom.)
//
// The gate in its walls, the men's pit, the sled run, the shade under the
// east mesa and the glass flats to find; the sand-burrow under the south
// mesa to go into; three things to do (a race on the rock sled, the glass
// beads, a ride to the burrow); and the mission, ./index.js's, outrunning
// the dust wall. Its kinds are the planets' kit's (../catalog.js, ../props,
// ../rides.js), which the page hands the scene. The men already here keep
// their lines: the new words are the site's own, said by nobody.

// the women's city: on its own flat to the north, the gate on its south side
// facing the wasteland the cruiser comes down in
const GATE = { at: [0, 300], yaw: Math.PI };
// the burrow's mouth, at the foot of the south mesa's east cliff
const BURROW = [-121, 206];
// the sled run's loop of cairns on the hardpan south-east of the cruiser
const RUN = [[150, -90], [189, -102], [205, -130], [189, -158], [150, -170], [111, -158], [95, -130], [111, -102], [150, -90]];
// the glass flats, and the beads lying about them
const GLASS = [-190, -170];
const BEADS = [[-178, -158], [-203, -182], [-184, -189], [-199, -151], [-170, -175], [-212, -166]];

export const SITE = {
  place: 'The men’s wasteland',
  line: 'Red dunes to the mesas, and the women’s gate shut against all of it.',
  sky: {
    // (atlas entry 20: one hue family and no blue anywhere, as a Martian dust
    // sky or a smoke-filtered sunset is; amber overhead, a broad pale-yellow
    // band of haze where the low sun is hidden, orange at the horizon; thin
    // orange streaks of cloud; and filling a corner of the sky the dark
    // red-brown banded giant this world is a moon of, seen through the dust)
    zenith: '#c98a2a',
    horizon: '#e98e1c',
    below: '#b8662a',
    haze: 1.2,
    hazeColor: '#e9d27e',
    suns: [{ az: 0.8, el: 0.09, color: '#ffe6a8', size: 0.016, glow: 2.8 }],
    clouds: { cover: 0.25, color: '#e8a040', shade: '#a85a20', scale: 0.5, speed: 0.002, sharp: 0.2 },
    bodies: [{ az: -1.0, el: 0.62, size: 0.34, color: '#a44211', color2: '#c0453a', bands: 7, twist: 1.4 }],
  },
  fog: { color: '#e2a04a', density: 0.0012 },
  light: { sun: 2.2, sky: '#e7b45a', ground: '#b8662a', ambient: 0.78 },
  ground: {
    // (a level plain of orange dust and desert pavement, paler in the middle distance,
    // tilted sandstone shelves and low mesas, boulder fields: its own scans,
    // scripts/galaxy-textures.mjs's gz sets, re-toned to the entry's colours)
    detail: 'gzdust',
    detailLook: { color: 0.75, normal: 0.85, metres: 4 },
    splat: { macro: ['gzplaya', 'dryground'], steep: ['gzshelf', 'redrock'], decal: ['stones', 'gravel'] },
    seed: 11,
    wind: 0.6,
    layers: [
      { type: 'swell', scale: 420, height: 4 },
      { type: 'hills', scale: 140, height: 2 },
      // the two mesas: east of the landing, and south toward the men's ground
      { type: 'island', at: [260, 60], r: 110, height: 44, core: 0.8, ragged: 0.25 },
      { type: 'island', at: [-210, 230], r: 90, height: 36, core: 0.8, ragged: 0.3 },
      // the dry riverbed the dust-wall mission runs (index.js's MISSIONS): not
      // in the entry's one view, which shows no channel, so it wanders out of it
      { type: 'channels', scale: 520, depth: 3.5, width: 0.05 },
      { type: 'mountains', from: 700, to: 3000, height: 380, scale: 1200 },
    ],
    // (set so the plain comes out at the entry's #dc9030 under its warm
    // light: a first shot read #be5d1f, green a third short of the spec's)
    palette: {
      low: '#dcc040',
      high: '#e8cc56',
      rock: '#bd5c27',
      accent: '#ebd044',
      deep: '#b88e36',
      hLow: -4,
      hHigh: 14,
      rockAt: 0.34,
      accentCover: 0.3,
      ripple: { strength: 0.02, scale: 3.2, wind: 0.6 },
      grain: 0.7,
      mark: '#632010',
    },
  },
  // (about a dozen dark spiky rosettes in a view, some with a tall stalk: the dry
  // kit's scrub, sparse and charred dark as the entry's plants are)
  flora: { biome: 'dry', density: 0.25, tint: { Leaves: { recolour: '#453732' }, Leaves_NormalTree: { recolour: '#3a2e2a' }, Grass: { recolour: '#6a5034' }, PathRocks: { recolour: '#bd5c27' } } },
  // (in free roam the dust is the forecast's, ../../air.js; the mission's course keeps this thin drift and its own wall)
  weather: [{ kind: 'sand', count: 400 }],
  sound: { wind: 0.8, rain: 0, sea: 0, lava: 0, critters: 0, ground: 'sand' },
  // (turned so the two climb out facing north, the gate ahead)
  land: { at: [0, 0], yaw: -0.5 },
  places: [
    {
      id: 'gate',
      name: 'The women’s gate',
      at: GATE.at,
      yaw: GATE.yaw,
      r: 40,
      flat: { r: 46 },
      about: 'The great gate of the women’s city, shut against the men’s wasteland. Mar-Sha keeps it, and Morty Jr. was born behind it.',
      lines: {
        cruiser: [
          ['morty', 'That’s it, Rick. That’s where they took the baby.'],
          ['rick', 'The women’s gate, Morty. Knock nice. They’ve got lasers and opinions.'],
        ],
      },
      things: [
        { kind: 'gazorpgate', at: [0, 0] },
        // the city's wall either side of the gate, a tower at each end of its lengths
        ...[-1, 1].flatMap((side) => [
          { kind: 'womenstower', at: [side * 10, 1], opts: { h: 15 } },
          { kind: 'womenswall', at: [side * 22.5, 1], yaw: Math.PI, opts: { len: 21, h: 9 } },
          { kind: 'womenstower', at: [side * 35, 1], opts: { h: 18 } },
        ]),
      ],
    },
    {
      id: 'pit',
      name: 'The men’s pit',
      at: [-130, 110],
      r: 24,
      flat: { r: 20 },
      about: 'A ring of boulders round a hollow of trampled sand. The men come here to shout at each other, and sometimes at the sand.',
      // The gap at +z is the entrance. A second formation on the western
      // rim breaks up the silhouette without closing the path.
      things: [
        { kind: 'fightpit', at: [0, 0], opts: { r: 12 } },
        ...Array.from({ length: 10 }, (_, i) => {
          const angle = ((i + 1) / 11) * Math.PI * 2;
          return { kind: 'pit-boulder', at: [13 * Math.sin(angle), 13 * Math.cos(angle)], yaw: angle, scale: 0.82 + (i % 3) * 0.14 };
        }),
        { kind: 'mesa-outcrop', at: [-18, -6], yaw: 0.9 },
      ],
    },
    {
      id: 'sledrun',
      name: 'The sled run',
      at: [150, -130],
      r: 40,
      about: 'A loop of hardpan worn smooth by bone runners. The best time is scratched on a flat rock, and somebody scratches it out again most days.',
    },
    {
      id: 'mesa',
      name: 'Under the east mesa',
      at: [150, 60],
      r: 26,
      things: [{ kind: 'mesa-outcrop', at: [16, 9], yaw: 1.4 }, { kind: 'pit-boulder', at: [18, -6], yaw: -0.7 }],
      about: 'The east mesa’s cliff throws the only shade for a mile. The sand under it is cool enough to stand on barefoot.',
    },
    {
      id: 'glass',
      name: 'The glass flats',
      at: GLASS,
      r: 30,
      about: 'Something fell out of the sky here long ago and fused the sand to green glass. It still crunches underfoot.',
    },
  ],
  // the sand-burrow: a cave the wind dug under the south mesa (../props/inside.js builds it)
  zones: [
    {
      id: 'burrow',
      name: 'the sand-burrow',
      door: { at: BURROW, r: 4, prompt: 'Go down into the burrow' },
      back: [BURROW[0] + 7, BURROW[1]],
      inside: {
        build: 'sandburrow',
        spawn: [0, 10.5],
        yaw: Math.PI,
        exit: { at: [0, 12.6], r: 1.6 },
        bounds: [11, 15, 6],
        rooms: [[0, 9.5, 1.6, 3.4, 0, 3.2], [0, -2, 8.4, 8.4, 0, 5, true]],
        light: { sky: '#ffb890', ground: '#3a1a12', ambient: 0.5, fog: '#2a1410', density: 0.02 },
        lamps: [[0, 4, -2, '#ffb070', 26, 18], [-6, 1.5, -6, '#8dff5a', 10, 9], [6, 1.5, -5, '#ffb84a', 10, 9]],
      },
    },
  ],
  // things to do: each given by one of the site's own couriers (R4's, standing
  // about the place it's done at), or taken from the list (M)
  quests: [
    {
      id: 'sledrace',
      name: 'Beat the scratched time',
      giver: 'pim',
      about: 'Once round the sled run on the rock sled, under the time scratched on the flat rock.',
      intro: [['Pim', 'Thirty seconds round, says the flat rock. I did it in twenty-nine on one wheel, so no excuses.']],
      steps: [
        { type: 'ride', kind: 'rocksled', at: [16, -10], text: 'Get on the rock sled by the cruiser' },
        { type: 'reach', at: RUN[0], r: 10, text: 'Take the sled to the start of the run' },
        { type: 'race', ride: 'rocksled', gates: RUN.slice(1), r: 10, time: 30, text: 'Once round the run before the time’s up' },
      ],
      done: [['Pim', 'Under thirty! I’ll scratch your time in myself. Neatly, for once.']],
      reward: 'The run is yours, for today.',
    },
    {
      id: 'glassbeads',
      name: 'Green glass beads',
      giver: 'odalie',
      about: 'Beads of green glass lie about the flats where the sand fused. Six of them make a string.',
      intro: [['Odalie', 'Somebody ordered a string of these glass beads and paid the postage. Six, please, before the wind buries them again.']],
      steps: [{ type: 'collect', item: 'glassbead', n: BEADS.length, spots: BEADS, at: GLASS, color: '#8dff5a', text: 'Pick up the glass beads in the flats' }],
      done: [['Odalie', 'Six, warm from the sand and only a little dusty. I’ll string them on the flight home.']],
      reward: 'A string of glass beads.',
    },
    {
      id: 'burrowrun',
      name: 'Before the sand closes it',
      giver: 'forty',
      about: 'The wind is filling in the burrow under the south mesa. Get there on the sled while its mouth is still open.',
      intro: [['Unit Forty', 'Parcel for the burrow under the south mesa. The drift will close its mouth within the minute. Take the sled. Your hand is stamped.']],
      steps: [
        { type: 'ride', kind: 'rocksled', at: [16, -10], text: 'Get on the rock sled' },
        { type: 'reach', at: BURROW, r: 10, time: 60, text: 'Ride to the burrow under the south mesa before its mouth fills' },
        { type: 'enter', zone: 'burrow', text: 'Go down into the burrow' },
      ],
      done: [['Unit Forty', 'Delivery logged: inside, before the sand. Your hand is stamped again. It means well done.']],
      reward: 'The burrow, found in time.',
    },
  ],
  // the men: a band of Gazorpians loitering on the flat outside the women's
  // gate, shut out and shouting at rocks
  life: [
    { kind: 'courier-wheel', id: 'pim', quest: 'sledrace', at: [150, -124], roam: 4, speed: 0.9, name: 'Pim', named: true, says: ['One wheel, four more stops, and somebody always wants a signature.', '(A slow circle round you on the one wheel, checking your shoes for sand.)', 'The run’s smoother than the roads at home. Don’t tell the roads.'] },
    { kind: 'courier-moth', id: 'odalie', quest: 'glassbeads', at: [-186, -160], roam: 3, speed: 0.6, name: 'Odalie', named: true, says: ['The light off this glass is lovely. Terrible for navigation.', '(A shake of the wings, and the dust comes off them and the satchel both.)', 'Post goes everywhere. Even here. Especially here.'] },
    { kind: 'courier-crate', id: 'forty', quest: 'burrowrun', at: [-108, 114], roam: 3, speed: 0.7, name: 'Unit Forty', named: true, says: ['Route logged. Sand logged. Complaint logged.', '(It stamps a rock, considers it, and stamps it again.)', 'Delivery window: brief. Recipient: a hole. Proceed.'] },
    { kind: 'gazorpian', n: 3, at: [14, 262], spread: 6, roam: 14, speed: 1.1, group: true, name: 'A Gazorpian', says: ['RAAARGH.', '(He throws a rock at a rock.)', '(He beats his chest at you, then at the sky, to be safe.)'] },
  ],
  // the couriers, the site's own (their models lane R4's, ../catalog.js),
  // each about the place its job is done at: Pim on one wheel at the sled
  // run, Odalie the moth at the glass flats, Unit Forty on its treads by the pit
  // the men's rock sled, parked by the cruiser
  rides: [{ kind: 'rocksled', at: [16, -10], yaw: 2.2 }],
};
