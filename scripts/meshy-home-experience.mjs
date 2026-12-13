// The Experience station’s hall of roles (src/components/universe/places/
// home/experience.js), a matched set of diorama pieces made with Meshy
// (meshy.ai, the site owner’s account) for the home stations’ insides lane
// H2, part two. Part one stood found models on the daises (scripts/
// home-experience-models.mjs: Poly Haven’s and Sketchfab’s, each in its own
// look); these are one set in one look, a piece a role, each taking the place
// of the thing a visitor stops at on its dais (home/experience/dioramas.js).
// The words on the plaques are drawn in code, never by Meshy. Each faces +z,
// stood on y = 0, `metres` along its widest side ('w') or its height ('h').
//
//   radar        SRC: a radar antenna on its turning pedestal (the dish’s place)
//   desk         Empowerreg: an analyst’s desk (the found desk’s place)
//   spectrometer Pendar: a laser spectrometer on the optical bench
//   headphones   Bose: a pair of headphones on a listening stand’s turntable
//   engine       RTX: a turbine engine on its stand
//   rack         AWS: a data-centre server rack, in small, six in two rows (the station’s rack’s place; made
//                again without the open door its first concept had, which stood into the aisle)
//
// Drawn from words first, a concept image, then a textured model from it, by
// scripts/meshy-galaxy-buildings.mjs in its format (that script’s header has
// the fields), three cuts from the one model task as the home pieces are
// (scripts/meshy-home.mjs): public/models/universe/home/experience/m-<piece>hq.glb
// (2,048 maps; high and ultra), m-<piece>.glb (1,024; mid) and m-<piece>lo.glb
// (512, three-fifths the triangles; low); the hq and lo entries carry the
// full one’s ids, so nothing is paid for twice. The task ids are kept in
// scripts/meshy-home-experience-tasks.json. The prompts never name a film, a
// show, a company or a maker.
//
//   MESHY_VIA_PROXY=1 MESHY_LANE=scripts/meshy-home-experience.mjs MESHY_TASKS=scripts/meshy-home-experience-tasks.json MESHY_REVIEW=lab/meshy/home-experience node scripts/meshy-galaxy-buildings.mjs <step> <name …>
//   (or MESHY_API_KEY in the environment in place of MESHY_VIA_PROXY)
//
// EXPERIENCE_PIECES → { [name]: piece }, the names as the scripts know them (home-experience-<piece>)

const LIGHT = 0.6; // a light cut’s share of the full one’s triangles

const LOOK =
  'Highly detailed realistic 3D game asset, one piece of a matched set of museum exhibits in the hall of a premium space station museum: a real working machine as a museum shows it, polished and complete, dark graphite and warm brushed brass with clean painted steel, small warm amber indicator lights, believable physically based materials, crisp detail that holds up close.';
const OBJECT = 'The whole object in frame, three-quarter view from slightly above, isolated on a plain light grey background, evenly lit, no people, no text, no letters, no logos, no floor, nothing else.';

// piece → [the words, `metres`, `along`, triangles]
const PIECES = {
  radar: ['A ground surveillance radar: a wide curved mesh reflector dish with a feed horn on struts, tilted up on a sturdy turning pedestal with a geared ring and a cabinet of electronics at its base.', 3.1, 'h', 8000],
  desk: ['An analyst’s work desk: a long modern steel and graphite desk with a slim drawer unit at one end, a flat clean top with nothing on it, cable tray underneath.', 1.9, 'w', 5000],
  spectrometer: ['A laboratory laser spectrometer: a compact boxy instrument with a lens tube and an input slit at its front, a small dark screen and a few knobs on its side, on four small feet.', 0.8, 'h', 6000],
  headphones: ['A pair of premium over-ear headphones: a curved padded headband, two large round cushioned ear cups with a fine grille on each, slim metal sliders, a short coiled cable.', 0.9, 'w', 6000],
  engine: ['A turbine jet engine displayed on a low steel ground stand: the long cylindrical engine body with its front fan visible through the intake, pipes and fittings along its casing, the exhaust cone at its back, the cradle holding it at waist height.', 2.8, 'w', 9000],
  rack: ['A narrow data-centre server rack with no front door: a tall slim dark steel cabinet, deeper than it is wide, its open front a neat column of slim servers with rows of small green and amber status lights, perforated steel side panels, closed flat sides with nothing sticking out.', 2.2, 'h', 5000],
};

export const BUILDINGS = {};
export const EXPERIENCE_PIECES = {};
for (const [piece, [prompt, metres, along, tris]] of Object.entries(PIECES)) {
  const name = `home-experience-${piece}`;
  BUILDINGS[name] = { prompt, look: LOOK, shot: OBJECT, metres, along, tris, tex: 1024, split: true, lod: false, out: `models/universe/home/experience/m-${piece}.glb` };
  EXPERIENCE_PIECES[name] = piece;
  // (its light cut for the low level, from the same tasks: maps half the size, fewer triangles)
  BUILDINGS[`${name}lo`] = { ...BUILDINGS[name], tris: Math.round(tris * LIGHT), tex: 512, out: BUILDINGS[name].out.replace('.glb', 'lo.glb') };
  // (and its high-detail cut for the high and ultra levels, the same tasks: Meshy’s maps as they came, 2,048)
  BUILDINGS[`${name}hq`] = { ...BUILDINGS[name], tex: 2048, out: BUILDINGS[name].out.replace('.glb', 'hq.glb') };
}
