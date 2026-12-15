// Bird World, from the ground: atlas entry 23, Birdperson's home planet. A
// humid forest world of giant trees standing over a flooded basin, low
// rounded hills going pale step by step into the haze with a few old cones
// behind, and the sun going down big and pale through moist air with a large
// pale banded moon high on the other side. Birdperson's house stands among
// the giants on the lake's shore, and the crystals that hum lie round it.
// (The galaxy's sites/index.js has what a site is; the cel place it replaces,
// C-137's world/dimensions/rows1.js's, kept its task's id, 'birdworld', so a
// save and the adventure's step still tick: ../../adventure/useAdventure.js
// reads the planets' quests beside C-137's tasks.)

// Birdperson's house on the shore, and where his crystals lie round it
const HOME = [0, -120];
const CRYSTALS = [
  [6, -111], // by the path
  [24, -106], // by the trees
  [40, -132], // under the east giant
  [-40, -134], // under the west giant
  [-24, -112], // in the long grass
];
// the giants: kit trees grown to the size the entry's branch and trunk imply
// (a branch 6 to 8 m thick, a trunk over 10 m across: trees a few hundred
// metres tall), standing on the shore and the low hills round the basin
const GIANTS = [
  [52, -150, 34, 0.4],
  [-56, -154, 30, 2.1],
  [140, -40, 26, 1.2],
  [-150, -30, 28, 3.3],
  [210, -260, 32, 4.4],
  [-230, -250, 27, 5.2],
  [60, 140, 24, 0.9],
  [-90, 170, 26, 2.8],
];

