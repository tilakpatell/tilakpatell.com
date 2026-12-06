// The 2017 game's own worlds, from the ground (the fifth design's lane E5):
// Felucia, Kessel, Sullust, Pillio, Vardos and Fondor, each drawn from its
// game map (`level`: the pack scripts/bf2017-level.mjs wrote under
// public/models/galaxy/bf2017/levels/<world>/, its binaries published by
// hash), a place to land rather than a front. Kessel's pack is made; its
// places are the map's own spots, in the pack's frame (the spot the pack was
// built at is the site's 0, 0), and its people and its quests' spots stand on
// the game's own spawn points, the ones under open sky (src/data/bf2017/maps/
// kessel.json: a spawn's x, its z + 53; drop.test.js holds them to it), so
// nobody is put in a wall or on a roof. The other five are free roams of their own till their
// packs are made: ground, places, people and something to do, after the
// game's maps and the films. (sites/index.js has what a site is.)

import { grove } from './stand';
import { sky, palette, hostile, troops, NATURE } from './outerKit';

// n spots evenly round a circle of radius r (a turn of `phase` first), each [x, z, yaw] facing the middle
const ring = (n, r, phase = 0) =>
  Array.from({ length: n }, (_, i) => {
    const a = phase + (i / n) * Math.PI * 2;
    return [Math.cos(a) * r, Math.sin(a) * r, -a - Math.PI / 2];
  });
// the drop's own things (catalog: the game's library, published)
const G = (path) => `game:objects/${path}`;
const SULLUST = {
  bucket: G('props/objectsets/sullust/bucketsmelting_xl_01/bucketsmelting_xl_bucket_01_mesh'),
  container: G('props/objectsets/sullust/containersullustan_xl_01/containersullustan_xl_01_mesh'),
  machine: G('props/objectsets/sullust/machine_l_05/machine_l_05_mesh'),
  crater: G('nature/volcanic/sullustan/volcaniccrater_rockmedium_01/volcaniccrater_rockmedium_01_mesh'),
};
// Pillio's listening buoys, out in the shallows off the white beach (a scatter row, and the spots of the quest that pulls their cores)
const BUOYS = [[-78, -262], [-42, -276], [-6, -264]];
const EMPIRE = { box: G('props/objectsets/_galacticempire/box_m_05/box_m_05_mesh'), container: G('props/objectsets/_galacticempire/container_xl_02/container_xl_02_a_mesh') };

