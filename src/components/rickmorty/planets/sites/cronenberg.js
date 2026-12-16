// Earth C-137, from the ground: atlas entry 01, the Earth Rick and Morty
// left behind (the map's id for it stays `cronenberg`, so a save and a link
// hold). A temperate suburb on flat ground under a pale cyan midday sky with
// fair cumulus: a concrete street and its driveways, worn lawns, street
// trees, a low line of wooded hills far off. The Smiths who stayed keep
// their house on the north side; the rest of the street is the houses the
// Cronenbergs took, and the Cronenbergs.
// (The galaxy's sites/index.js has what a site is; the cel place it replaces,
// C-137's world/dimensions/rows3.js's, kept its task's id, 'cronenberg', and
// its people's lines: ../saves.js's CARRIED carries the task to the adventure.)

// the street, east to west past the landing, and the road that crosses it
const STREET = -56;
const CROSS = 150;
// the Smiths' house on the north side, its drive, and the yard behind
const HOUSE = [-36, -100];
const GRAVES = [-58, -112];
// the shovel, leaning on what is left of the wall across the road
const SHOVEL = [84, -84];
const CAR = [58, -52];
// the lots the Cronenbergs took: [x, side (−1 north of the street, 1 south), look, seed]
const LOTS = [
  [-168, -1, 'colonial', 3],
  [-124, -1, 'ranch', 7],
  [-80, -1, 'colonial', 11],
  [8, -1, 'ranch', 5],
  [96, -1, 'colonial', 9],
  [-168, 1, 'ranch', 13],
  [-124, 1, 'colonial', 2],
  [-80, 1, 'ranch', 17],
  [96, 1, 'diner', 4],
];
const lotAt = ([x, side]) => [x, STREET + side * 38];
// street trees, one between each pair of lots, both sides: [x, z, scale, yaw, kind]
const TREES = [-190, -146, -102, -58, -14, 30, 74, 118].flatMap((x, i) => [
  [x, STREET - 12, 1.5 + (i % 3) * 0.25, i * 1.3, (i % 3) + 1],
  [x + 6, STREET + 12, 1.4 + ((i + 1) % 3) * 0.25, i * 2.1 + 1, ((i + 1) % 3) + 1],
]);

