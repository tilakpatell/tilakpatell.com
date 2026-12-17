// What the kit’s materials are, as data: each a painted surface
// (./maps.js’s SURFACES) or a plain metal or plastic over the shared
// micro-roughness, with how it is laid and what it takes of its room (the
// floor’s mirror, the fine grain, how strongly it reads the room’s cube).
// One table for either renderer: ./library.js makes these for the classic
// renderer, and a twin for the node renderer, not written yet, is to read the
// same rows so the two cannot drift. The owner’s reference station’s (its kit.js’s makeLib), its numbers
// kept. Pure.
//
//   LOOKS: { [name]: look }
//     a look: { surface?, plain?, colour?, roughness?, metalness?, normal?, tile?, floor?, world?,
//               grain?, env?, coat?, cut?, glass? }
//       surface: the painted surface it wears, its colour, normal and occlusion-roughness-metal maps,
//         the material’s own roughness and metalness 1 so the map’s are the surface’s
//       scan: the scanned surface (./scanned.js) it wears where that set has come, `surface` until then;
//         wear: 'floor' | 'wall', the room’s wear on it, where it has a cause (./room.js)
//       plain: no surface; the shared micro-roughness (`micro`) on its roughness and a faint normal,
//         unless plain is 'bare' (rubber: nothing)
//       colour: over the surface’s own (a paint’s tint, a crate’s); roughness, metalness: a plain look’s,
//         or a factor on a surface’s map; normal: its normal map’s strength (1)
//       tile: metres a tile, where it is not the surface’s own
//       floor: it is walked on: it takes the floor’s mirror
//       world: laid by where it stands (./builder.js’s worldUV): a room’s walls and ceiling, seamless
//       grain: [scale, lean, rough]: the fine grain’s tiles a tile of the surface, how far it leans the
//         normal and how much it varies the roughness and colour; false for none (GRAIN_OF says the
//         rest)
//       env: how strongly it reads the room’s cube (1)
//       coat: [clearcoat, its roughness]; cut: its surface’s cut-out is its alpha (a grating’s slots,
//         real holes that light falls through); glass: its opacity (a pane, see-through, both sides)
//   PAINTS, CRATES: the tints by name; a paint’s look is LOOKS.pYellow …, a crate’s LOOKS.crateBlue …
//   The names are the reference’s own (its makeLib’s), so a room written for it reads the same materials.
//   ROOM_SETS: { [kind]: { wall, floor, ceil } }: the looks a room of a kind wears, by name
//   GRAIN_OF(look) → [scale, lean, rough] | null: the grain a look takes (its own, or by its tile and
//     whether it is a floor), none where it has no normal map
//   surfacesOf(names) → the painted surfaces those looks need, each once

const paint = (colour) => ({ surface: 'paint', colour });
const crate = (colour) => ({ surface: 'crate', colour });
const metal = (colour, roughness, metalness = 1) => ({ plain: true, colour, roughness, metalness, tile: 1 });
const plastic = (colour, roughness, extra = {}) => ({ plain: true, colour, roughness, metalness: 0, tile: 1, ...extra });

export const PAINTS = Object.freeze({ yellow: '#d9a516', orange: '#d2591b', red: '#a51f1c', white: '#d6d8da', blue: '#34506e', olive: '#5d6348', dark: '#2a2d31', sand: '#a89b7c', green: '#2c6e56' });
export const CRATES = Object.freeze({ blue: '#4a6583', sand: '#b3a584', olive: '#6c7354', orange: '#c8612a', grey: '#8c9198' });

const room = (wall, floor, ceilColour, over = {}) => ({
  wall: { surface: wall, world: true, ...over.wall },
  floor: { surface: floor, floor: true, ...over.floor },
  ceil: { surface: 'ceil', colour: ceilColour, world: true },
});
// (a room’s three, under `rm.<kind>.wall`, `rm.<kind>.floor` and `rm.<kind>.ceil`: the promenade, the four
// bays and the observation deck)
const SETS = {
  prom: room('fluted', 'terrazzo', '#b9b2a4'),
  bayA: room('molded', 'pcb', '#9aa08c'),
  bayB: room('slats', 'planks', '#b8a48c', { wall: { env: 1.7, grain: [8, 0.22, 0.1] } }),
  bayC: room('mesh', 'raised', '#8d96a3', { wall: { env: 1.5 } }),
  bayD: room('hexfelt', 'stud', '#9fa9b8', { wall: { grain: [10, 0.5, 0.1] }, floor: { grain: [8, 0.12, 0.05] } }),
  deck: room('carbon', 'stone', '#6a6660', { wall: { env: 1.6 } }),
};