export const SITES = {

  kessel: {
    // the pack /models/galaxy/bf2017/levels/kessel/level.json:
    // Kessel_01 (Extraction's and Blast's), `node scripts/bf2017-level.mjs
    // s3/levels/kessel_01 --world kessel --spot 0 -53 --subs Kessel_01,Art
    // --ultra`: the spot is Blast's first spawn on the mine floor, its ground
    // 578 m in the game (TeamDeathmatch_Global:6); the mine keeps its
    // pieces in the `Art` sub-level
    level: 'kessel',
    place: 'The spice mines of Kessel',
    line: 'White salt, black rock, and the mine’s corridors cut into it, under a sky the colour of dust.',
    sky: sky('#7a8aa0', '#e8e4d8', '#fff4e4', { hazeColor: '#ece6d8', clouds: { cover: 0.6, color: '#e8e4dc', shade: '#9a948c', scale: 0.7, speed: 0.004 } }),
    fog: { color: '#dcd8cc', density: 0.0016 },
    light: { sun: 2.4, sky: '#c4c8cc', ground: '#c8c0b0', ambient: 0.85 },
    dust: '#f0ece2',
    edge: 'Salt flats and the Maw’s pull past them. Nothing out there to land on. Better turn back.',
    ground: {
      detail: 'gravel',
      detailLook: { color: 0.6, normal: 0.7 },
      seed: 62,
      wind: 0.7,
      // the game's own ground: Kessel_01's heightmap, 0 on the mine floor
      layers: [{ type: 'image', pack: 'kessel' }],
      palette: palette('#e2ded2', '#f2f0ea', '#5a544c', '#b8b0a0', { deep: '#8a847a', mark: '#6a6058' }),
    },
    weather: [{ kind: 'sand', count: 500 }],
    land: { at: [0, 0], yaw: 0 },
    places: [
      { id: 'mine', name: 'The mine', at: [0, 0], r: 50, about: 'The corridors where the spice comes out, and where the Empire’s guard stands over every door.' },
      // (the extraction’s payload, V_KesselPayload, 157 m north of the landing)
      { id: 'payload', name: 'The payload’s run', at: [-31, 157], r: 40, about: 'The track the stolen coaxium is pushed along to the Millennium Falcon, and the corridors that overlook it.' },
      // (Heroes vs Villains’ first spawn, HeroesVsVillains_Logic:10, by the quarry pools)
      { id: 'quarry', name: 'The quarry pools', at: [-47, -75], r: 40, about: 'Pools of still water in the salt where the quarry was dug out, and the heroes’ ground in the game.' },
    ],
    // (each `at` a spawn point of the game's, on the open mine floor: see the head of this file)
    life: [
      { kind: 'wookiee', id: 'miner', at: [-14, 22], still: true, face: 2.6, name: 'A Wookiee miner', quest: ['pens', 'coaxium'], says: ['(A low growl, and a look at the guard by the door.)', '(He holds up his wrists: the marks of the collar are still on them.)'] },
      { kind: 'wookiee', n: 2, at: [4, 38], spread: 3, roam: 3, speed: 0.6, name: 'Wookiee miner', says: ['(A tired roar.)'] },
      { kind: 'gonk', n: 1, at: [11, 36], roam: 3, speed: 0.4, name: 'A power droid', says: ['Gonk.'] },
      { kind: 'stormtrooper', n: 3, at: [-21, 16], spread: 3, roam: 3, speed: 0.9, name: 'Mine guard', says: ['Back to the seam.', 'Nobody leaves Kessel. That’s the point of it.'] },
    ],
    quests: [
      // the miner's two: the pens by the payload's run opened, and three canisters of coaxium carried back to the ship before they go off
      { id: 'pens', name: 'The pens', giver: 'miner', intro: [['A Wookiee miner', '(He points north, past the payload’s track, and mimes a collar coming off: there are more of them down there.)']], steps: [{ type: 'reach', at: [-28, 138], r: 12, text: 'Get down to the pens by the payload’s run' }, { type: 'shoot', tag: 'penguard', n: 4, text: 'Clear the pens’ guard', spawn: { ...troops('penguard', 4, [-35, 136]), spread: 4, roam: 3 } }, { type: 'use', id: 'collars', at: [-31, 141], r: 6, prompt: 'Cut the collars’ power', text: 'Cut the power to the collars', end: [{ sound: 'crash' }, { say: [[null, '(Every collar in the pens drops open at once. The roar that follows shakes the salt off the walls.)']] }] }], done: [['A Wookiee miner', '(He lifts you clean off the ground. It is meant kindly.)']] },
      { id: 'coaxium', name: 'Twelve parsecs’ worth', giver: 'miner', after: ['pens'], intro: [['A Wookiee miner', '(Three fingers, then a shiver, then both hands flung apart: three canisters of raw coaxium, and it does not keep.)']], steps: [{ type: 'collect', item: 'coaxium', n: 3, spots: [[9, 97], [-42, 124], [-69, 143]], text: 'Take the three canisters of coaxium' }, { type: 'reach', at: [0, -4], r: 8, time: 120, text: 'Get it back to the ship before it goes off' }], done: [[null, '(The canisters go into the hold, frosting over, and stop ticking.)']] },
    ],
  },

  felucia: {
    place: 'The fungal jungle of Felucia',
    line: 'A jungle of fungus the size of houses, in colours no forest should have, steaming under a yellow sky.',
    sky: sky('#a6b46a', '#e6dc9a', '#fff4c2', { hazeColor: '#dcd48c', clouds: { cover: 0.6, color: '#f2ecc2', shade: '#a49c62', scale: 0.5, speed: 0.004 } }),
    fog: { color: '#c4c47a', density: 0.0034 },
    light: { sun: 2.2, sky: '#c4c88a', ground: '#5a6a2a', ambient: 0.9 },
    ground: { detail: 'leaves', detailLook: { color: 0.8, normal: 0.7 }, seed: 101, layers: [{ type: 'swell', scale: 300, height: 8 }, { type: 'hills', scale: 110, height: 12 }, { type: 'ridges', scale: 220, height: 10 }, { type: 'mountains', from: 650, to: 2600, height: 320, scale: 1000 }], palette: palette('#5a6a2a', '#7a8a32', '#5a4a3a', '#a86a2a', { mark: '#3a4418', accentCover: 0.3 }) },
    // (the one hollow the land has, 300 m south of the landing, holds the pond: the water stands only there.
    // Still water drawn as a swamp's, its ripple with it, but not called one: a world of `swamp` has a mire
    // for its far land, lib/land/wilds.js, and Felucia's is its karst towers)
    water: { level: 4.6, color: '#5a6a30', deep: '#1c2410', kind: 'salt', waves: 2.2 },
    weather: [{ kind: 'motes', count: 500 }],
    land: { at: [0, 0], yaw: 1.6 },
    places: [
      { id: 'grove', name: 'The great fungi', at: [220, 120], r: 30, about: 'A clearing among the biggest of Felucia’s fungus: caps wide as landing pads, stalks thick as towers, all of it glowing faintly at dusk.', things: grove(101, 6, 8, 26, ['cavetree'], [1.2, 2]) },
      { id: 'outpost', name: 'The 327th’s outpost', at: [-200, -150], r: 50, flat: { r: 40 }, about: 'Where Commander Bly’s clones held the line for General Aayla Secura, until the order came that ended it.', things: [{ kind: 'commandpost', at: [0, 0], yaw: 0.8 }, { kind: 'turret', at: [18, 14], yaw: 1, opts: { color: '#8a8a7a' } }, { kind: 'tent', at: [-14, 12], opts: { r: 3.4, h: 3, sides: 6, color: '#7a6a3a' } }, { kind: 'crates', at: [10, -14] }, { kind: 'atte', at: [-20, -18], yaw: 0.9 }, { kind: 'barc', at: [16, -4], yaw: 2.2 }] },
      // (in the hollow, where the water is: its maw under the surface, its beak and arms out of it)
      { id: 'pond', name: 'The sarlacc pond', at: [10, -316], r: 46, about: 'Felucia’s sarlaccs live in its ponds as well as its sand: still water, and something under it that isn’t.', things: [{ kind: 'sarlacc', at: [0, 0], scale: 0.7 }] },
      { id: 'farm', name: 'The nicillin farm', at: [150, -210], r: 40, flat: { r: 34 }, about: 'Where the farmers grow nicillin, the medicine half the galaxy wants: the farm that hired bounty hunters to hold it against Hondo Ohnaka’s pirates.', things: [{ kind: 'felwatertower', at: [0, 0], yaw: 0.6 }, { kind: 'felwatertower', at: [16, 10], yaw: 2, scale: 0.85 }, { kind: 'crates', at: [-8, 6] }, { kind: 'tent', at: [-18, -8], opts: { r: 3.6, h: 3.2, sides: 8, color: '#8a7a4a' } }, { kind: 'tent', at: [-10, -20], opts: { r: 3, h: 2.8, sides: 8, color: '#7a6a3a' } }, { kind: 'stall', at: [6, -16], yaw: 2.6 }, { kind: 'barrels', at: [22, -6] }] },
    ],
    // (the fungi the size the line says: a cluster's tallest stalk is half its scale in metres, its cap a
    // quarter across; three colours of them, and the farm's beds of nicillin in rows of the same plant)
    scatter: [
      { kind: 'fungus', n: 50, at: [220, 120], within: [10, 120], scale: [7, 13], solid: 0.45, opts: { seed: 21, cap: '#b0486a', color: '#d8ccb4' } },
      { kind: 'fungus', n: 40, at: [220, 120], within: [8, 110], scale: [4, 8], solid: 0.45, opts: { seed: 22, cap: '#3a9a90', color: '#c8d0b8' } },
      { kind: 'fungus', n: 110, within: [30, 620], scale: [3, 9], solid: 0.45, opts: { seed: 23, cap: '#b0486a', color: '#d8ccb4' } },
      { kind: 'fungus', n: 90, within: [30, 620], scale: [2.5, 7], solid: 0.45, opts: { seed: 24, cap: '#c08a2a' } },
      { kind: 'fungus', n: 60, within: [30, 620], scale: [3, 8], solid: 0.45, opts: { seed: 25, cap: '#3a9a90', color: '#c8d0b8' } },
      { kind: 'plant', n: 70, at: [150, -210], within: [36, 58], scale: [1, 1.5], solid: false },
      { kind: 'jungletree', n: 90, within: [50, 620], scale: [0.8, 1.6] }, { kind: 'plant', n: 140, within: [6, 400], scale: [0.8, 1.6], solid: false }, { kind: 'fern', n: 120, within: [6, 400], scale: [0.8, 1.6], solid: false },
    ],
    flora: { biome: 'jungle', trees: false, tint: { Leaves: { recolour: '#8a9a34' }, Rocks: { recolour: '#6a5a3a' } } },
    things: [{ kind: 'crates', at: [10, 8] }],
    life: [
      { kind: 'clone', id: 'bly', at: [-186, -136], still: true, face: 3.4, name: 'Commander Bly', named: true, quest: 'separatists', says: ['327th Star Corps, hold the outpost.', 'The general’s out ahead. As usual.'] },
      { kind: 'clone', n: 4, at: [-200, -150], spread: 16, roam: 8, speed: 1, name: 'Clone trooper', says: ['Everything here wants to eat you. Even the plants.'] },
      { kind: 'felbird', n: 4, at: [200, 140], spread: 30, roam: 24, speed: 1.4, r: 0.4 },
      { kind: 'felripper', n: 3, at: [-60, 180], spread: 20, roam: 20, speed: 1.6, r: 0.3 },
      { kind: 'farmer', id: 'grower', at: [140, -198], still: true, face: 5.6, name: 'A nicillin grower', quest: 'harvest', says: ['The crop’s in. That’s when they come.', 'We hired hunters once. We can’t pay twice.'] },
      { kind: 'villager', n: 3, at: [154, -216], spread: 16, roam: 10, speed: 0.7, name: 'Felucian farmer', says: ['Nicillin. Half the galaxy’s medicine starts in this dirt.', 'Mind the beds.'] },
    ],
    quests: [
      { id: 'separatists', name: 'The 327th', giver: 'bly', intro: [['Commander Bly', 'Droids in the great fungi, digging in. Clear them out before they get a gun up.']], steps: [{ type: 'reach', at: [200, 110], r: 26, text: 'Get to the great fungi' }, { type: 'shoot', tag: 'fungidroids', n: 7, text: 'Clear the droids out of the fungi', spawn: [{ kind: 'battledroid', n: 5, at: [214, 124], spread: 14, roam: 6, hp: 2, tag: 'fungidroids', hostile: hostile(40, 2.2, 7) }, { kind: 'superdroid', n: 2, at: [222, 130], spread: 8, roam: 4, hp: 4, tag: 'fungidroids', hostile: hostile(42, 1.8, 9) }] }], done: [['Commander Bly', 'Good. The general will be pleased. She’s hard to please.']] },
      // the farm's own trouble: the crop got in under cover before the pirates come for it, then the pirates
      { id: 'harvest', name: 'The harvest', giver: 'grower', intro: [['A nicillin grower', 'Ohnaka’s pirates take the crop every season. Help us get it under cover, and stand with us when they come.']], steps: [{ type: 'collect', item: 'nicillin', n: 4, spots: [[128, -224], [170, -226], [178, -198], [132, -186]], text: 'Bring in the nicillin from the beds' }, { type: 'shoot', tag: 'pirates', at: [150, -210], n: 5, text: 'Hold the farm against the pirates', lines: [[null, '(Speeders, out past the beds. They’re early.)']], spawn: { kind: 'mercenary', n: 5, at: [188, -234], spread: 12, roam: 6, hp: 2, tag: 'pirates', name: 'Ohnaka’s pirate', hostile: hostile(40, 2.2, 7) } }], done: [['A nicillin grower', 'They’ll tell Hondo the farm bites now. Take a crate. You’ve earned it.']] },
    ],
    flyovers: [{ kind: 'gunship', n: 1, metres: 18, alt: 110, speed: 60, every: 80 }],
  },

  sullust: {
    place: 'The volcanic works of Sullust',
    line: 'Lava, ash and SoroSuub’s foundries built over both: the Sullustans’ home, and the Empire’s factory.',
    sky: sky('#4a3e3a', '#a46a4a', '#ffd8a8', { hazeColor: '#8a5a44', below: '#3a2a24', clouds: { cover: 0.85, color: '#6a5248', shade: '#2a2220', scale: 0.4, speed: 0.008 } }),
    // (lit enough to see the ground you walk on: at a sun of 1.4 under this fog the rock, the people and the works' far side were black)
    fog: { color: '#6a4a3e', density: 0.0026 },
    light: { sun: 2.1, sky: '#a07c6c', ground: '#6a3220', ambient: 1 },
    ground: { detail: 'ash', detailLook: { color: 0.8, normal: 0.8 }, seed: 102, layers: [{ type: 'swell', scale: 300, height: 8 }, { type: 'ridges', scale: 140, height: 12 }, { type: 'channels', scale: 380, depth: 10, width: 0.07 }, { type: 'island', at: [-120, 240], r: 100, height: 9, core: 0.45, ragged: 0.12 }, { type: 'mountains', from: 600, to: 2400, height: 480, scale: 900 }], palette: palette('#3a3230', '#524844', '#1c1818', '#6a3a24', { mark: '#141010', wet: { level: -3, band: 3, color: '#8a2a0a' } }) },
    water: { level: -3, color: '#ff5a10', deep: '#2a0a04', kind: 'lava', glow: 2 },
    weather: [{ kind: 'embers', count: 500 }, { kind: 'ash', count: 400 }],
    land: { at: [0, 0], yaw: 3.4 },
    places: [
      { id: 'foundry', name: 'The SoroSuub foundry', at: [230, 60], r: 70, flat: { r: 56 }, about: 'Where the Sullustans pour the metal the Empire buys by the shipload: crucibles over the lava, machines that never stop, and stormtroopers watching the workers.', things: [{ kind: 'sullustfactory', at: [0, -46] }, { kind: 'game', model: SULLUST.bucket, at: [24, 18], yaw: 0.4 }, { kind: 'game', model: SULLUST.machine, at: [-22, 16], yaw: 2 }, { kind: 'game', model: SULLUST.container, at: [18, -24], yaw: 1 }, { kind: 'game', model: SULLUST.container, at: [-18, -26], yaw: 2.6 }, { kind: 'smoke', at: [0, 0], opts: { h: 80, n: 9, color: '#2a2220' } }] },
      // (on a pad run out into the lava lake south of the landing: they stood on dry rock 80 m from any lava)
      { id: 'collector', name: 'The lava collectors', at: [0, -252], r: 50, flat: { r: 15, h: 1, edge: 9 }, about: 'Long arms out over the lava, drawing the heat off for the works: the same kind the Separatists built on Mustafar.', things: [{ kind: 'lavacollector', at: [-5, -9], yaw: 0.8 }, { kind: 'lavacollector', at: [7, -7], yaw: 3.6 }, { kind: 'game', model: EMPIRE.box, at: [-2, 9], yaw: 0.3 }] },
      // (a cinder cone of its own, the island layer above, and its bowl dug down to the lava: the place was two boulders in a dip)
      { id: 'crater', name: 'The crater’s rim', at: [-120, 240], r: 64, pits: [{ at: [0, 0], r: 40, depth: 16, cone: true }], about: 'The edge of the old crater, black rock and yellow sulphur, and the whole works below you in the smoke.', things: [{ kind: 'game', model: SULLUST.crater, at: [43, 6], yaw: 0.2, scale: 1.4 }, { kind: 'game', model: SULLUST.crater, at: [-30, 34], yaw: 2, scale: 1.1 }, { kind: 'lavaspout', at: [0, 0], opts: { h: 12, n: 8 } }] },
    ],
    scatter: [{ kind: 'rock', model: NATURE.crater, n: 120, within: [20, 600], scale: [0.6, 2.8], opts: { color: '#2a2422', sharp: 0.7 } }, { kind: 'stones', model: NATURE.sulphur, n: 200, within: [8, 420], scale: [0.25, 0.8], solid: false, opts: { color: '#2e2624' } }, { kind: 'lavacrack', n: 40, within: [40, 500], scale: [0.8, 1.6] }],
    // (half the biome's boulders: with the site's own they stood a stride apart over the whole plain)
    flora: { biome: 'ash', density: 0.5 },
    things: [{ kind: 'game', model: EMPIRE.box, at: [10, -10], yaw: 0.4 }],
    rides: [{ kind: 'speederbike', at: [-14, 12], yaw: 2.4 }, { kind: 'speederbike', at: [-18, 8], yaw: 2.6 }],
    life: [
      { kind: 'sullustan', id: 'foreman', at: [214, 40], still: true, face: 2.2, name: 'A Sullustan foreman', named: true, quest: 'sabotage', says: ['The Empire pays in promises. We work for real.', '(He clicks his tongue twice: a Sullustan curse, a polite one.)'] },
      { kind: 'sullustan', n: 4, at: [230, 60], spread: 30, roam: 12, speed: 0.8, name: 'Sullustan worker', says: ['Hot today. Hot every day.'] },
      { kind: 'stormtrooper', n: 4, at: [230, 60], spread: 30, roam: 16, speed: 1, name: 'Stormtrooper', says: ['Back to the line.'] },
      { kind: 'rebel', id: 'scout', at: [-10, 16], still: true, face: 0.9, name: 'A Rebel scout', quest: 'heat', says: ['The whole works runs on what those collectors draw off.', 'Take a bike. It’s a long walk on hot rock.'] },
    ],
    quests: [
      { id: 'sabotage', name: 'The works', giver: 'foreman', intro: [['A Sullustan foreman', 'The Empire’s order ships tomorrow. Three couplings on the crucibles, loosened, and it ships in pieces.']], steps: [{ type: 'collect', item: 'coupling', n: 3, spots: [[250, 76], [208, 78], [246, 38]], text: 'Loosen the crucibles’ couplings' }, { type: 'shoot', tag: 'works', n: 5, text: 'Get out past the guards', spawn: troops('works', 5, [236, 70]) }], done: [['A Sullustan foreman', 'Accidents happen. In a foundry, they happen a lot.']] },
      // the scout's: the works seen from the crater, then its heat cut off at the collectors (the bikes are by the ship)
      { id: 'heat', name: 'The heat', giver: 'scout', intro: [['A Rebel scout', 'Get up on the old crater and look at the works for me. Then the collectors on the lava lake: vent them, and the foundry cools for a week.']], steps: [{ type: 'reach', at: [-78, 240], r: 14, text: 'Climb to the crater’s rim' }, { type: 'use', id: 'spy', at: [-78, 240], r: 8, prompt: 'Mark the foundry’s guns', text: 'Mark the works from the rim', end: [{ say: [[null, '(Two turrets on the foundry’s roof, and a guard on the lava lake to the south.)']] }] }, { type: 'reach', at: [0, -232], r: 22, text: 'Get down to the lava collectors' }, { type: 'shoot', tag: 'lakeguard', n: 5, text: 'Clear the collectors’ guard', spawn: troops('lakeguard', 5, [4, -226]) }, { type: 'use', id: 'vent', at: [0, -248], r: 7, prompt: 'Open the vents', text: 'Open the collectors’ vents', end: [{ shake: 0.8 }, { sound: 'crash' }, { say: [[null, '(The arms shudder, and the heat they were drawing goes back into the lake.)']] }] }], done: [['A Rebel scout', 'The crucibles will be cold by morning. Nicely done.']] },
    ],
    flyovers: [{ kind: 'tie', n: 2, metres: 7, alt: 120, speed: 110, every: 70 }],
  },

  pillio: {
    place: 'The islands of Pillio',
    line: 'Turquoise water, white sand and green islands, and under one of them the Emperor’s hidden observatory.',
    sky: sky('#5aa0e0', '#d4ecf0', '#fffbe8', { hazeColor: '#d6ecee', clouds: { cover: 0.3, color: '#ffffff', shade: '#a6c0c8', scale: 0.7, speed: 0.005 } }),
    fog: { color: '#cce6ea', density: 0.0009 },
    light: { sun: 3, sky: '#bcdcf0', ground: '#d8d0a8', ambient: 0.85 },
    // (base: the sea's floor 2.6 m down. At 0 it lay a hand under the water or over it, and the sea was a sand flat with puddles)
    ground: { detail: 'beach', detailLook: { color: 0.7, normal: 0.7, metres: 6 }, seed: 103, wind: 0.5, base: -2.6, layers: [{ type: 'island', at: [0, 0], r: 300, height: 14, core: 0.4, ragged: 0.35 }, { type: 'island', at: [260, 180], r: 160, height: 22, core: 0.3, ragged: 0.3 }, { type: 'island', at: [-280, -120], r: 150, height: 10, core: 0.35, ragged: 0.35 }, { type: 'swell', scale: 160, height: 1.4 }, { type: 'dunes', scale: 26, height: 0.6, wind: 0.5 }], palette: palette('#ece4c6', '#7a9a4a', '#8a8a78', '#5a8a3a', { hLow: 1.2, hHigh: 6, mark: '#c8bc98', wet: { level: -0.9, band: 1.2, color: '#c0ae84' } }) },
    water: { level: -0.9, color: '#3ac0c8', deep: '#1a5a7a', kind: 'sea', foam: 0.22 },
    weather: [],
    land: { at: [0, 0], yaw: 0.8 },
    places: [
      { id: 'observatory', name: 'The Emperor’s observatory', at: [260, 180], r: 50, flat: { r: 36 }, about: 'Hidden under the island’s hill: one of Palpatine’s observatories, where he watched the Unknown Regions, and kept what he found there.', things: [{ kind: 'pilliovault', at: [0, 0] }, { kind: 'turret', at: [18, -14], yaw: 2.4 }] },
      // (on the south shore, where the sand and the shallows are: it was 110 m inland, on the grass)
      { id: 'beach', name: 'The white beach', at: [-40, -228], r: 50, about: 'Sand as white as flour, water clear to the bottom, and the shrimp the size of a man wading in the shallows.', things: [{ kind: 'palm', at: [0, 12] }, { kind: 'palm', at: [12, 16], yaw: 1 }, { kind: 'palm', at: [-14, 14], yaw: 2 }, { kind: 'palm', at: [-30, 18], yaw: 3 }, { kind: 'palm', at: [28, 20], yaw: 4 }] },
      // (on the western lobe's shore, over the bay between it and the main island, the boats afloat in the bay)
      { id: 'cove', name: 'The western island', at: [-288, -204], r: 50, flat: { r: 16 }, about: 'A low island across the shallows, where the Empire’s garrison keeps its boats.', things: [{ kind: 'pad', at: [0, 0], opts: { r: 12 } }, { kind: 'crates', at: [14, 8] }, { kind: 'bunker', at: [-4, 22], yaw: 3.1, opts: { w: 12, d: 8 } }, { kind: 'turret', at: [18, -8], yaw: 1.2 }, { kind: 'keelboat', at: [64, -18], yaw: 0.5, abs: true, y: -1.25, solid: false }, { kind: 'keelboat', at: [78, -30], yaw: 1.3, abs: true, y: -1.25, solid: false }, { kind: 'keelboat', at: [58, -34], yaw: 2.4, abs: true, y: -1.25, solid: false }] },
    ],
    scatter: [{ kind: 'buoy', items: BUOYS.map((at) => ({ at })), sink: -0.8, solid: false }, { kind: 'palm', n: 70, within: [20, 360], scale: [0.8, 1.4] }, { kind: 'rock', model: NATURE.rock, n: 50, within: [20, 400], scale: [0.6, 2.2], opts: { color: '#8a8a78' } }],
    flora: { biome: 'tropical' },
    things: [{ kind: 'crates', at: [10, 8] }],
    life: [
      { kind: 'officer', id: 'meeko', at: [14, 10], still: true, face: 2.8, name: 'Del Meeko', named: true, quest: 'observatory', says: ['The Emperor had his secrets here. I want to know what they were.', 'Watch the shrimp. They bite.'] },
      { kind: 'pillioshrimp', n: 4, at: [-40, -236], spread: 16, roam: 12, speed: 0.6, r: 0.8 },
      { kind: 'stormtrooper', n: 3, at: [238, 162], spread: 10, roam: 8, speed: 1, name: 'Stormtrooper', says: ['Restricted area.'] },
      { kind: 'rebel', id: 'pathfinder', at: [-52, -212], still: true, face: 2.9, name: 'A Rebel pathfinder', quest: 'boats', says: ['Those buoys hear every ship that comes in low.', 'The water’s warm. The shrimp are not friendly.'] },
      { kind: 'stormtrooper', n: 2, at: [-284, -196], spread: 8, roam: 6, speed: 1, name: 'Stormtrooper', says: ['The boats are the garrison’s. Move along.'] },
    ],
    quests: [
      { id: 'observatory', name: 'The observatory', giver: 'meeko', intro: [['Del Meeko', 'The observatory’s on the east island. Get past the guard and into the vault.']], steps: [{ type: 'reach', at: [236, 160], r: 26, text: 'Cross to the east island' }, { type: 'shoot', tag: 'guard', n: 5, text: 'Get past the observatory’s guard', spawn: troops('guard', 5, [240, 166]) }, { type: 'use', id: 'vault', at: [260, 196], r: 6, prompt: 'Open the vault', text: 'Open the observatory’s vault', end: [{ say: [[null, '(A holoprojector, and a map of stars no Imperial chart ever showed.)']] }] }], done: [['Del Meeko', 'So that’s what he was watching. The Unknown Regions.']] },
      // the pathfinder's: out into the shallows for the listening buoys' cores, then the garrison's boats in the bay
      { id: 'boats', name: 'Deaf and stranded', giver: 'pathfinder', intro: [['A Rebel pathfinder', 'Three listening buoys in the shallows. Wade out and pull their cores. Then the garrison’s boats, in the bay to the west: sink them, and nobody follows us off this beach.']], steps: [{ type: 'collect', item: 'core', n: 3, spots: BUOYS, text: 'Wade out and pull the buoys’ cores' }, { type: 'reach', at: [-262, -210], r: 20, text: 'Cross to the garrison’s landing' }, { type: 'shoot', tag: 'boatguard', n: 4, text: 'Clear the boats’ guard', spawn: troops('boatguard', 4, [-276, -200]) }, { type: 'use', id: 'scuttle', at: [-236, -216], r: 8, prompt: 'Open the sea cocks', text: 'Wade out and scuttle the boats', end: [{ sound: 'crash' }, { say: [[null, '(The boats settle, one after another, till only their rails show.)']] }] }], done: [['A Rebel pathfinder', 'Deaf and stranded. That’s how I like a garrison.']] },
    ],
    flyovers: [{ kind: 'tie', n: 1, metres: 7, alt: 120, speed: 110, every: 100 }],
  },

  vardos: {
    place: 'The capital of Vardos',
    line: 'White towers and waterfalls in a green valley: the Empire’s loyal world, until the Empire turned on it.',
    sky: sky('#6a9ad0', '#dce6ea', '#fff8e8', { clouds: { cover: 0.4, color: '#ffffff', shade: '#a8b4bc', scale: 0.6, speed: 0.005 } }),
    fog: { color: '#c8d4d8', density: 0.0012 },
    light: { sun: 2.6, sky: '#bcd0e4', ground: '#5a7040', ambient: 0.85 },
    ground: { detail: 'grass', detailLook: { color: 0.7, normal: 0.6 }, seed: 104, layers: [{ type: 'swell', scale: 380, height: 8 }, { type: 'hills', scale: 150, height: 12 }, { type: 'ridges', scale: 280, height: 20 }, { type: 'island', at: [-256, -199], r: 70, height: 40, core: 0.7, ragged: 0.08 }, { type: 'mountains', from: 550, to: 2200, height: 620, scale: 900 }], palette: palette('#4e6a38', '#6a8446', '#8a8a82', '#7a8a52', { rockAt: 0.34, mark: '#3a4e28' }) },
    // (the blades' root and middle the ground's own two greens: a shade darker, as they were, every blade stood out of the meadow as a dark spike)
    grass: { h: [0.3, 0.6], w: 0.05, root: '#4e6a38', mid: '#6a8446', tip: '#9ab070', dry: '#9a9a62', cover: 0.75, scale: 90, wind: 0.5 },
    weather: [],
    land: { at: [0, 0], yaw: 2 },
    places: [
      { id: 'capital', name: 'The capital', at: [240, -80], r: 80, flat: { r: 66 }, city: { plan: 'grid', r: 150, street: 10, block: 38, plaza: 48, kit: ['kestrohouse'], clutter: { kinds: ['crates'], n: 1 }, crowd: { kinds: ['villager'], n: 16, name: 'Kestro citizen', says: ['Kestro City’s been peaceful since the Empire came. Peaceful.', 'Papers, if the patrol asks. They always ask.'] }, traffic: { kind: 'airspeeder', n: 3, y: 20 } }, about: 'White towers stepped up the valley side, gardens on every terrace, and a garrison that never had to fire a shot. Iden Versio grew up here.', things: [{ kind: 'kestrotower', at: [0, -14] }, { kind: 'plaza', at: [0, 40], opts: { w: 50, d: 26, fountain: true } }] },
      { id: 'falls', name: 'The falls', at: [-200, -150], r: 50, about: 'Where the river comes off the mountains in one long drop, and the mist off it waters the whole valley.', 
        // (off the lip of a bluff of its own, the island layer above, 40 m down to the place: the prop hangs from its lip,
        // and on the open meadow all of it hung under the ground)
        things: [{ kind: 'waterfall', at: [-21.4, -18.7], yaw: 0.852, opts: { h: 40, w: 16, out: 26 } }] },
      { id: 'garrison', name: 'The garrison', at: [-120, 240], r: 46, flat: { r: 38 }, about: 'The Empire’s barracks on Vardos, proud of a world that never rebelled: until Operation Cinder came for it anyway.', things: [{ kind: 'bunker', at: [0, 0], yaw: 4.6, opts: { w: 20, d: 12 } }, { kind: 'turret', at: [18, 14], yaw: 4 }, { kind: 'pad', at: [-20, -14], opts: { r: 12 } }, { kind: 'atst', at: [16, -16], yaw: 2.2 }, { kind: 'impcrate', at: [-6, 14], yaw: 0.4 }, { kind: 'impcrate', at: [-10, 16], yaw: 1.3 }] },
    ],
    flora: { biome: 'plains', trees: true },
    things: [{ kind: 'crates', at: [10, -8] }],
    life: [
      { kind: 'officer', id: 'versio', at: [226, -50], still: true, face: 2.6, name: 'Admiral Garrick Versio', named: true, quest: 'cinder', says: ['Vardos has always been loyal.', 'The Emperor’s orders stand. Even now.'] },
      { kind: 'civcity1', n: 5, at: [240, -42], spread: 24, roam: 14, speed: 0.6, name: 'Vardos citizen', says: ['Those satellites over the city. What are they for?'] },
      { kind: 'stormtrooper', n: 3, at: [-120, 240], spread: 18, roam: 10, speed: 1, name: 'Stormtrooper', says: ['Vardos is loyal. Vardos is safe.'] },
      // (at the city's west end, where the street from the landing comes in, her airspeeder beside her)
      { kind: 'iden', id: 'iden', at: [102, -96], still: true, face: 4.4, name: 'Iden Versio', named: true, quest: ['wake', 'falls'], says: ['This is my home. I won’t watch it burn.', 'My father follows orders. I’m done with that.'] },
    ],
    rides: [{ kind: 'airspeeder', at: [96, -108], yaw: 4.7 }],
    quests: [
      { id: 'cinder', name: 'Operation Cinder', giver: 'versio', intro: [['Admiral Garrick Versio', 'The Emperor’s satellites are over the city. Someone has to get the people out. My daughter would.']], steps: [{ type: 'reach', at: [-120, 240], r: 30, text: 'Get to the garrison’s landing pad' }, { type: 'shoot', tag: 'loyalists', n: 5, text: 'Get past the troopers following the order', spawn: troops('loyalists', 5, [-110, 250]) }, { type: 'use', id: 'shuttles', at: [-140, 226], r: 8, prompt: 'Open the pad to the shuttles', text: 'Open the pad to the evacuation shuttles' }], done: [['Admiral Garrick Versio', 'Go. Get them off the world. I’ll stay.']] },
      // Iden's two: the city's four alarms against the clock, a run round its streets; and her airspeeder out over the valley to the falls
      { id: 'wake', name: 'Wake the city', giver: 'iden', intro: [['Iden Versio', 'Four alarm posts, one at each corner of the inner streets. Sound them all before the first satellite fires, and the city has a chance.']], steps: [{ type: 'collect', item: 'alarm', n: 4, spots: [[168, -152], [312, -152], [312, -8], [168, -8]], time: 150, text: 'Sound the four alarms before the satellites fire' }, { type: 'reach', at: [240, -40], r: 16, text: 'Get back to the plaza' }], done: [[null, '(Every window in Kestro City is lit, and the streets are filling with people who know which way to run.)']] },
      { id: 'falls', name: 'Down by the falls', giver: 'iden', after: ['wake'], intro: [['Iden Versio', 'A family’s speeder went down by the falls, on the far side of the valley. Take mine. Fast, and low.']], steps: [{ type: 'ride', kind: 'airspeeder', text: 'Take Iden’s airspeeder' }, { type: 'race', ride: 'airspeeder', gates: [[20, -120], [-80, -140], [-176, -128]], r: 16, time: 50, text: 'Fly out over the valley to the falls' }, { type: 'use', id: 'flare', at: [-176, -128], r: 12, prompt: 'Light the flare', text: 'Light a flare for the evacuation shuttles', end: [{ say: [[null, '(Red smoke over the falls. A shuttle banks towards it.)']] }] }], done: [[null, '(The shuttle sets down in the spray, and a family that had given up runs for its ramp.)']] },
    ],
    flyovers: [{ kind: 'shuttle', n: 2, metres: 20, alt: 110, speed: 50, every: 70 }],
  },

  fondor: {
    place: 'The shipyards of Fondor',
    line: 'Slipways the length of a Star Destroyer, a city of cranes round them, and the Empire building its fleet here till the end.',
    sky: sky('#6a7a90', '#c4bcae', '#fff0d8', { hazeColor: '#bcb4a6', clouds: { cover: 0.5, color: '#dad6cc', shade: '#7e7a72', scale: 0.6, speed: 0.006 } }),
    fog: { color: '#a8a296', density: 0.0024 },
    light: { sun: 2.1, sky: '#a8b0bc', ground: '#5a5650', ambient: 0.85 },
    ground: { detail: 'gravel', detailLook: { color: 0.6, normal: 0.8 }, seed: 105, layers: [{ type: 'swell', scale: 420, height: 3 }, { type: 'hills', scale: 180, height: 3 }, { type: 'mountains', from: 700, to: 3000, height: 200, scale: 1200 }], palette: palette('#5e5c56', '#6e6c66', '#3e3c38', '#5a5248', { mark: '#2e2c28' }) },
    weather: [{ kind: 'ash', count: 160 }],
    land: { at: [0, 0], yaw: 4 },
    places: [
      { id: 'slipway', name: 'The slipway', at: [260, 40], r: 80, flat: { r: 70 }, about: 'Where the Star Destroyers are built: a trench longer than a city street, gantries along it, and the hull overhead taking shape a plate at a time.', things: [{ kind: 'fondorgantry', at: [-50, -10], yaw: 1.6 }, { kind: 'fondorgantry', at: [50, -10], yaw: 1.6 + Math.PI }, { kind: 'works', at: [50, 40], yaw: 1 }, { kind: 'game', model: EMPIRE.container, at: [-40, 30], yaw: 0.2 }, { kind: 'game', model: EMPIRE.container, at: [-40, 46], yaw: 0.2 }, { kind: 'smoke', at: [50, 40], opts: { h: 70, n: 8, color: '#3e3a36' } }] },
      { id: 'yardcity', name: 'The yard city', at: [-220, -140], r: 70, flat: { r: 58 }, city: { plan: 'grid', r: 170, street: 10, block: 48, plaza: 30, kit: ['fondorblock'], clutter: { kinds: ['crates', 'barrels'], n: 3 }, crowd: { kinds: ['villager'], n: 12, name: 'Yard worker', says: ['Another shift on the slipways. Another ship for someone else’s war.', 'The yard pays. Not well, but it pays.'] }, traffic: { kind: 'airspeeder', n: 4, y: 26 } }, about: 'Where the yard workers live: towers, canteens, a cantina where nobody talks about what they’re building.', 
        // (each in a block of its own, square to the streets: the second tower stood on a crossroads and through the first's corner, the cantina on a street)
        things: [{ kind: 'fondorblock', at: [0, 0] }, { kind: 'fondorblock', at: [58, 0], yaw: Math.PI / 2, scale: 1.1 }, { kind: 'cantina', at: [0, 58], yaw: 1 }] },
      { id: 'cranes', name: 'The crane field', at: [-120, 230], r: 50, flat: { r: 40 }, about: 'Where the hull plates wait to be lifted: stacks of them, and the cranes to lift them, and Ugnaughts to work the cranes.', 
        // (two cranes for the field named for them: the slipway's gantry at four tenths its size)
        things: [...ring(4, 22, 0.4).map(([x, z, yaw]) => ({ kind: 'game', model: EMPIRE.container, at: [x, z], yaw })), { kind: 'crates', at: [0, 0] }, { kind: 'fondorgantry', at: [-6, -30], yaw: 0.3, scale: 0.4 }, { kind: 'fondorgantry', at: [30, 12], yaw: 2.2, scale: 0.34 }] },
    ],
    scatter: [{ kind: 'rock', model: NATURE.stone, n: 50, within: [30, 560], scale: [0.6, 1.8], opts: { color: '#3e3c38' } }],
    // (a fifth of the biome's outcrops: 776 mossy forest boulders stood over a shipyard's grey gravel)
    flora: { biome: 'tundra', density: 0.2 },
    skyships: [{ kind: 'destroyer', metres: 1600, at: [700, 520, 300], yaw: 1.6 }],
    things: [{ kind: 'game', model: EMPIRE.box, at: [12, -8], yaw: 0.8 }],
    life: [
      { kind: 'rebel', id: 'agent', at: [-206, -116], still: true, face: 2, name: 'A Rebel agent', named: true, quest: 'yards', says: ['That Star Destroyer launches in three days. It mustn’t.'] },
      { kind: 'ugnaught', n: 5, at: [-120, 230], spread: 24, roam: 12, speed: 0.8, name: 'Ugnaught yard worker', says: ['Plates, plates, plates. Always more plates.'] },
      { kind: 'officer', n: 2, at: [260, 40], spread: 30, roam: 14, speed: 0.9, name: 'Imperial yard officer', says: ['Schedule. We are behind schedule.'] },
      { kind: 'stormtrooper', n: 4, at: [260, 40], spread: 40, roam: 18, speed: 1, name: 'Stormtrooper', says: ['Move along.'] },
      { kind: 'ugnaught', id: 'boss', at: [-104, 216], still: true, face: 0.6, name: 'The crane boss', quest: 'plates', says: ['(A grunt, and a thumb at the speeder: it’s loaded.)', 'Plates out, plates in. Nobody counts them but me.'] },
    ],
    rides: [{ kind: 'landspeeder', at: [-96, 208], yaw: 1.9 }],
    quests: [
      { id: 'yards', name: 'The launch', giver: 'agent', intro: [['A Rebel agent', 'Three charges on the slipway’s gantries, and the Destroyer doesn’t launch. The troopers are thick down there.']], steps: [{ type: 'collect', item: 'charge', n: 3, spots: [[236, 20], [284, 60], [250, 74]], text: 'Set charges on the slipway’s gantries' }, { type: 'shoot', tag: 'yardtroops', at: [260, 40], n: 6, text: 'Fight your way out of the slipway', spawn: troops('yardtroops', 6, [270, 50]) }], done: [['A Rebel agent', 'That’ll set them back a month. Maybe two.']] },
      // the crane boss's: a load of plates run to the slipway against the shift's clock, and the wrong ones signed for
      { id: 'plates', name: 'The wrong plates', giver: 'boss', intro: [['The crane boss', '(He slaps a stack of hull plates on the speeder: cracked, every one, and stamped as sound. They want them at the slipway before the shift ends.)']], steps: [{ type: 'ride', kind: 'landspeeder', text: 'Take the loaded landspeeder' }, { type: 'race', ride: 'landspeeder', gates: [[-40, 190], [60, 140], [160, 100], [240, 100]], r: 14, time: 55, text: 'Run the plates to the slipway before the shift ends' }, { type: 'use', id: 'manifest', at: [240, 100], r: 10, prompt: 'Sign the plates in', text: 'Sign the cracked plates in as sound', end: [{ say: [[null, '(Stamped, counted and craned aboard. The hull will hold till its first jump.)']] }] }], done: [['The crane boss', '(He counts the empty speeder twice, and almost smiles.)']] },
    ],
    flyovers: [{ kind: 'tie', n: 2, metres: 7, alt: 120, speed: 110, every: 60 }, { kind: 'shuttle', n: 1, metres: 20, alt: 140, speed: 50, every: 90 }],
  },

};
