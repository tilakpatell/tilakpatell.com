// The kit a generated station's inside is dressed in (docks lane 3d), made
// with Meshy (meshy.ai, the site owner's account): for each family (the
// universe's own, Rick and Morty's, Star Wars'; universe/places/stationKit.js)
// the pieces its rooms are lined with and the props they are furnished with,
// in place of the plain boxes lane 3c stood in. The owner, 2026-12-09:
// detailed Meshy models, not shapes built in code ("they have meshy for
// models and making detailed models and stuff instead of polygon stuff"), and
// Meshy's credits spent without asking ("Yes spend meshy don't ask").
//
// universe/places/insideKit.js lays them on the interior's 4 m grid and
// universe/places/insideScene.js draws them, one instanced mesh a piece, each
// stretched to the place it fills (a wall unit to its run and its row, a
// doorway to its door), so a piece's size here is only the file's: `metres`
// along its widest side ('w') or its height ('h'). Every piece faces +z, its
// back flat, stood on y = 0.
//
//   wall      the lowest row of a wall, eye level: machinery, panels, a status light
//   panel     the rows above it, plainer plating with ribs
//   doorway   the surround of a door, its opening open
//   leaf      one leaf of a sliding door (two a door, slid apart)
//   pillar    a structural column, at a room's corners
//   rail      a safety railing, along the bay's open side and a deck's windows
//   window    a window bay, its pane open (the scene puts the stars behind it)
//   pad       the landing platform the ship stands on, the lift's floor
//   stall     a trading stall (the exchange, the market, the concourse)
//   bar       a bar counter (the bar)
//   terminal  a standing terminal (the lobby, the bay, the lab, the briefing room)
//   crates    a stack of cargo crates (the bay, the workshop, the yards)
//
// Each is drawn from words first, a concept image, then a textured model from
// it, by scripts/meshy-galaxy-buildings.mjs in its format (that script's
// header has the fields), into public/models/universe/inside/<family>-<piece>.glb
// (with 1024 colour maps, drawn on the high and ultra levels), and a light cut
// beside it, <family>-<piece>lo.glb (512 maps, three-fifths the triangles; the
// mid and low levels'), its tasks the full one's, so nothing is paid for it
// again.
// The prompts never name a film or a show (Meshy turns the names down); the
// looks are the research notes' (docs/research/2026-12-09-*.md) and the
// stations' own (scripts/meshy-stations.mjs).
//
// Since the kit from Quaternius's MegaKit (scripts/inside-megakit.mjs), only
// the pad, the stall and the bar are drawn from here (DRAWN): the walls, the
// rows over them, the doorways and leaves, the pillars, the rails, the
// windows, the terminals and the crates were smeared at any distance, and
// their files are gone. Their prompts and tasks stay, so a piece could be made
// again without paying for it twice.
//
//   MESHY_TASKS=scripts/meshy-interiors-tasks.json MESHY_REVIEW=lab/meshy/inside node --env-file=.env.local scripts/meshy-galaxy-buildings.mjs <step> <name …>
//
// INSIDE_PIECES → { [name]: { family, piece } }, the names as the scripts know them (in-<family>-<piece>)

const LIGHT = 0.6; // a light cut's share of the full one's triangles

const LOOK = {
  own: 'Highly detailed realistic 3D game asset for a space game interior: clean modular hard-surface sci-fi design, off-white and graphite panels with thin teal accent lights, brushed metal trim, believable physically based materials.',
  rm: 'Stylized 3D game asset in the look of an adult animated sci-fi comedy cartoon: simple chunky rounded shapes, flat bold colours, muted grey-green and purple panels with glowing lime green lights, thick clean outlines, hand-painted cartoon textures.',
  sw: 'Highly detailed realistic 3D game asset in a gritty used-future style: worn grey and rust-brown painted metal, exposed pipes, cables and greebles, warm amber lamps, grime, dents and scorch marks, like a 1970s practical film set, physically based textures.',
};
const FRONT = 'Seen from the front and slightly to the left, the whole piece in frame, isolated on a plain light grey background, evenly lit, no people, no text, no floor, nothing else.';
const OBJECT = 'The whole object in frame, three-quarter view from slightly above, isolated on a plain light grey background, evenly lit, no people, no text, no floor, nothing else.';