export const SITE = {
  place: 'The Smiths’ old street',
  line: 'Lawns gone to seed under a clean blue sky, and something with too many mouths asleep in a parked car.',
  sky: {
    // (the entry's midday: pale cyan, deeper overhead as a real sky is and
    // paler at the horizon, flat-bottomed white cloud over a quarter of it,
    // one yellow-white sun high and to the left)
    zenith: '#5fb2e4',
    horizon: '#c0eaf8',
    below: '#88927b',
    haze: 0.5,
    hazeColor: '#ecf9fc',
    suns: [{ az: -2.3, el: 1.02, color: '#fff6e0', size: 0.012, glow: 1.4 }],
    clouds: { cover: 0.25, color: '#e5fdfe', shade: '#c0eaf8', scale: 0.5, speed: 0.004, sharp: 0.55 },
  },
  fog: { color: '#cfe6ee', density: 0.0009 },
  light: { sun: 3, sky: '#a8d4ee', ground: '#6a7a4a', ambient: 0.8 },
  ground: {
    // (a fescue lawn, slightly dry and worn at its edges; the street and the
    // drives poured concrete, the palette's `road`)
    detail: 'grass',
    detailLook: { color: 0.7, normal: 0.6 },
    seed: 137,
    wind: 0.4,
    layers: [
      { type: 'swell', scale: 520, height: 2.5 },
      { type: 'hills', scale: 240, height: 1.5 },
      // the low wooded hills behind the last streets
      { type: 'mountains', from: 900, to: 3000, height: 140, scale: 1100 },
    ],
    palette: {
      low: '#5f7a3a',
      high: '#6a7940',
      rock: '#8a8478',
      accent: '#88927b',
      deep: '#4e6a34',
      road: '#a9a8a0',
      hLow: -2,
      hHigh: 10,
      rockAt: 0.5,
      accentCover: 0.3,
      grain: 0.6,
      mark: '#4a5238',
    },
  },
  // (the street and the cross road, the Smiths' drive and one for each lot)
  paving: [
    { a: [-300, STREET], b: [300, STREET], w: 9 },
    { a: [CROSS, -300], b: [CROSS, 240], w: 9 },
    { a: [HOUSE[0] + 12, STREET], b: [HOUSE[0] + 12, HOUSE[1] + 8], w: 6 },
    ...LOTS.map((lot) => ({ a: [lot[0] + 8, STREET], b: [lot[0] + 8, STREET + lot[1] * 26], w: 5 })),
  ],
  grass: { h: [0.08, 0.22], w: 0.04, root: '#3e5a2a', mid: '#5a8c48', tip: '#8aa85a', dry: '#88927b', cover: 0.75, scale: 60, wind: 0.3 },
  // (lawn weeds and shrubs gone ragged, kept off the paving by the living ground; the street's own trees are placed)
  flora: { biome: 'temperate', density: 0.4, trees: false },
  // (what falls and drifts is the forecast's, ../../air.js: a fair sky most hours, pollen, a front's rain)
  weather: [],
  sound: { wind: 0.3, rain: 0, sea: 0, lava: 0, critters: 0.5, ground: 'grass' },
  land: { at: [0, 0], yaw: Math.PI },
  places: [
    {
      id: 'home',
      name: 'The Smiths’ house',
      at: HOUSE,
      r: 26,
      flat: { r: 30 },
      about: 'The Smiths’ house, as the ones who stayed kept it: boarded where it had to be, swept where it could be.',
      things: [{ kind: 'cronhouse', at: [0, -6] }],
    },
    {
      id: 'graves',
      name: 'Two graves',
      at: GRAVES,
      r: 6,
      about: 'Two graves in the yard, side by side, with no names. Somebody dug them in a hurry and filled them in slowly. Beth said don’t dig.',
    },
    {
      id: 'wreck',
      name: 'A wrecked car',
      at: CAR,
      r: 7,
      about: 'A car across the kerb, the windows gone, something with too many mouths asleep in the back seat. You leave it asleep.',
      things: [{ kind: 'croncar', at: [0, 0], yaw: 0.7 }],
    },
  ],
  things: LOTS.map((lot) => ({ kind: 'brokenhouse', at: lotAt(lot), yaw: lot[1] < 0 ? 0 : Math.PI, opts: { look: lot[2], seed: lot[3] } })),
  // (the street's trees, a row a kit tree: each row one instanced draw, where a placed thing is its own)
  scatter: [1, 2, 3].map((n) => ({ kind: 'tree', model: `kit:naturemega/CommonTree_${n}`, solid: 0.4, items: TREES.filter((t) => t[4] === n).map(([x, z, scale, yaw]) => ({ at: [x, z], yaw, scale })) })),
  quests: [
    {
      id: 'cronenberg',
      name: 'The Smiths who stayed',
      giver: 'cbeth',
      about: 'A shovel leans on a wall across the road, and Beth has something to bury. The Cronenbergs come for anything that moves.',
      intro: [['Beth', 'Morty? You look… the same. How are you the same?']],
      steps: [
        {
          type: 'collect',
          item: 'shovel',
          n: 1,
          spots: [SHOVEL],
          at: SHOVEL,
          color: '#e8d8a8',
          text: 'Take the shovel leaning on the wall across the road',
          lines: [[null, 'A shovel, leaning on a wall. The handle is worn where two hands have held it for a long time. You take it.']],
        },
        { type: 'talk', actor: 'cbeth', text: 'Bring the shovel to Beth at the house' },
      ],
      done: [
        ['Beth', 'You have the shovel. Good. There’s always something to bury.'],
        ['Beth', 'Our Morty would be your age. Go home, Morty. Whichever one it is.'],
      ],
      reward: 'Beth’s shovel, handed back.',
    },
  ],
  life: [
    { kind: 'beth', id: 'cbeth', quest: 'cronenberg', at: [HOUSE[0] + 4, HOUSE[1] + 12], roam: 2, speed: 0.5, name: 'Beth', named: true, says: ['Morty? You look… the same. How are you the same?', 'There are two graves in our yard. Don’t dig.'] },
    { kind: 'jerry', id: 'cjerry', at: [HOUSE[0] - 6, HOUSE[1] + 14], roam: 5, speed: 0.6, name: 'Jerry', named: true, says: ['We’re doing fine, actually. Better than fine. We hunt now.', 'Your grandfather did this. The other one. Ours. Then he left.', 'We lived, Morty. No Rick, no portal gun, just us and a lot of spears. I’ve never been happier. Don’t tell your mother I said that.'] },
    { kind: 'summer', id: 'csummer', at: [HOUSE[0] + 14, HOUSE[1] + 20], roam: 8, speed: 0.9, name: 'Summer', named: true, says: ['I have a spear now. It’s fine. Everything’s fine.', 'Did you come through a portal? Did you see a Rick? Of course you did. Tell him Summer says… tell him nothing. Tell him we’re fine.'] },
    // the neighbours: the cast's one Cronenberg at its three sizes (portal/meshyCastCore.js's MESHY: 1.45 m, the big one 3.9, the blob 0.75)
    { kind: 'cronenberg', n: 3, at: [96, STREET], spread: 16, roam: 18, speed: 1.1, name: 'A Cronenberg', says: ['(Three of its mouths turn toward you. The others go on chewing.)', '(It lurches a step your way, forgets why, and lurches back.)'] },
    { kind: 'cronenberg', at: [-150, STREET - 4], roam: 14, speed: 0.8, scale: 2.7, name: 'A big Cronenberg', says: ['(It is the size of a garage, and it has noticed you.)'] },
    { kind: 'cronenberg', at: [20, -20], roam: 6, speed: 0.7, scale: 0.52, name: 'A blob', says: ['(It pulses, slowly, like something thinking it over.)'] },
  ],
};
