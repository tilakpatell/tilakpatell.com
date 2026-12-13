// The Terminal station’s inside, the core (a mainframe: the server hall, the
// core chamber, the operator’s den, the cooling plant), the pieces a visitor
// stops at, made with Meshy (meshy.ai, the site owner’s account, the key
// given for the home stations’ insides, 2026-12-13) for lane H6. The owner,
// 2026-12-13: “design intracte interiros for all the different stations and
// make them unique and amazing … use meshy to make them or find online”.
//
// universe/places/home/terminalScene.js stands them in place of the kit’s
// stand-ins (the station kit’s MegaKit pieces stay where these are not in);
// the core’s light, the fans’ blades and the screens’ words are built in
// code, never by Meshy. Each faces +z, stood on y = 0, `metres` along its
// widest side ('w') or its height ('h').
//
//   housing   the data core’s housing on its platform: a round machined drum the lit column rises out of
//   desk      an operator’s desk in the den: a console of screens and keys, a chair at it
//   chiller   a chiller in the cooling plant: a tank with its fan’s ring on top, the blades turned in code
//
// Drawn from words first, a concept image, then a textured model from it, by
// scripts/meshy-galaxy-buildings.mjs in its format (that script’s header has
// the fields), into public/models/universe/home/terminal/<piece>hq.glb
// (2,048 maps; high and ultra), <piece>.glb (1,024 maps; mid) and a light
// cut, <piece>lo.glb (512 maps, three-fifths the triangles; low), all three
// from the one model task (the hq and lo entries carry the full one’s ids),
// so nothing is paid for twice. The prompts never name a film, a show or a
// maker.
//
//   MESHY_LANE=scripts/meshy-home-terminal.mjs MESHY_TASKS=scripts/meshy-home-terminal-tasks.json MESHY_REVIEW=lab/meshy/home-terminal \
//     MESHY_API_KEY="$(grep '^MESHY_API_KEY=' .env.local | cut -d= -f2-)" node scripts/meshy-galaxy-buildings.mjs <step> <name …>
//   (where a proxy holds the key and adds it: MESHY_VIA_PROXY=1 in place of MESHY_API_KEY)
//
// TERMINAL_PIECES → { [name]: piece }, the names as the scripts know them (home-terminal-<piece>)

const LIGHT = 0.6; // a light cut’s share of the full one’s triangles

const LOOK =
  'Highly detailed realistic 3D game asset for the mainframe core of a premium space station: dark graphite and gunmetal hard-surface panels, brushed steel, thick armoured cable conduits, small green and amber status lights, believable physically based materials, crisp detail that holds up close.';
const OBJECT = 'The whole object in frame, three-quarter view from slightly above, isolated on a plain light grey background, evenly lit, no people, no text, no letters, no logos, no floor, nothing else.';

// piece → [the words, `metres`, `along`, triangles]
const PIECES = {
  housing: [
    'The heavy round base housing of a giant data core: a short wide drum of machined dark steel, much wider than it is tall, its top face flat with a round opening in the middle where a glowing column rises out, thick ribbed cooling fins all round its side, four heavy clamps bolted down round its foot, armoured cable conduits plugged into its side, a ring of small green status lights round its top edge.',
    3,
    'w',
    7000,
  ],
  desk: [
    'An operator’s desk for a space station mainframe control room: a wide curved console desk of dark gunmetal with a sloped keyboard deck of chunky mechanical keys, rows of switches and small dials, three tilted screens on arms above it glowing green, cables gathered behind it, and a padded swivel operator’s chair pushed in at the front.',
    2.4,
    'w',
    8000,
  ],
  chiller: [
    'An industrial liquid chiller unit for a space station cooling plant: a squat round steel tank as tall as it is wide on four short feet, a wide round open fan ring on its top with a protective grille and no blades in it, thick insulated pipes with valves and flanges leaving its side and curving down to the floor, a small gauge panel and frost on the pipes.',
    2.6,
    'h',
    7000,
  ],
};

export const BUILDINGS = {};
export const TERMINAL_PIECES = {};
for (const [piece, [prompt, metres, along, tris]] of Object.entries(PIECES)) {
  const name = `home-terminal-${piece}`;
  BUILDINGS[name] = { prompt, look: LOOK, shot: OBJECT, metres, along, tris, tex: 1024, split: true, lod: false, out: `models/universe/home/terminal/${piece}.glb` };
  TERMINAL_PIECES[name] = piece;
  // (its light cut for the low level, from the same tasks: maps half the size, fewer triangles)
  BUILDINGS[`${name}lo`] = { ...BUILDINGS[name], tris: Math.round(tris * LIGHT), tex: 512, out: BUILDINGS[name].out.replace('.glb', 'lo.glb') };
  // (and its high-detail cut for the high and ultra levels, the same tasks: Meshy’s maps as they came, 2,048)
  BUILDINGS[`${name}hq`] = { ...BUILDINGS[name], tex: 2048, out: BUILDINGS[name].out.replace('.glb', 'hq.glb') };
}
