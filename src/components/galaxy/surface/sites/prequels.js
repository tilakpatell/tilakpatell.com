// The charted worlds of the prequels, from the ground (charted/republic.js
// has them in the galaxy): Utapau, Mygeeto, Saleucami, Cato Neimoidia,
// Polis Massa and Malastare, each a free roam at its film's moment. (sites/
// index.js has what a site is.)

import { grove } from './stand';
import { sky, palette, hostile, NATURE } from './outerKit';

// n spots evenly round a circle of radius r (a turn of `phase` first), each [x, z, yaw] facing the middle
const ring = (n, r, phase = 0) =>
  Array.from({ length: n }, (_, i) => {
    const a = phase + (i / n) * Math.PI * 2;
    return [Math.cos(a) * r, Math.sin(a) * r, -a - Math.PI / 2];
  });
// Utapau's sinkhole and Mygeeto's chasm (terrain.js's pits: steep-sided, flat-floored). A pit's wall is the
// last three tenths of its radius, steepest at 1.5 × depth / (0.3 × r); the walker climbs nothing past
// walker.js's WALK.steep, so a sinkhole you can walk down into and out of is no deeper than about a
// quarter of its radius (prequels.test.js holds it), and a chasm you cannot is crossed by its bridge.
export const PAU_PIT = { r: 84, depth: 20 };
export const CHASM = { r: 26, depth: 20 };
// a sabre boss on foot (hostiles.js's melee: he comes at you, parries and guards)
const blade = (color, more = {}) => ({ range: 18, chase: 2, melee: true, reach: 2.8, every: 1.3, damage: 14, delay: 0.9, parry: 0.7, guard: 4, blade: { color }, ...more });
// The bridge city's arch is walked under, so its model is not solid over its whole footprint (170 × 43 m);
// its two legs are: a crate buried under each (never seen: the placer has no solid without a thing), solid over the leg's foot. The legs stand 66 m
// out along the arch's own x, which the thing's yaw (0.2) turns
const ARCH_LEGS = [-1, 1].map((s) => [s * 66 * Math.cos(0.2), -16 - s * 66 * Math.sin(0.2)]);
// Saleucami's giant fungus, "in every colour the desert lacks": the toadstool clusters (props/forest.js's
// fungus) grown to a house's height, a scatter row a cap colour: [cap, how many in the grove, how many on the plain]
const FUNGI = [['#7c4c7a', 30, 44], ['#3f7f7a', 26, 36], ['#a85a44', 24, 34]];
// Mygeeto's vault: one of the city's crystal blocks (its footprint: footprints.json), the way in at the
// middle of its front (a kit building's front is its own +z), where the charges go and where you come out
const VAULT = { place: [-250, 120], at: [0, -6], yaw: 0.6, scale: 0.7 };
const front = (m) => [VAULT.place[0] + VAULT.at[0] + Math.sin(VAULT.yaw) * m, VAULT.place[1] + VAULT.at[1] + Math.cos(VAULT.yaw) * m];
export const VAULT_DOOR = front(13.5);
const VAULT_BACK = front(17);
const droids = (tag, n, at, kind = 'battledroid') => ({ kind, n, at, spread: 12, roam: 5, hp: 2, tag, hostile: hostile(40, 2.2, 7) });

