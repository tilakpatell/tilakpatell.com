// The Résumé station’s inside, the archive (a library two decks tall: the
// reading room, the stacks, the vault, the print room), its own things, made
// with Meshy (meshy.ai, the site owner’s account) for the home stations’
// insides lane H4. The owner, 2026-12-13: “design intracte interiros for all
// the different stations and make them unique and amazing … use meshy to
// make them or find online”.
//
// universe/places/home/resume.js lays them in the archive’s rooms and
// home/resumeScene.js draws the ones that move (the ladders, the carts, the
// globe); the words on them (the résumé’s sections) are drawn in code on
// their panels, never by Meshy. Each faces +z, stood on y = 0, `metres`
// along its widest side ('w') or its height ('h').
//
//   bookcase     a bay of the book walls, floor to gallery, full of books
//   ladder       a rolling library ladder on its rail’s carriage
//   desk         a long reading table, its green lamps and open books
//   armchair     a reading chair with its side table
//   globe        the celestial globe in the reading room’s middle, turning
//   vaultdoor    the vault’s round door, stood open beside its doorway
//   reliquary    the vault’s case: the résumé under glass
//   press        the print room’s press
//   printtable   the print room’s table of fresh pages
//   cart         a book cart, going round the stacks on its own
//   chandelier   the reading room’s ring of lamps, hung in its void
//   enquiry      the archivist’s round desk
//   scrollrack   the stacks’ honeycomb of scroll cases
//   stand        a standing frame a section of the résumé hangs in
//
// Drawn from words first, a concept image, then a textured model from it, by
// scripts/meshy-galaxy-buildings.mjs in its format (that script’s header has
// the fields), into public/models/universe/home/resume/<piece>hq.glb
// (Meshy’s own 2,048 maps; high and ultra), <piece>.glb (1,024 maps; mid)
// and a light cut, <piece>lo.glb (512 maps, three-fifths the triangles;
// low), all three from the one model task (the hq and lo entries carry the
// full one’s ids), so nothing is paid for twice. The prompts never name a
// film, a show or a maker.
//
//   MESHY_API_KEY="$(grep '^MESHY_API_KEY=' .env.local | cut -d= -f2-)" MESHY_TASKS=scripts/meshy-home-resume-tasks.json MESHY_REVIEW=lab/meshy/home-resume node scripts/meshy-galaxy-buildings.mjs <step> <name …>
//
// RESUME_PIECES → { [name]: piece }, the names as the scripts know them (home-resume-<piece>)

const LIGHT = 0.6; // a light cut’s share of the full one’s triangles

const LOOK =
  'Highly detailed realistic 3D game asset for the grand library of a premium space station: dark polished walnut wood and aged brass joined with clean graphite hard-surface sci-fi trim, soft inset warm amber light strips, old leather-bound books, believable physically based materials, crisp detail that holds up close.';
const OBJECT = 'The whole object in frame, three-quarter view from slightly above, isolated on a plain light grey background, evenly lit, no people, no text, no letters, no logos, no floor, nothing else.';
const FRONT = 'The whole object in frame, seen straight on from the front and very slightly above, isolated on a plain light grey background, evenly lit, no people, no text, no letters, no logos, no floor, nothing else.';