export const LOOKS = Object.freeze({
  // the hangar’s structure
  deck: { surface: 'deck', normal: 1.1, floor: true },
  gloss: { surface: 'gloss', floor: true },
  wall: { surface: 'wall' },
  hull: { surface: 'hull' },
  hullLight: { surface: 'hull', colour: '#b9bec6' },
  brushed: { surface: 'brushed' },
  brushedDark: { surface: 'brushed', colour: '#3c4046' },
  panel: { surface: 'panel' },
  panelDark: { surface: 'panel', colour: '#4a4e56' },
  hazard: { surface: 'hazard' },
  grate: { surface: 'grate', cut: true },
  fabric: { surface: 'fabric' },
  fabricRed: { surface: 'fabric', colour: '#9a3a2c' },
  walnut: { surface: 'planks', colour: '#d9b38c', tile: 1.2 },
  // (the same three on scanned sets: a room names these to switch; deck, wall and walnut draw as they did)
  sDeck: { surface: 'deck', scan: 'sDeck', normal: 1.1, floor: true, wear: 'floor' },
  sWall: { surface: 'wall', scan: 'sWall', wear: 'wall' },
  sWalnut: { surface: 'planks', scan: 'sWalnut', colour: '#d9b38c', tile: 1.2 },
  ...Object.fromEntries(Object.entries(PAINTS).map(([k, c]) => [`p${k[0].toUpperCase()}${k.slice(1)}`, paint(c)])),
  ...Object.fromEntries(Object.entries(CRATES).map(([k, c]) => [`crate${k[0].toUpperCase()}${k.slice(1)}`, crate(c)])),
  // plain metals and plastics
  chrome: metal('#e8eaee', 0.14),
  steel: metal('#a9adb3', 0.42),
  gold: metal('#ffc35a', 0.2),
  copper: metal('#d98a5b', 0.34),
  brass: metal('#b08d57', 0.27),
  blackMetal: metal('#1c1d20', 0.5, 0.9),
  leather: plastic('#7c4526', 0.48, { normal: 0.6 }),
  rubber: { plain: 'bare', colour: '#0e0e10', roughness: 0.85, metalness: 0, tile: 1 },
  plasticDark: plastic('#17181b', 0.42),
  plasticGrey: plastic('#bab7af', 0.6),
  pcb: plastic('#0c3b2a', 0.38, { metalness: 0.1 }),
  blackGloss: plastic('#08090b', 0.3, { coat: [1, 0.06] }),
  redGloss: plastic('#8e1414', 0.4, { metalness: 0.1, coat: [1, 0.08] }),
  whiteGloss: plastic('#d9dbde', 0.4, { coat: [1, 0.1] }),
  glass: { plain: 'bare', colour: '#0b1118', roughness: 0.03, metalness: 0, glass: 0.24, env: 1.6, tile: 0 },
  // the hull, outside
  plating: { surface: 'plating', colour: '#d2d5da', metalness: 0.4 },
  platingDark: { surface: 'plating', colour: '#61656d', metalness: 0.5 },
  solar: { surface: 'solar', env: 1.4 },
  foil: { surface: 'foil', colour: '#c9a468' },
  // the rooms
  ...Object.fromEntries(Object.entries(SETS).flatMap(([kind, set]) => Object.entries(set).map(([part, look]) => [`rm.${kind}.${part}`, look]))),
});

export const ROOM_SETS = Object.freeze(Object.fromEntries(Object.keys(SETS).map((kind) => [kind, Object.freeze({ wall: `rm.${kind}.wall`, floor: `rm.${kind}.floor`, ceil: `rm.${kind}.ceil` })])));

// the tile a look is laid at: its own, its surface’s (the caller’s, from ./maps.js), else 1
export const tileOf = (look, surfaceTile = 1) => look.tile ?? (look.surface ? surfaceTile : 1);

export function GRAIN_OF(look, tile = 1) {
  if (look.grain === false || look.plain === 'bare') return null;
  if (look.grain) return look.grain;
  return [Math.max(3, tile * 4), look.floor ? 0.1 : 0.3, look.floor ? 0.05 : 0.12];
}

export function surfacesOf(names) {
  const out = new Set();
  for (const n of names) {
    const look = LOOKS[n];
    if (!look) throw new Error(`no look called ${n}`);
    if (look.surface) out.add(look.surface);
    else if (look.plain === true) out.add('micro');
  }
  return [...out];
}