// piece → [the words, `metres`, `along`, triangles, its shot]
const PIECES = {
  wall: ['A single modular interior wall section of a space station corridor, a flat upright rectangular slab twice as wide as it is tall with a perfectly flat back: recessed panels, a ventilation grille, horizontal conduits and pipes, a small control box with a lit status light, a kick plate along its foot.', 4, 'w', 3000, FRONT],
  panel: ['A single modular interior wall panel of a space station, a flat upright square slab with a perfectly flat back: plain plating divided by raised ribs and seams, a few bolts and small hatches, no lights.', 4, 'w', 1200, FRONT],
  doorway: ['A single heavy sliding-door surround for a space station interior: a thick rectangular frame standing upright with a tall empty doorway opening through its middle, clear see-through hole, chunky jambs and a lintel with warning stripes and a small lit panel beside it, a perfectly flat back.', 4, 'w', 3000, FRONT],
  leaf: ['A single tall narrow sliding door leaf for a space station interior: a thick flat upright metal slab with a recessed panel, a vertical seam and a small window slot, edge seals, both faces the same.', 3, 'h', 800, FRONT],
  pillar: ['A single tall structural support column for a space station interior: a square ribbed pillar with a wider base and capital, bolted plates, a conduit running up one face.', 4, 'h', 1500, OBJECT],
  rail: ['A single straight section of safety railing for a space station walkway: two horizontal tubular rails on short sturdy posts, a kick plate along the bottom, much longer than it is tall.', 4, 'w', 1200, FRONT],
  window: ['A single large window bay for a space station interior: a thick upright rectangular frame with a big empty opening through its middle, no glass, clear see-through hole, heavy struts dividing it into panes, a sill along the bottom, a perfectly flat back.', 4, 'w', 2500, FRONT],
  pad: ['A square heavy landing platform for a small spaceship inside a hangar: a thick flat deck plate with painted landing markings and hazard stripes round its edge, guide lights at its corners, grates and clamps, seen from above at an angle.', 1, 'w', 6000, OBJECT],
  stall: ['A small trading stall in a space station market: a counter with a canopy on posts, goods, boxes and jars on shelves behind it, a hanging lamp, a little sign with no writing.', 3, 'w', 5000, OBJECT],
  bar: ['A long bar counter in a space station cantina: a curved counter with a worn top, stools in front of it, shelves of strange coloured bottles and a drinks dispenser behind it, lamps above.', 5, 'w', 6000, OBJECT],
  terminal: ['A standing computer terminal in a space station: a pedestal console with a tilted glowing screen, buttons and a keypad, cables running into its base.', 1.6, 'h', 2500, OBJECT],
  crates: ['A stack of cargo crates in a space station hangar: several sturdy metal shipping crates of different sizes stacked together, latches, handles and stencilled marks with no writing, one on a small pallet.', 2.4, 'w', 3000, OBJECT],
};
// a family's own touch on a piece, after its words
const TOUCH = {
  own: {
    bar: 'A sleek modern lounge bar, white and teal.',
    stall: 'A tidy modern kiosk with clean signage panels.',
  },
  rm: {
    bar: 'A dingy cartoon alien dive bar counter, bubbling green drinks.',
    stall: 'A cartoon alien market stall selling weird gadgets and glowing jars.',
    terminal: 'A cartoon computer terminal with a big round screen.',
  },
  sw: {
    bar: 'A dim smoky frontier cantina bar with a battered metal counter and a round domed drinks dispenser.',
    stall: 'A ramshackle frontier market stall patched together from scrap and cloth awnings.',
    doorway: 'A rounded-corner hatchway.',
    terminal: 'A battered boxy console standing alone, nothing behind it, no walls, no room.',
  },
};

export const DRAWN = new Set(['pad', 'stall', 'bar']);
export const BUILDINGS = {};
export const INSIDE_PIECES = {};
for (const family of Object.keys(LOOK)) {
  for (const [piece, [prompt, metres, along, tris, shot]] of Object.entries(PIECES)) {
    if (!DRAWN.has(piece)) continue;
    const name = `in-${family}-${piece}`;
    BUILDINGS[name] = {
      prompt: TOUCH[family][piece] ? `${prompt} ${TOUCH[family][piece]}` : prompt,
      look: LOOK[family],
      shot,
      metres,
      along,
      tris,
      tex: 1024,
      split: true,
      lod: false,
      out: `models/universe/inside/${family}-${piece}.glb`,
    };
    INSIDE_PIECES[name] = { family, piece };
    // (its light cut for the mid and low levels, from the same tasks, so nothing is paid for it
    // again: maps half the size, a quarter of the chip's memory, and fewer triangles)
    BUILDINGS[`${name}lo`] = { ...BUILDINGS[name], tris: Math.round(tris * LIGHT), tex: 512, out: BUILDINGS[name].out.replace('.glb', 'lo.glb') };
  }
}