// piece → [the words, `metres`, `along`, triangles, the shot]
const PIECES = {
  bookcase: ['One tall straight section of a grand library bookcase wall: a flat-backed rectangular bookcase a little taller than it is wide and shallow front to back, six long shelves packed tight with hundreds of old leather-bound books in deep reds, greens, blues and browns with gilt bands, a carved walnut cornice along the top, slim brass uprights at both edges, a thin warm light strip under each shelf, a plain plinth at the bottom.', 4.3, 'h', 5000, FRONT],
  ladder: ['A tall rolling library ladder: a straight walnut ladder with a dozen flat steps leaning at a steep angle, brass side rails and handholds, two small brass wheels at its foot and a brass hook-and-roller carriage at its top where it rides a rail, a small folding book rest half way up.', 4.2, 'h', 3000, OBJECT],
  desk: ['A long library reading table: a heavy dark walnut table with a leather writing top, two green glass banker’s desk lamps with brass stems glowing softly, a few open old books, a stack of closed books, a brass inkstand, a small glowing glass data tablet, carved legs with brass feet.', 3.4, 'w', 7000, OBJECT],
  armchair: ['A deep leather reading armchair in oxblood red with brass studs and worn arms, and beside it a small round walnut side table holding a short stack of books and a small brass reading lamp with a green glass shade.', 1.25, 'h', 5000, OBJECT],
  globe: ['A grand celestial globe for a space station library: a large sphere of dark blue enamel covered in fine brass constellations and star points, held in a brass meridian ring and a tilted horizon ring with engraved marks, standing on a heavy carved walnut tripod stand with brass claw feet and a small glowing ring in its base.', 3, 'h', 8000, OBJECT],
  vaultdoor: ['A heavy round vault door for a library’s treasure vault, stood open on its hinge: a thick circular door of brushed steel and aged brass with a big spoked brass hand wheel in its middle, a ring of thick locking bolts round its edge, concentric machined rings, one massive hinge arm at its side on a short section of thick steel frame, soft amber indicator lights.', 3.6, 'h', 8000, OBJECT],
  reliquary: ['A museum reliquary case for a single precious document: a waist-high octagonal pedestal of walnut and brass with a tall clear glass bell cover on top, inside it a slanted brass cradle holding one blank softly glowing sheet of paper, small brass spotlights round the rim pointing in, a thin ring of warm light round its base.', 2.3, 'h', 6000, OBJECT],
  press: ['A grand antique printing press rebuilt with space station technology: a heavy black cast iron and brass frame with a big screw and a long pull lever, a flat bed with a blank sheet of paper on it, ink rollers, a large brass flywheel at one side, small glowing amber gauges and cables added to it, a paper tray at its end with a neat stack of blank printed sheets.', 2.7, 'h', 9000, OBJECT],
  printtable: ['A print room work table: a sturdy walnut and steel table with tall neat stacks of blank white paper sheets, a wooden drying rack above it with blank sheets hung over rods, rolls of paper, a brass guillotine paper cutter at one end, tins of ink, a small warm lamp.', 2.8, 'w', 7000, OBJECT],
  cart: ['A library book cart: a slim two-shelf trolley of walnut and brass on four small wheels, both shelves full of old leather-bound books standing in rows with a few laid flat on top, a curved brass push handle at one end, a small glowing amber lantern at the other.', 1.3, 'h', 5000, OBJECT],
  chandelier: ['A large ring chandelier for a grand library: a wide flat brass hoop hung level from four chains meeting at a small crown above, a dozen small glass lantern lamps glowing warm round the hoop, a second smaller hoop inside it, fine engraved brass work, nothing below it.', 4.2, 'w', 6000, OBJECT],
  enquiry: ['A round library enquiry desk: a waist-high circular counter of dark walnut with brass trim, open at the back, a leather top with a brass service bell, a green glass banker’s lamp, a tall stack of books, a card index drawer box and a small glowing glass screen, carved panels round its front.', 3.6, 'w', 7000, OBJECT],
  scrollrack: ['A tall library scroll rack: a flat-backed walnut cabinet whose whole front is a honeycomb of round and diamond pigeonholes, each holding rolled parchment scrolls and brass scroll cases with end caps, a few glowing glass data cylinders among them, a brass cornice on top, a plain plinth at the bottom.', 3.2, 'h', 7000, FRONT],
  stand: ['A tall standing display frame for one large sheet of paper: a flat upright rectangular walnut frame taller than it is wide with a plain blank cream panel filling it, slim brass corner brackets, a small brass picture light arching over its top, standing on two splayed brass feet.', 2.9, 'h', 3000, FRONT],
};

export const BUILDINGS = {};
export const RESUME_PIECES = {};
for (const [piece, [prompt, metres, along, tris, shot]] of Object.entries(PIECES)) {
  const name = `home-resume-${piece}`;
  BUILDINGS[name] = { prompt, look: LOOK, shot, metres, along, tris, tex: 1024, split: true, lod: false, out: `models/universe/home/resume/${piece}.glb` };
  RESUME_PIECES[name] = piece;
  // (its light cut for the low level, from the same tasks: maps half the size, fewer triangles)
  BUILDINGS[`${name}lo`] = { ...BUILDINGS[name], tris: Math.round(tris * LIGHT), tex: 512, out: BUILDINGS[name].out.replace('.glb', 'lo.glb') };
  // (and its high-detail cut for the high and ultra levels, the same tasks: Meshy’s maps as they came, 2,048)
  BUILDINGS[`${name}hq`] = { ...BUILDINGS[name], tex: 2048, out: BUILDINGS[name].out.replace('.glb', 'hq.glb') };
}