export const SITES = {
  utapau: {
    place: 'The sinkholes of Utapau',
    line: 'Bare rock in a wind that never stops, and the cities down the sinkholes, out of it.',
    sky: sky('#8fb2c4', '#e6d6b2', '#fff0d0', { clouds: { cover: 0.2, color: '#f4ecdc', shade: '#b0a48c', scale: 0.7, speed: 0.008 } }),
    fog: { color: '#d8caa8', density: 0.0012 },
    light: { sun: 2.7, sky: '#c4d0d8', ground: '#a8946e', ambient: 0.8 },
    ground: { detail: 'gravel', detailLook: { color: 0.6, normal: 0.8 }, seed: 71, wind: 1.2, layers: [{ type: 'swell', scale: 420, height: 6 }, { type: 'mesas', scale: 520, height: 36, cover: 0.3, cliff: 0.05 }, { type: 'ridges', scale: 140, height: 3 }, { type: 'mountains', from: 650, to: 3000, height: 360, scale: 1200 }], palette: palette('#b39a72', '#cdb88e', '#7c6a52', '#9a8462', { mark: '#6a5a44' }) },
    weather: [{ kind: 'sand', count: 320 }],
    land: { at: [0, 0], yaw: 0.6 },
    places: [
      // (the capital down the deepest sinkhole: a pit, its landing pads round the rim and a bridge across it)
      { id: 'pau', name: 'Pau City', at: [250, 110], r: 100, city: { plan: 'rings', r: 168, street: 9, block: 32, plaza: 104, kit: [{ kind: 'pauhouse', weight: 3 }, { kind: 'pautower', weight: 0.4, scale: [0.5, 0.7] }], clutter: { kinds: ['crates'], n: 1 }, crowd: { kinds: ['villager'], n: 10, name: 'Utapaun', says: ['(A Pau’an bows, slowly, and says nothing.)', 'The winds are strong on the upper levels today.'] }, traffic: { kind: 'airspeeder', n: 2, y: 24 } }, pits: [{ at: [0, 0], ...PAU_PIT }], about: 'The capital, built down the walls of the deepest sinkhole, a landing platform on every level and a bridge across its mouth. General Grievous waited on the tenth.', things: [{ kind: 'skybridge', at: [0, 0], yaw: 0.3, y: PAU_PIT.depth, opts: { len: PAU_PIT.r * 2 + 12, w: 5 } }, ...ring(5, 94, 0.4).map(([x, z, yaw]) => ({ kind: 'mpad', at: [x, z], yaw, opts: { r: 9 } })), ...ring(5, 126, 1.03).slice(0, 3).map(([x, z, yaw], i) => ({ kind: 'pautower', at: [x, z], yaw, scale: [1, 0.85, 0.92][i] })), { kind: 'lamp', at: [98, 28] }, { kind: 'crates', at: [92, -44] }] },
      { id: 'pens', name: 'The varactyl pens', at: [-190, 150], r: 40, flat: { r: 34 }, about: 'Where the Pau’ans keep their mounts: varactyls, that run up sheer rock as if it were flat ground.', things: [{ kind: 'tent', at: [0, 0], opts: { r: 4, h: 3.4, sides: 6, color: '#7a6248' } }, { kind: 'tent', at: [12, 8], yaw: 1, opts: { r: 3, h: 3, sides: 6, color: '#86704e' } }, { kind: 'fire', at: [4, -6] }, { kind: 'crates', at: [-8, 6] }] },
      { id: 'command', name: 'The Separatist command post', at: [-160, -230], r: 46, flat: { r: 38 }, about: 'The Confederacy’s last headquarters before Mustafar: a bunker on the plateau, its guns on the sinkhole road.', things: [{ kind: 'bunker', at: [0, 0], yaw: 0.7, opts: { w: 18, d: 12 } }, { kind: 'turret', at: [16, 14], yaw: 2, opts: { color: '#8a7a64' } }, { kind: 'aat', at: [-20, 8], yaw: 1.2 }, { kind: 'crates', at: [10, -14] }] },
      { id: 'rim', name: 'The windward rim', at: [80, -320], r: 40, about: 'The edge of the plateau, where the wind comes off the plains below and the rock is cut into fins.', things: grove(41, 9, 6, 36, ['needle'], [0.5, 0.9]).map((t) => ({ ...t, opts: { color: '#a48c66', foot: '#927c5a' } })) },
    ],
    flora: { biome: 'dry', game: 'badlands', tint: { Rocks: { recolour: '#a89c88' } } },
    things: [{ kind: 'crates', at: [-12, 8] }, { kind: 'barrel', at: [-9, 11], yaw: 0.4 }],
    life: [
      { kind: 'obiwan', id: 'kenobi', at: [224, 14], still: true, face: 2.6, name: 'Obi-Wan Kenobi', named: true, quest: 'grievous', says: ['Hello there.', 'The general’s on the tenth level. I’ll need the droids kept busy.'] },
      { kind: 'villager', id: 'medon', at: [280, 12], still: true, face: 3.2, name: 'Tion Medon', named: true, quest: 'command', says: ['We are not at war here. The droids came, and we were made to keep them.', 'Ten thousand of them, at least.'] },
      { kind: 'villager', n: 4, at: [-190, 150], spread: 14, roam: 10, speed: 0.8, name: 'Pau’an keeper', says: ['Boga is the fastest of them. She was taken by a Jedi, they say.', 'Keep to the rock. The wind will have you off the rim.'] },
      { kind: 'villager', id: 'keeper', at: [-180, 138], still: true, face: 0.6, name: 'The keeper of the pens', quest: 'clutch', says: ['A varactyl lays where the wind is. We fetch the eggs in before it takes them.', 'Slowly near the young ones. They kick.'] },
      { kind: 'varactyl', n: 3, at: [-200, 160], spread: 18, roam: 22, speed: 1.6, r: 1.6 },
      { kind: 'battledroid', n: 4, at: [-136, -250], spread: 10, roam: 8, speed: 1, name: 'B1 battle droid', says: ['Roger, roger.'] },
    ],
    quests: [
      // (the duel is on the sinkhole's floor west of the bridge, and Grievous's leash keeps him there: a figure under a deck stands on the deck, actors.js)
      { id: 'grievous', name: 'The tenth level', giver: 'kenobi', intro: [['Obi-Wan Kenobi', 'Grievous is here, down on the tenth level. Clear the droids off the pads round the rim, and we’ll go down to him.']], steps: [{ type: 'reach', at: [338, 156], r: 22, text: 'Get to the landing pads on the sinkhole’s rim' }, { type: 'shoot', tag: 'paudroids', n: 7, text: 'Clear the droids off the landing pads', spawn: [droids('paudroids', 5, [346, 168]), droids('paudroids', 2, [352, 158], 'superdroid')] }, { type: 'reach', at: [220, 110], r: 16, text: 'Go down into the sinkhole, to the tenth level', lines: [['General Grievous', 'Kenobi’s errand runner. You are a bold one.']] }, { type: 'shoot', tag: 'grievous', n: 1, text: 'Face General Grievous', respawn: [338, 156], spawn: { kind: 'grievous', at: [214, 100], hp: 8, leash: 24, roam: 3, tag: 'grievous', name: 'General Grievous', hostile: blade('#6ab4ff') } }], done: [['Obi-Wan Kenobi', 'So uncivilised. Thank you.']] },
      { id: 'command', name: 'The droids’ guns', giver: 'medon', intro: [['Tion Medon', 'Their command post on the plateau has guns on our road. Silence it and the city can breathe.']], steps: [{ type: 'shoot', tag: 'postdroids', at: [-160, -230], n: 6, text: 'Take the Separatist command post', spawn: droids('postdroids', 6, [-138, -246]) }, { type: 'use', id: 'guns', at: [-160, -230], r: 8, prompt: 'Shut the guns down', text: 'Shut the post’s guns down', end: [{ sound: 'crash' }, { shake: 0.5 }] }], done: [['Tion Medon', 'Utapau thanks you. Quietly, as we do everything.']] },
      { id: 'clutch', name: 'The clutch on the rim', giver: 'keeper', intro: [['The keeper of the pens', 'One of the herd laid out on the windward rim, among the rock fins. Three eggs. Bring them in before the wind has them over the edge.']], steps: [{ type: 'collect', item: 'egg', n: 3, spots: [[66, -302], [98, -326], [58, -338]], text: 'Find the varactyl eggs among the fins on the windward rim' }, { type: 'talk', actor: 'keeper', text: 'Bring the eggs back to the pens' }], done: [['The keeper of the pens', 'All three, and warm. She will know you now. That is worth more than you think.']] },
    ],
    flyovers: [{ kind: 'gunship', n: 1, metres: 18, alt: 120, speed: 70, every: 70 }, { kind: 'vulture', n: 2, metres: 7, alt: 140, speed: 120, every: 80 }],
  },

  mygeeto: {
    place: 'The crystal cities of Mygeeto',
    line: 'Ice, wind and the Muuns’ towers of crystal, the banking clan’s vaults under them, and a war on the bridges between.',
    sky: sky('#5a6c8a', '#c8d4e2', '#f0f4ff', { hazeColor: '#d4dcea', clouds: { cover: 0.75, color: '#e4eaf2', shade: '#8a96a8', scale: 0.5, speed: 0.01 } }),
    fog: { color: '#c2ccd8', density: 0.0024 },
    light: { sun: 1.9, sky: '#b4c2d6', ground: '#c8d2e0', ambient: 0.95 },
    ground: { detail: 'snow', detailLook: { color: 0.5, normal: 0.6 }, seed: 72, wind: 0.9, layers: [{ type: 'swell', scale: 380, height: 8 }, { type: 'ridges', scale: 220, height: 14, wind: 0.9 }, { type: 'dunes', scale: 30, height: 1.2, wind: 0.9 }, { type: 'mountains', from: 600, to: 2600, height: 520, scale: 1000 }], palette: palette('#dfe6ef', '#f2f6fb', '#6c7a90', '#b8c6da', { sparkle: 0.6, mark: '#9aaac0' }) },
    weather: [{ kind: 'snow', count: 900 }],
    land: { at: [0, 0], yaw: 2.4 },
    places: [
      { id: 'towers', name: 'The crystal towers', at: [260, -80], r: 80, flat: { r: 64 }, city: { plan: 'grid', r: 180, street: 10, block: 44, plaza: 46, kit: ['mygeetoblock'], clutter: { kinds: ['crates'], n: 1 }, crowd: { kinds: ['villager'], n: 8, name: 'Banker', says: ['Keep your gloves on. The cold takes fingers.', 'The banks still count, war or no war.'] }, traffic: { kind: 'airspeeder', n: 3, y: 30 } }, about: 'The Muuns’ city: towers of the planet’s own crystal, grown up out of the ice, and glowing from inside where the power still runs.', things: [{ kind: 'mygeetotower', at: [0, 0], yaw: 0.3 }, { kind: 'mygeetotower', at: [50, 34], yaw: 1.4, scale: 0.8 }, { kind: 'mygeetotower', at: [-44, 40], yaw: 2.2, scale: 0.66 }, ...grove(72, 14, 40, 70, ['glassshard'], [1.4, 3.2])] },
      { id: 'bridge', name: 'The broken bridge', at: [-60, -260], r: 50, flat: { r: 72 }, pits: [{ at: [0, 0], ...CHASM }, { at: [10, -20], ...CHASM, r: 24 }, { at: [-10, 20], ...CHASM, r: 24 }], about: 'Where Ki-Adi-Mundi led the Galactic Marines across, and where his own men turned their guns on him.', things: [{ kind: 'skybridge', at: [0, 0], yaw: 1.1, y: CHASM.depth, opts: { len: 80, w: 7 } }, { kind: 'barricade', at: [42, 6], yaw: 1.1, opts: { len: 12 } }, { kind: 'barricade', at: [-42, -6], yaw: 1.1, opts: { len: 10 } }, { kind: 'atte', at: [56, 44], yaw: 4.1 }, { kind: 'crates', at: [50, 14], opts: { color: '#6a7488' } }] },
      { id: 'vaults', name: 'The banking clan’s vaults', at: VAULT.place, r: 44, flat: { r: 36 }, about: 'The InterGalactic Banking Clan kept the Separatists’ money here, behind doors the clones were sent to open.', things: [{ kind: 'mygeetoblock', at: VAULT.at, yaw: VAULT.yaw, scale: VAULT.scale }, { kind: 'lamp', at: [14, 14], opts: { light: '#bfe0ff' } }, ...grove(73, 8, 24, 40, ['glassshard'], [1.2, 2.4])] },
      { id: 'crags', name: 'The ice crags', at: [120, 300], r: 30, about: 'Shards of crystal as tall as a gunship, half buried in the ice. The wind sings through them.', things: grove(74, 12, 6, 30, ['glassshard'], [1.6, 3.6]) },
    ],
    scatter: [{ kind: 'glassshard', n: 140, within: [30, 620], scale: [0.8, 2.6], sink: 0.4, solid: 0.4 }, { kind: 'snowrock', n: 90, within: [20, 560], scale: [0.6, 2], sink: 0.4 }, { kind: 'iceblock', n: 24, at: [120, 300], within: [8, 70], scale: [1.4, 3], sink: 0.5 }, { kind: 'iceblock', n: 10, at: [-250, 120], within: [30, 60], scale: [1.2, 2.4], sink: 0.5 }],
    // (no rocks of the biome's: its outcrops are the game's forest boulders, moss and all, and the world scatters its own snow rock and crystal)
    flora: { biome: 'tundra', density: 0 },
    things: [{ kind: 'crates', at: [10, -12], opts: { color: '#6a7488' } }],
    life: [
      { kind: 'clone', id: 'bacara', at: [-16, -232], still: true, face: 4.2, name: 'Commander Bacara', named: true, quest: 'bridge', says: ['Galactic Marines, hold this line.', 'The bridge is ours by nightfall, General.'] },
      { kind: 'clone', n: 5, at: [-6, -222], spread: 10, roam: 6, speed: 1, name: 'Galactic Marine', says: ['Cold enough for you?', 'Droids on the far side. Keep your head down.'] },
      { kind: 'clone', id: 'vaultsgt', at: [-234, 134], still: true, face: 4, name: 'A clone sergeant', quest: 'vaults', says: ['The doors are tougher than the droids.'] },
    ],
    quests: [
      { id: 'bridge', name: 'Hold the bridge', giver: 'bacara', intro: [['Commander Bacara', 'The droids are coming over the bridge. Hold it till the walkers are across.']], steps: [{ type: 'reach', at: [-60, -260], r: 8, text: 'Get out onto the bridge' }, { type: 'shoot', tag: 'bridgedroids', n: 8, text: 'Hold the bridge against the droids', time: 150, spawn: [{ ...droids('bridgedroids', 6, [-108, -284]), spread: 8 }, { ...droids('bridgedroids', 2, [-100, -278], 'superdroid'), spread: 4 }] }], done: [['Commander Bacara', 'The bridge holds. Good work.']] },
      { id: 'vaults', name: 'The vaults', giver: 'vaultsgt', intro: [['A clone sergeant', 'Three charge packs to blow the vault doors. They’re out in the crags where the gunship dropped them.']], steps: [{ type: 'collect', item: 'charge', n: 3, spots: [[110, 290], [138, 316], [96, 322]], text: 'Find the charge packs in the crags' }, { type: 'use', id: 'doors', at: VAULT_DOOR, r: 5, prompt: 'Set the charges', text: 'Blow the vault doors', end: [{ shake: 1 }, { sound: 'crash' }] }, { type: 'enter', zone: 'vault', text: 'Go into the vault' }, { type: 'shoot', zone: 'vault', tag: 'vaultdroids', n: 3, text: 'Clear the vault’s guards', spawn: { ...droids('vaultdroids', 3, [0, -8]), spread: 2, roam: 2 } }, { type: 'use', zone: 'vault', id: 'ledger', at: [0, -21], r: 3.5, prompt: 'Wipe the ledgers', text: 'Wipe the Separatists’ accounts at the terminal' }], done: [['A clone sergeant', 'That’s the Separatists’ money gone. Good.']] },
    ],
    rides: [{ kind: 'speederbike', at: [4, -236], yaw: 2.2 }, { kind: 'speederbike', at: [8, -230], yaw: 2.4 }],
    // (the vault you blow your way into: the Citadel's hall of racks, the Banking Clan's ledgers in them)
    zones: [
      {
        id: 'vault',
        name: 'The banking clan’s vault',
        door: { at: VAULT_DOOR, r: 3.5, prompt: 'Go into the vault' },
        back: VAULT_BACK,
        inside: { build: 'datavault', spawn: [0, 21.5], yaw: Math.PI, exit: { at: [0, 24.6], r: 2.2 }, bounds: [8, 26, 14], light: { sky: '#5a7aa8', ground: '#1a2636', ambient: 0.85, fog: '#0a121c', density: 0.012 }, lamps: [[0, 12, 0, '#a8d0ff', 30, 40], [0, 8, -18, '#8ab8ff', 20, 24], [0, 8, 16, '#8ab8ff', 16, 24]] },
      },
    ],
    flyovers: [{ kind: 'gunship', n: 2, metres: 18, alt: 140, speed: 60, every: 60 }],
  },

  saleucami: {
    place: 'The fungal plains of Saleucami',
    line: 'A dry world dotted with the giant fungus that grows where nothing else will, and the clones’ speeder bikes out among it.',
    sky: sky('#8aa6c2', '#e2d2b6', '#fff2d6', { clouds: { cover: 0.25, color: '#f6efe2', shade: '#a89c88', scale: 0.7, speed: 0.006 } }),
    fog: { color: '#d4c6a8', density: 0.001 },
    light: { sun: 2.6, sky: '#c0ccd8', ground: '#a29068', ambient: 0.8 },
    ground: { detail: 'sand', detailLook: { color: 0.7, normal: 0.7, metres: 6 }, seed: 73, wind: 0.6, layers: [{ type: 'swell', scale: 480, height: 8 }, { type: 'hills', scale: 160, height: 6 }, { type: 'dunes', scale: 54, height: 3, wind: 0.6 }, { type: 'mountains', from: 700, to: 3000, height: 300, scale: 1300 }], palette: palette('#b8a07a', '#cfbb94', '#8a7458', '#9c8a5e', { mark: '#7a6648' }) },
    weather: [{ kind: 'sand', count: 260 }],
    land: { at: [0, 0], yaw: 1.4 },
    places: [
      { id: 'grove', name: 'The fungus grove', at: [220, 160], r: 30, about: 'A clearing where the fungus grows thickest: domes and stalks taller than a house, in every colour the desert lacks. Stass Allie was riding through it when the order came.', },
      { id: 'crater', name: 'The crater city', at: [-200, -170], r: 60, flat: { r: 48 }, city: { plan: 'rings', r: 110, street: 8, block: 30, plaza: 20, kit: ['lawquanefarm'], clutter: { kinds: ['crates', 'barrels'], n: 1 }, crowd: { kinds: ['villager'], n: 8, name: 'Saleucami farmer', says: ['Good soil in the crater. The droids leave us alone, mostly.', 'Water’s in the wells, if you need it.'] } }, about: 'Saleucami’s towns are built in old craters, out of the wind: domed houses round a well.', things: [{ kind: 'stall', at: [0, 8] }, { kind: 'vaporator', at: [-6, -4] }, { kind: 'vaporator', at: [9, -7] }, { kind: 'barrels', at: [-10, 6] }] },
      { id: 'scouts', name: 'The scouts’ camp', at: [-160, 220], r: 36, flat: { r: 28 }, about: 'Clone scouts camped with their bikes, out on the plain where the Separatists’ last droids hide.', things: [{ kind: 'tent', at: [0, 0], opts: { r: 3.4, h: 3, sides: 6, color: '#5a5e48' } }, { kind: 'speederbike', at: [8, 6], yaw: 1 }, { kind: 'speederbike', at: [10, -4], yaw: 1.4 }, { kind: 'crates', at: [-8, 4] }] },
    ],
    scatter: [...FUNGI.map(([cap, n], i) => ({ kind: 'fungus', n, at: [220, 160], within: [9 + i * 2, 90], scale: [8, 17], solid: 0.16, opts: { seed: 10 + i, color: '#d8ccb0', cap } })), ...FUNGI.map(([cap, , far], i) => ({ kind: 'fungus', n: far, within: [40 + i * 6, 600], scale: [4, 10], solid: 0.16, opts: { seed: 20 + i, color: '#d0c4a6', cap } })), { kind: 'rock', model: NATURE.mudrock, n: 70, within: [20, 560], scale: [0.8, 2.6], opts: { color: '#8a7458' } }, { kind: 'stones', model: NATURE.canyon, n: 90, within: [8, 360], scale: [0.5, 1.2], solid: false, opts: { color: '#8a7458' } }],
    flora: { biome: 'dry', tint: { Rocks: { recolour: '#9a8262' } } },
    things: [{ kind: 'barrel', at: [12, 10] }],
    rides: [{ kind: 'speederbike', at: [14, -8], yaw: 1.6 }],
    life: [
      { kind: 'clone', id: 'scout', at: [-150, 214], still: true, face: 2.2, name: 'A clone scout', quest: 'patrol', says: ['Droids out past the grove. We ride at dawn.', 'Mind the fungus. It’s harder than it looks.'] },
      { kind: 'clone', n: 2, at: [-160, 220], spread: 8, roam: 6, speed: 1, name: 'Clone scout', says: ['Bikes are fuelled.'] },
      { kind: 'villager', id: 'grower', at: [-176, -138], still: true, face: 0.8, name: 'A fungus grower', quest: 'harvest', says: ['The red caps for eating, the green for the fever. The purple you leave alone.', 'They grow back in a season. Everything here does, given water.'] },
      { kind: 'villager', n: 4, at: [-200, -170], spread: 18, roam: 12, speed: 0.8, name: 'Saleucami farmer', says: ['The clones are polite enough. It’s the droids I don’t trust.', 'The fungus is good eating, if you know which.'] },
    ],
    quests: [
      { id: 'patrol', name: 'The patrol', giver: 'scout', intro: [['A clone scout', 'Take a bike through the grove and flush out the droids hiding in it.']], steps: [{ type: 'ride', kind: 'speederbike', text: 'Get on a speeder bike' }, { type: 'race', ride: 'speederbike', gates: [[-100, 170], [0, 160], [120, 190], [200, 160], [250, 120]], r: 14, time: 50, text: 'Ride through the fungus grove' }, { type: 'shoot', tag: 'grovedroids', at: [230, 160], n: 5, text: 'Flush out the droids', spawn: droids('grovedroids', 5, [236, 150]) }], done: [['A clone scout', 'Clear. Good riding.']] },
      { id: 'harvest', name: 'The harvest', giver: 'grower', intro: [['A fungus grower', 'The grove’s ripe and I’ve no legs for the ride. Four caps, cut low on the stalk, from under the big ones.']], steps: [{ type: 'collect', item: 'cap', n: 4, spots: [[204, 150], [232, 174], [240, 146], [214, 182]], text: 'Cut four caps in the fungus grove' }, { type: 'talk', actor: 'grower', text: 'Bring the harvest back to the crater city' }], done: [['A fungus grower', 'Cut clean, too. There’s supper in the crater tonight, and you’re asked.']] },
    ],
    flyovers: [{ kind: 'gunship', n: 1, metres: 18, alt: 110, speed: 60, every: 90 }],
  },

  catoneimoidia: {
    place: 'The bridge cities of Cato Neimoidia',
    line: 'Cities slung between great arches of rock over misted valleys: the Trade Federation’s richest world, and its most guarded.',
    sky: sky('#7c90a8', '#d2d8dc', '#fff4e0', { hazeColor: '#c8d0d4', clouds: { cover: 0.55, color: '#eef0f0', shade: '#98a0a8', scale: 0.5, speed: 0.005 } }),
    fog: { color: '#b8c2c8', density: 0.0026 },
    light: { sun: 2.2, sky: '#b8c4d0', ground: '#6a7258', ambient: 0.85 },
    ground: { detail: 'grass', detailLook: { color: 0.7, normal: 0.6 }, seed: 74, layers: [{ type: 'swell', scale: 300, height: 10 }, { type: 'ridges', scale: 180, height: 24 }, { type: 'channels', scale: 420, depth: 18, width: 0.08 }, { type: 'mountains', from: 600, to: 2600, height: 480, scale: 900 }], palette: palette('#5a6a46', '#6e7c52', '#5c5852', '#7c7a5e', { mark: '#4a5238' }) },
    weather: [],
    land: { at: [0, 0], yaw: 3 },
    places: [
      { id: 'bridgecity', name: 'The bridge city', at: [240, 60], r: 80, flat: { r: 56 }, city: { plan: 'rings', r: 190, street: 10, block: 34, plaza: 92, kit: [{ kind: 'catohab', scale: [1.1, 1.3] }], clutter: { kinds: ['crates'], n: 1 }, crowd: { kinds: ['villager'], n: 10, name: 'Neimoidian', says: ['The Viceroy’s guests are not to be disturbed.', 'Toll for the bridge, if you please.'] }, traffic: { kind: 'airspeeder', n: 3, y: 22 } }, about: 'A Neimoidian city hung from an arch of rock: halls and hangars on the span, and nothing under them but mist.', things: [{ kind: 'catobridge', at: [0, -16], yaw: 0.2, solid: false }, ...ARCH_LEGS.map((at) => ({ kind: 'crates', at, y: -40, solid: { r: 15 } }))] },
      { id: 'crash', name: 'Plo Koon’s crash', at: [-180, -200], r: 40, about: 'Where the Jedi Master’s starfighter came down, shot out of the sky by his own wingmen when Order 66 came.', things: [{ kind: 'downed', at: [0, 0], yaw: 0.8, opts: { ship: 'delta7', metres: 8 } }, { kind: 'wrecksmoke', at: [2, 0], opts: { h: 18 } }] },
      { id: 'palace', name: 'The viceroy’s palace', at: [-220, 170], r: 60, flat: { r: 76 }, about: 'Nute Gunray’s seat on his homeworld, its treasury under it: the Federation’s wealth, and its droids standing over it.', things: [{ kind: 'catopalace', at: [0, -30] }, { kind: 'plaza', at: [0, 34], opts: { w: 40, d: 24 } }, { kind: 'mtt', at: [46, 30], yaw: 2 }] },
    ],
    scatter: [{ kind: 'karst', n: 60, within: [60, 600], scale: [2, 5], solid: 0.6 }, { kind: 'jungletree', n: 80, within: [40, 600], scale: [0.8, 1.4] }],
    flora: { biome: 'temperate', trees: false, tint: { Rocks: { recolour: '#6a6658' } } },
    grass: { h: [0.3, 0.6], w: 0.05, root: '#3e4a2c', mid: '#5a6a3c', tip: '#8a9a5e', dry: '#8a8a5c', cover: 0.6, scale: 90, wind: 0.4 },
    things: [{ kind: 'crates', at: [-10, 10] }],
    life: [
      { kind: 'neimoidian', id: 'deputy', at: [252, 80], still: true, face: 3.4, name: 'A Neimoidian deputy viceroy', named: true, quest: 'treasury', says: ['The viceroy is away. Indefinitely, we hope.', 'Our droids are expensive. Please don’t break them.'] },
      { kind: 'neimoidian', id: 'tollman', at: [216, 92], still: true, face: 2.4, name: 'The bridge’s toll keeper', quest: 'courier', says: ['Toll for the bridge. Toll for the air over it, too.', 'The speeder is the Federation’s. Scratch it and the toll goes up.'] },
      { kind: 'neimoidian', n: 3, at: [240, 60], spread: 20, roam: 12, speed: 0.7, name: 'Neimoidian clerk', says: ['Everything here has a price.'] },
      { kind: 'battledroid', n: 4, at: [-222, 198], spread: 10, roam: 8, speed: 1, name: 'B1 battle droid', says: ['Roger, roger.'] },
      { kind: 'clone', id: 'wolfpack', at: [-170, -186], still: true, face: 2, name: 'A Wolfpack trooper', quest: 'wolfpack', says: ['He was a good general. I don’t understand it either.'] },
    ],
    quests: [
      { id: 'wolfpack', name: 'The crash site', giver: 'wolfpack', intro: [['A Wolfpack trooper', 'The general’s fighter is down in the valley, and the droids are picking it over. Get there first.']], steps: [{ type: 'reach', at: [-180, -200], r: 30, text: 'Get to the crash site' }, { type: 'shoot', tag: 'crashdroids', n: 5, text: 'Drive the droids off the wreck', spawn: droids('crashdroids', 5, [-170, -214]) }], done: [['A Wolfpack trooper', 'Thank you. Leave him be now.']] },
      { id: 'treasury', name: 'The treasury', giver: 'deputy', intro: [['A Neimoidian deputy viceroy', 'The palace droids have gone wrong. Shut down the control signal in their carrier before they shoot the treasury.']], steps: [{ type: 'shoot', tag: 'palacedroids', at: [-220, 170], n: 6, text: 'Stop the palace droids', spawn: { ...droids('palacedroids', 6, [-214, 196]), spread: 10 } }, { type: 'use', id: 'control', at: [-194, 200], r: 6, prompt: 'Shut the carrier’s control signal down', text: 'Shut down the control signal in the droids’ carrier' }], done: [['A Neimoidian deputy viceroy', 'Excellent. Your fee will be paid in full. Eventually.']] },
      { id: 'courier', name: 'The viceroy’s tolls', giver: 'tollman', intro: [['The bridge’s toll keeper', 'The day’s tolls go to the palace by air, over the valley. My pilot is a droid, and the droids have gone wrong. You fly it.']], steps: [{ type: 'ride', kind: 'airspeeder', text: 'Take the toll keeper’s airspeeder' }, { type: 'race', ride: 'airspeeder', gates: [[150, 110], [50, 150], [-50, 200], [-140, 230], [-204, 214]], r: 16, time: 60, text: 'Fly the tolls over the valley to the palace' }], done: [['The bridge’s toll keeper', '(Over the comm.) Counted, and all there. How disappointing. I mean: well flown.']] },
    ],
    rides: [{ kind: 'airspeeder', at: [208, 100], yaw: 4.2 }],
    flyovers: [{ kind: 'vulture', n: 2, metres: 7, alt: 160, speed: 120, every: 70 }, { kind: 'federation', n: 1, metres: 60, alt: 300, speed: 30, every: 120 }],
  },

  polismassa: {
    place: 'The asteroid of Polis Massa',
    line: 'A rock with no air, a medical station dug into it, and the stars all round, hard and close.',
    sky: { zenith: '#020308', horizon: '#0c0e16', haze: 0.2, hazeColor: '#141824', below: '#16161c', suns: [{ az: 2.2, el: 0.5, color: '#f4f0e6', size: 0.012, glow: 0.4 }], clouds: null, stars: 1, bodies: [{ az: 0.9, el: 0.35, size: 0.16, color: '#5a5048', color2: '#3a342e', bands: 0, lit: 0.6 }] },
    fog: { color: '#0e1018', density: 0.0004 },
    light: { sun: 3, sky: '#3a4050', ground: '#4a4440', ambient: 0.5 },
    ground: { detail: 'gravel', detailLook: { color: 0.6, normal: 0.9 }, seed: 75, layers: [{ type: 'swell', scale: 260, height: 8 }, { type: 'ridges', scale: 90, height: 3 }, { type: 'mountains', from: 500, to: 1800, height: 260, scale: 700 }], pits: [{ at: [-150, 190], r: 40, depth: 9, cone: true }, { at: [210, -200], r: 30, depth: 7, cone: true }, { at: [60, 300], r: 22, depth: 5, cone: true }], palette: palette('#6a625a', '#7e766c', '#3e3a36', '#5a524a', { mark: '#2e2a26' }) },
    weather: [],
    land: { at: [0, 0], yaw: 1 },
    places: [
      { id: 'station', name: 'The medical station', at: [230, 60], r: 60, flat: { r: 50 }, about: 'Where Padmé Amidala gave birth to the twins, and died. A white hall under the rock, and a hangar for the ships that came in secret.', things: [{ kind: 'massabase', at: [14, 18], yaw: 1.2 }, { kind: 'mpad', at: [-30, -22], opts: { r: 14 } }, { kind: 'lamp', at: [20, -16] }] },
      { id: 'dig', name: 'The excavation', at: [-160, -170], r: 46, flat: { r: 34 }, pits: [{ at: [-18, 8], r: 7, depth: 1.7 }, { at: [-6, -20], r: 6, depth: 1.4 }, { at: [18, 22], r: 5, depth: 1.2 }], about: 'The Polis Massans came to dig for the remains of their own lost homeworld: trenches, lamps and the finds laid out on tables.', things: [{ kind: 'tent', at: [0, 0], opts: { r: 4, h: 3, sides: 4, color: '#8a8478' } }, { kind: 'lamp', at: [8, 6] }, { kind: 'lamp', at: [-8, -6] }, { kind: 'crates', at: [10, -8] }, { kind: 'lamp', at: [-10, 14] }, { kind: 'longcrate', at: [-8, 2], yaw: 0.5 }, { kind: 'longcrate', at: [2, -12], yaw: 2 }, { kind: 'welderrack', at: [12, 4], yaw: 1 }, { kind: 'gonk', at: [-4, 8] }] },
      { id: 'crater', name: 'The great crater', at: [-150, 190], r: 50, about: 'Struck when the asteroid broke off its world. Nothing has moved in it since but the station’s survey droids.' },
      { id: 'beacon', name: 'The north crater', at: [60, 300], r: 30, about: 'A smaller strike, and on its rim the beacon that brings ships in to a rock with no air and no lights.', things: [{ kind: 'lamp', at: [24, 12], opts: { h: 6, light: '#ff5a4a' } }, { kind: 'crates', at: [28, 8], opts: { color: '#d8d4cc' } }] },
    ],
    scatter: [{ kind: 'rock', model: NATURE.rock, n: 120, within: [12, 600], scale: [0.5, 2.4], opts: { color: '#5a524a', sharp: 0.7 } }, { kind: 'stones', model: NATURE.stone, n: 80, within: [8, 300], scale: [0.6, 1.4], solid: false, opts: { color: '#6a625a' } }],
    flora: { biome: 'tundra', tint: { Rocks: { recolour: '#6a625a' } } },
    things: [{ kind: 'crates', at: [12, -10], opts: { color: '#d8d4cc' } }],
    life: [
      { kind: 'droid', id: 'meddroid', at: [214, 44], still: true, face: 2, name: 'A medical droid', named: true, quest: 'supplies', says: ['The patient has lost the will to live.', 'Supplies are short. They always are, out here.'] },
      { kind: 'droid', id: 'surveyor', at: [190, 26], still: true, face: 5, name: 'A survey droid', quest: 'beacon', says: ['(It plays back a recording: a beacon’s tone, then static, then nothing.)'] },
      { kind: 'villager', id: 'digger', at: [-150, -160], still: true, face: 4, name: 'A Polis Massan archaeologist', quest: 'finds', says: ['(She signs, slowly: they are looking for where they came from.)'] },
      { kind: 'villager', n: 3, at: [-160, -170], spread: 12, roam: 8, speed: 0.6, name: 'Polis Massan', says: ['(A slow, careful sign of welcome.)'] },
    ],
    quests: [
      { id: 'supplies', name: 'Supplies', giver: 'meddroid', intro: [['A medical droid', 'The supply drop missed the station. Three canisters, out by the great crater.']], steps: [{ type: 'collect', item: 'canister', n: 3, spots: [[-130, 170], [-170, 214], [-120, 214]], text: 'Collect the supply canisters by the crater' }, { type: 'talk', actor: 'meddroid', text: 'Bring them back to the station' }], done: [['A medical droid', 'Thank you. We will need them.']] },
      { id: 'finds', name: 'What was lost', giver: 'digger', intro: [[null, '(The archaeologist points at the far crater, then at her tools.)']], steps: [{ type: 'reach', at: [210, -200], r: 24, text: 'Search the small crater east of the dig' }, { type: 'use', id: 'find', at: [210, -200], r: 8, prompt: 'Dig', text: 'Dig out what the survey found', end: [{ say: [[null, '(A fragment of carved stone. Someone lived here, once, when this rock was a world.)']] }] }], done: [[null, '(She holds the stone a long time.)']] },
      { id: 'beacon', name: 'The dark beacon', giver: 'surveyor', intro: [[null, '(The survey droid shows you the north crater, and the landing beacon on its rim that went dark an hour ago. Somebody is out there with it.)']], steps: [{ type: 'reach', at: [60, 300], r: 26, text: 'Get out to the north crater' }, { type: 'shoot', tag: 'strippers', n: 4, text: 'Drive the pirates off the beacon', spawn: { kind: 'aqualish', n: 4, at: [72, 312], spread: 8, roam: 5, hp: 2, tag: 'strippers', hostile: hostile(40, 2.3, 7) } }, { type: 'use', id: 'beacon', at: [84, 312], r: 6, prompt: 'Relight the beacon', text: 'Relight the landing beacon', end: [{ sound: 'crash' }] }], done: [[null, '(The droid’s lamp goes from red to white. Ships can find the station again.)']] },
    ],
    flyovers: [{ kind: 'shuttle', n: 1, metres: 20, alt: 120, speed: 50, every: 120 }],
  },

  malastare: {
    place: 'The grasslands of Malastare',
    line: 'Low hills of grass, the Dugs’ fuel works smoking on the skyline, and a podrace course cut through all of it.',
    sky: sky('#7ea2c6', '#dcdcc4', '#fff4dc', { clouds: { cover: 0.4, color: '#f6f6ee', shade: '#a6aa9a', scale: 0.6, speed: 0.006 } }),
    fog: { color: '#cad0bc', density: 0.0011 },
    light: { sun: 2.7, sky: '#bcccd8', ground: '#7a8250', ambient: 0.8 },
    ground: { detail: 'grass', detailLook: { color: 0.7, normal: 0.6 }, seed: 76, layers: [{ type: 'swell', scale: 420, height: 10 }, { type: 'hills', scale: 150, height: 12 }, { type: 'mountains', from: 700, to: 3000, height: 280, scale: 1300 }], palette: palette('#6e7c44', '#869454', '#6a6656', '#8a8a54', { mark: '#4e5832' }) },
    grass: { h: [0.4, 0.8], w: 0.06, root: '#4a5428', mid: '#7a8a44', tip: '#b4b870', dry: '#a8a062', cover: 0.85, scale: 110, wind: 0.7 },
    weather: [],
    land: { at: [0, 0], yaw: 0.2 },
    places: [
      { id: 'course', name: 'The podrace course', at: [220, -120], r: 70, flat: { r: 56 }, about: 'The Malastare 100: grandstands on the hill, the start grid below, and a course that eats engines.', things: [{ kind: 'stall', at: [-20, -30] }, { kind: 'stall', at: [0, -34] }, { kind: 'stall', at: [20, -30] }, { kind: 'mosarch', at: [-9, 26] }, { kind: 'mosarch', at: [9, 26] }, { kind: 'podracer', at: [-10, 4], yaw: 1.6 }, { kind: 'podracer', at: [10, 4], yaw: 1.6 }, { kind: 'podracer', at: [-10, -12], yaw: 1.6 }, { kind: 'podracer', at: [10, -12], yaw: 1.6 }, { kind: 'barrels', at: [24, -6] }] },
      { id: 'works', name: 'The fuel works', at: [-240, -120], r: 56, flat: { r: 46 }, about: 'Malastare’s fuel, pumped out of the ground and sold to half the Republic. The Dugs run it, and run it hard.', things: [{ kind: 'malastareworks', at: [-28, 0], yaw: 0.5, scale: 0.8 }, { kind: 'barrels', at: [24, 16] }] },
      { id: 'village', name: 'The Dug village', at: [-120, 240], r: 46, flat: { r: 38 }, about: 'Round huts on the hillside, a market and a well. The Dugs walk on their hands and argue with them too.', things: [...ring(5, 18, 0.2).map(([x, z, yaw]) => ({ kind: 'adobe', at: [x, z], yaw, opts: { r: 4 } })), { kind: 'stall', at: [0, 0] }, { kind: 'fire', at: [6, -6] }] },
      { id: 'palace', name: 'The Imperial palace', at: [280, 180], r: 60, flat: { r: 50 }, about: 'Where the Dug Council rules Malastare: black spires round one needle, lit amber at their foot, over the plain the Republic fought for.', things: [{ kind: 'dugpalace', at: [0, 0], yaw: 4.1 }] },
    ],
    flora: { biome: 'plains', trees: false },
    things: [{ kind: 'crates', at: [-10, 12] }, { kind: 'barrel', at: [-12, 14] }],
    rides: [{ kind: 'speederbike', at: [12, 8], yaw: -0.6 }],
    life: [
      { kind: 'villager', id: 'starter', at: [214, -150], still: true, face: 2.8, name: 'The race starter', named: true, quest: 'malastare100', says: ['The Malastare 100! Fastest course in the Mid Rim, and the shortest careers.'] },
      { kind: 'villager', n: 5, at: [220, -120], spread: 30, roam: 14, speed: 1, name: 'Race fan', says: ['Sebulba’s won it three years running. Nobody knows how. Everybody knows how.'] },
      { kind: 'villager', n: 4, at: [-120, 240], spread: 16, roam: 10, speed: 0.8, name: 'Dug', says: ['Outlander. Hmph.', 'The works pay well. The works also explode.'] },
      { kind: 'villager', id: 'foreman', at: [-226, -140], still: true, face: 1.4, name: 'The works foreman', quest: 'leak', says: ['Something in the pipes. Something big.'] },
    ],
    quests: [
      { id: 'malastare100', name: 'The Malastare 100', giver: 'starter', intro: [['The race starter', 'No pod? Then a bike. Round the gates and back, faster than the last fool.']], steps: [{ type: 'ride', kind: 'speederbike', text: 'Get on a speeder bike' }, { type: 'race', ride: 'speederbike', gates: [[100, -60], [20, 80], [-120, 180], [-200, 60], [-140, -100], [60, -160], [200, -120]], r: 14, time: 75, text: 'Run the course' }], done: [['The race starter', 'Not bad. Not Sebulba, but not bad.']] },
      { id: 'leak', name: 'Something in the pipes', giver: 'foreman', intro: [['The works foreman', 'Pirates tapped our lines. They’re in the works now, filling their tanks. Get them out.']], steps: [{ type: 'shoot', tag: 'pirates', at: [-240, -120], n: 6, text: 'Drive the pirates out of the fuel works', spawn: { kind: 'aqualish', n: 6, at: [-232, -110], spread: 14, roam: 6, hp: 2, tag: 'pirates', hostile: hostile(40, 2.3, 7) } }], done: [['The works foreman', 'Good. Now nobody light anything.']] },
    ],
    flyovers: [{ kind: 'freighter', n: 1, metres: 40, alt: 160, speed: 40, every: 100 }],
  },
};
