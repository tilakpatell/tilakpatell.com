// The six home stations’ insides (the site’s own pages round the sun:
// Home, Experience, Projects, Résumé, Contact and Terminal), each its own
// rooms with its own things in them, made with Meshy (meshy.ai, the site
// owner’s account). The owner, 2026-12-11: “Make each landing dock unique
// like terminal is terminal themed etc and when we land inside etc use meshy
// if needed and has all my information and unique things”.
//
// universe/places/homeProps.js lays them in each station’s rooms
// (universe/places/homeInside.js) and draws them, one instanced mesh a part;
// the words on them (the roles, the projects, the résumé) are drawn in code
// on their panels, never by Meshy. Each faces +z, stood on y = 0, `metres`
// along its widest side ('w') or its height ('h').
//
//   bay        the landing bay hung under each station, its mouth open (the
//              outside; tinted in the station’s colour)
//   holotable  Home’s round holographic table, the owner’s name over it
//   sofa       Home’s curved lounge seat
//   shelf      Home’s shelf of keepsakes
//   case       Experience’s display case, one a role
//   handheld   Projects’ giant handheld console on its plinth
//   bench      Projects’ workbench
//   lectern    Résumé’s lectern, the page on it
//   cabinet    Résumé’s archive cabinet
//   console    Contact’s comms console
//   dish       Contact’s dish
//   rack       Terminal’s server rack
//   crt        Terminal’s old terminal on its desk
//   door       the bay’s blast door, one half: two shut over its mouth on a
//              ship come in, and opened on it going out
//   beacon     the bay’s warning lamp, either side of its mouth, going
//              round while the doors move and the air comes in or goes out
//
// Drawn from words first, a concept image, then a textured model from it, by
// scripts/meshy-galaxy-buildings.mjs in its format (that script’s header has
// the fields), into public/models/universe/home/<piece>hq.glb (Meshy’s own
// 2,048 maps, the colour whole and the normal and metal-rough at half; high
// and ultra), <piece>.glb (1,024 maps; mid) and a light cut, <piece>lo.glb
// (512 maps, three-fifths the triangles; low), all three from the one model
// task (the hq and lo entries carry the full one’s ids), so nothing is paid
// for twice. The prompts never name a film, a show or a maker.
//
//   MESHY_TASKS=scripts/meshy-home-tasks.json MESHY_REVIEW=lab/meshy/home node scripts/meshy-galaxy-buildings.mjs <step> <name …>
//
// HOME_PIECES → { [name]: piece }, the names as the scripts know them (home-<piece>)

const LIGHT = 0.6; // a light cut’s share of the full one’s triangles

const LOOK =
  'Highly detailed realistic 3D game asset for a premium space station interior: clean hard-surface sci-fi design, warm off-white and graphite panels, brushed metal trim, soft inset accent lights, believable physically based materials, crisp detail that holds up close.';
const OBJECT = 'The whole object in frame, three-quarter view from slightly above, isolated on a plain light grey background, evenly lit, no people, no text, no letters, no logos, no floor, nothing else.';