export const SITE = {
  place: 'The shore below Birdperson’s house',
  line: 'Giant trees over still brown water, and the sun going down big through the haze.',
  sky: {
    // (the entry's sunset: orange-pink overhead going to bright yellow round
    // a low, large, pale sun; mauve-pink streak clouds; one large pale disc
    // with faint bands in the other half of the sky, twice the sun across)
    zenith: '#c98a6a',
    horizon: '#f2d070',
    below: '#8a6a3a',
    haze: 1.1,
    hazeColor: '#f6d68a',
    suns: [{ az: 0.2, el: 0.04, color: '#fcffd0', size: 0.03, glow: 2.2 }],
    clouds: { cover: 0.25, color: '#e6a8a8', shade: '#9a6a7a', scale: 0.55, speed: 0.002, sharp: 0.3 },
    bodies: [{ az: -1.9, el: 0.55, size: 0.06, color: '#e5b874', color2: '#cfa266', bands: 4, twist: 0.8 }],
  },
  fog: { color: '#d8b882', density: 0.0016 },
  light: { sun: 2.4, sky: '#e8b080', ground: '#5a4a22', ambient: 0.62 },
  ground: {
    // (a humid forest floor of leaf litter and moss on the low ground, the
    // basin's tannin mud at the water, moss on the slopes: its own scans,
    // scripts/galaxy-textures.mjs's bw sets, re-toned to the entry's colours)
    detail: 'bwfloor',
    detailLook: { color: 0.7, normal: 0.8, metres: 3 },
    splat: { macro: ['bwbank', 'swampmud', 'mud'], steep: ['mossrock'], decal: ['moss', 'leaves'] },
    seed: 23,
    wind: 0.3,
    layers: [
      { type: 'swell', scale: 420, height: 5 },
      { type: 'hills', scale: 160, height: 5 },
      // the flooded basin before the house, and its arm to the south
      { type: 'island', at: [0, -520], r: 420, height: -16, core: 0.5, ragged: 0.35 },
      { type: 'island', at: [380, -900], r: 300, height: -14, core: 0.5, ragged: 0.4 },
      // low rounded forested hills round it, and a few old cones behind
      { type: 'mountains', from: 700, to: 3000, height: 220, scale: 900 },
      { type: 'island', at: [-900, -1600], r: 280, height: 260, core: 0.15, ragged: 0.1 },
      { type: 'island', at: [760, -1800], r: 220, height: 210, core: 0.15, ragged: 0.1 },
    ],
    palette: {
      low: '#4e5222',
      high: '#6a6a2c',
      rock: '#5a5240',
      accent: '#3c3a12',
      deep: '#6a5a2c',
      hLow: -4,
      hHigh: 14,
      rockAt: 0.4,
      accentCover: 0.35,
      grain: 0.8,
      wet: { level: -2, band: 2.5, color: '#4a3e1c' },
      mark: '#2e2a12',
    },
  },
  // (the basin's water: still tannin shallows, olive-amber in the low sun)
  water: { level: -2, kind: 'swamp', color: '#ab8a39', deep: '#4a4220' },
  // (the giants' bark the entry's dark brown, lit ridges coming from the texture's own furrows)
  flora: { biome: 'jungle', density: 0.8, tint: { Bark_TwistedTree: { recolour: '#5a3418' }, Leaves_TwistedTree: { recolour: '#7a7a1c' }, Leaves: { recolour: '#6a6a20' } } },
  // (what falls and drifts is the forecast's, ../../air.js: mist off the basin, a warm rain; the sounds stay the still air's)
  weather: [],
  sound: { wind: 0.35, rain: 0, sea: 0, lava: 0, critters: 0, ground: 'mud' },
  land: { at: [0, 0], yaw: Math.PI },
  places: [
    {
      id: 'home',
      name: 'Birdperson’s house',
      at: HOME,
      r: 30,
      flat: { r: 26 },
      about: 'Birdperson’s house, on the shore under the giants. He doesn’t lock it. Nobody on Bird World does.',
      things: [{ kind: 'birdperson-house', at: [0, -8] }, { kind: 'birdperch', at: [12, 4], yaw: 0.6 }, { kind: 'birdperch', at: [-13, 2], yaw: -0.7 }],
    },
    {
      id: 'crystals',
      name: 'The crystals',
      at: [-12, -114],
      r: 8,
      about: 'The crystals hum when you walk past them. It’s nice.',
    },
    {
      id: 'shore',
      name: 'The still water',
      at: [0, -260],
      r: 40,
      about: 'Brown water, warm and still as glass, and the giants standing in it to their knees.',
    },
  ],
  things: GIANTS.map(([x, z, scale, yaw]) => ({ kind: 'tree', model: `kit:naturemega/TwistedTree_${scale % 2 ? 1 : 3}`, at: [x, z], yaw, scale, solid: true })),
  quests: [
    {
      id: 'birdworld',
      name: 'Bird World’s crystals',
      giver: 'birdperson',
      about: 'Crystals grow in the grass round Birdperson’s house and hum when you pass. Five of them.',
      intro: [['Birdperson', 'Morty. In my culture, this is the time of greeting. Welcome to my home.']],
      steps: [{ type: 'collect', item: 'crystal', n: CRYSTALS.length, spots: CRYSTALS, at: HOME, color: '#bfe8ff', text: 'Pick up the crystals round Birdperson’s house' }],
      done: [['Birdperson', 'You have gathered them all. They hum for you now.']],
      reward: 'Bird World’s crystals, humming in your pocket.',
    },
  ],
  life: [
    { kind: 'birdperson', id: 'birdperson', quest: 'birdworld', at: [-3, -110], roam: 2, speed: 0.5, name: 'Birdperson', named: true, says: ['Morty. In my culture, this is the time of greeting. Welcome to my home.', 'The water is warm at this hour. It remembers the day.'] },
    { kind: 'unity', id: 'unity', at: [10, -117], roam: 8, speed: 0.9, name: 'Unity', named: true, says: ['We are Unity. All of us. It’s nice to meet you, Morty.', 'Rick isn’t good for us. We know. We’re here anyway.', 'Rick isn’t here? Good. I came to see Birdperson. We all get a little lonely, Morty.'] },
  ],
};