// piece → [the words, `metres`, `along`, triangles]
const PIECES = {
  bay: ['A compact spaceship landing bay module for the outside of a space station: a sturdy plated box-shaped hangar with one big wide rectangular open mouth on its front, a deep dark opening, chunky framing round the mouth with guide lights along its edges, radiator fins and small antennas on top, a docking mast rising from its roof.', 12, 'w', 9000],
  holotable: ['A round holographic projector table for a space station lounge: a thick circular pedestal table with a glowing ring of projector lenses round its top edge and a faint blue hologram disc floating above its middle, panel seams, a recessed base with soft light.', 2.4, 'w', 6000],
  sofa: ['A long curved lounge sofa for a space station observation lounge: a low modern sci-fi couch in a gentle arc, padded grey upholstery with stitched panels, a brushed metal base with a thin strip light under it, a small side table at one end.', 3.2, 'w', 5000],
  shelf: ['A tall wall display shelf of personal keepsakes in a space station cabin: open shelves holding old books, a small model starship, a little trophy cup, a stack of retro game cartridges, a potted plant, a framed photo frame with a blank picture, a mug, warm shelf lights.', 2.4, 'w', 7000],
  case: ['A museum display plinth with a glass case on top for a space station gallery: a waist-high sleek pedestal with a lit glass box on it, an empty glowing platform inside the glass, a slanted blank plaque panel on its front, a thin light line round its base.', 1.7, 'h', 4000],
  handheld: ['A giant sculpture of a chunky grey 1989-style handheld game console standing upright on a low lit plinth in a space station workshop: a big rectangular grey body, a small square greenish screen in a dark bezel near the top, a cross-shaped direction pad and two round buttons below it, speaker grille slots at the bottom corner, no words, no logos. Standing alone, nothing behind it, no room, no walls.', 2.6, 'h', 6000],
  bench: ['An engineer’s workbench in a space station workshop: a sturdy steel bench with a pegboard of tools behind it, an open circuit board, a soldering station, a magnifier lamp, small drawers of parts, cables, a small monitor showing green lines, everything tidy.', 2.6, 'w', 8000],
  lectern: ['A modern sci-fi lectern for a space station archive: a slim pedestal with a wide slanted reading top that glows softly as if a sheet of paper lies on it, a small light strip down its front, a weighted round base.', 1.3, 'h', 3000],
  cabinet: ['A tall archive cabinet for a space station records room: many small pull-out drawers in a grid, each with a little handle and a blank label slot, brushed metal and pale lacquered panels, a thin light along its top.', 2.2, 'h', 5000],
  console: ['A comms console for a space station communications room: a curved desk console with three tilted screens showing waveforms and a world map of dots, rows of dials and switches, a headset with a microphone hanging on a hook, a small antenna mast at one end.', 2.6, 'w', 8000],
  dish: ['A communications satellite dish on a short pylon for a space station: a large round parabolic dish with a feed horn on struts at its middle, tilted up, on a rotating geared mount and a sturdy plated pylon, cables running down it, small warning lights.', 3.2, 'h', 6000],
  rack: ['A tall server rack cabinet for a space station data room: a black metal cabinet with a perforated mesh door half open, rows of rack-mounted servers with many small green and amber status lights, neat bundles of cables, vents, a small screen at the top.', 2.2, 'h', 6000],
  crt: ['A chunky retro computer terminal on a small metal desk for a space station server room: a boxy cream and grey CRT monitor with a curved dark green screen, a thick mechanical keyboard in front of it, a desk lamp, a coiled cable, a stool tucked under the desk.', 1.8, 'w', 6000],
  door: ['One half of a heavy armoured blast door for a spaceship hangar bay on a space station, seen from the front: a wide flat rectangular shutter panel about twice as wide as it is tall, made of thick horizontal interlocking armour slats, recessed bolts and hydraulic ribs, worn graphite and gunmetal plating, a bold band of yellow and black diagonal hazard stripes along its whole bottom edge, a thin row of small amber lights just above the stripes.', 8, 'w', 4000],
  beacon: ['A rotating amber warning beacon lamp for a spaceship hangar on a space station: a squat round machined metal base on a small wall bracket, a ribbed amber glass dome on top with a mirrored reflector inside it, a protective wire cage over the dome, two small bolts.', 0.5, 'h', 2000],
};

export const BUILDINGS = {};
export const HOME_PIECES = {};
for (const [piece, [prompt, metres, along, tris]] of Object.entries(PIECES)) {
  const name = `home-${piece}`;
  BUILDINGS[name] = { prompt, look: LOOK, shot: OBJECT, metres, along, tris, tex: 1024, split: true, lod: false, out: `models/universe/home/${piece}.glb` };
  HOME_PIECES[name] = piece;
  // (its light cut for the low level, from the same tasks: maps half the size, fewer triangles)
  BUILDINGS[`${name}lo`] = { ...BUILDINGS[name], tris: Math.round(tris * LIGHT), tex: 512, out: BUILDINGS[name].out.replace('.glb', 'lo.glb') };
  // (and its high-detail cut for the high and ultra levels, the same tasks: Meshy's maps as they came, 2,048)
  BUILDINGS[`${name}hq`] = { ...BUILDINGS[name], tex: 2048, out: BUILDINGS[name].out.replace('.glb', 'hq.glb') };
}
