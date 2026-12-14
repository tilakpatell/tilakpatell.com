// The Projects station’s foundry (src/components/universe/places/home/
// projects.js), its own pieces made with Meshy (meshy.ai, the site owner’s
// account): a model a project for its bench, the emulator’s arcade cabinet
// and the fabricator’s keepsake. Part one of the lane stood CC0 models in
// their places (scripts/home-projects-cc0.mjs: Poly Haven’s, a project a
// model); these are the station’s own, and since 2026-12-13 have taken those
// places (home/projects.js’s benches; the cabinet and the keepsake stood by
// home/projectsUse.js). All ten made, 360 credits. The words on the panels are drawn in code, never by Meshy.
// Each faces +z, stood on y = 0, `metres` along its widest side ('w') or its
// height ('h').
//
//   translator   the Swaminarayan Translator: an old book open on a scanner’s glass, its English page beside it
//   devspace     DevSpace: a small GPU board in a cradle, two cursors on the screen over it
//   copilot      github/awesome-copilot: a co-pilot’s seat console with a recovery handle
//   fusefs       the FUSE file system: a block of file drawers cut away to show its tree
//   shell        the Unix shell: a teletype with a roll of paper
//   finance      the Finance Platform API: a small vault door with a ledger drum
//   summarizer   the Smart Summarizer: a press that takes a tall stack of pages to a single card
//   gpu          GPU checkpoint-restart: a graphics card in a clear freeze-frame case
//   arcadecab    the emulator’s cabinet: an upright arcade machine with a small green screen
//   keepsake     what the fabricator prints: a small rocket on a stand
//
// Drawn from words first, a concept image, then a textured model from it, by
// scripts/meshy-galaxy-buildings.mjs in its format (that script’s header has
// the fields), three cuts from the one model task as the home pieces are
// (scripts/meshy-home.mjs): public/models/universe/home/projects/<piece>hq.glb
// (2,048 maps; high and ultra), <piece>.glb (1,024; mid) and <piece>lo.glb
// (512, three-fifths the triangles; low). The task ids are kept in
// scripts/meshy-home-projects-tasks.json, so nothing is paid for twice. The
// prompts never name a film, a show or a maker.
//
//   MESHY_TASKS=scripts/meshy-home-projects-tasks.json MESHY_REVIEW=lab/meshy/home-projects \
//     MESHY_API_KEY="$(grep '^MESHY_API_KEY=' .env.local | cut -d= -f2-)" node scripts/meshy-galaxy-buildings.mjs <step> <name …>
// (In a cloud session whose network proxy holds the key: MESHY_API_KEY=msy_placeholder NODE_USE_ENV_PROXY=1,
// so Node’s own fetch goes through the proxy; without that flag Meshy answers 402 or 401. The light and the
// high cuts share the full one’s tasks: their ids are copied in the tasks file before `fetch`.)
//
// The lane’s share is 900 credits (docs/superpowers/HANDOFF-home-insides.md,
// “Meshy”): ten pieces at 36 each (an image 6, a model 30) is 360.

const LIGHT = 0.6; // a light cut’s share of the full one’s triangles

const LOOK =
  'Highly detailed realistic 3D game asset for a working foundry inside a premium space station: clean hard-surface industrial sci-fi design, graphite and safety-yellow painted steel, brushed metal, small cyan indicator lights, believable physically based materials, crisp detail that holds up close.';
const OBJECT = 'The whole object in frame, three-quarter view from slightly above, isolated on a plain light grey background, evenly lit, no people, no text, no letters, no logos, no floor, nothing else.';

// piece → [the words, `metres`, `along`, triangles]
const PIECES = {
  translator: ['A book scanner for a workshop bench: an old cloth-bound book lying open face up on a glass scanning bed under a slim overhead camera arm with two small lamps, and beside it a clean printed page standing in a holder.', 1.1, 'w', 6000],
  devspace: ['A small single-board computer with a finned heat sink held in a sturdy metal cradle on a workshop bench, a thin screen standing over it showing lines of coloured bars with two bright cursor marks, ribbon cables between them.', 1.0, 'w', 6000],
  copilot: ['A compact co-pilot’s console for a workshop bench: a slanted instrument panel with dials, a small screen of green lines, a row of toggle switches under guards and one big red and yellow striped recovery handle at its side.', 1.0, 'w', 6000],
  fusefs: ['A block of small metal file drawers for a workshop bench, one corner cut away to show folders hanging inside in branching rows like a tree, a few drawers pulled open, blank label slots.', 1.0, 'h', 5000],
  shell: ['An old teletype terminal for a workshop bench: a heavy typewriter keyboard on a steel body with a roll of paper feeding up out of its top, a strip already printed in neat rows of marks, a coiled cable.', 1.0, 'w', 6000],
  finance: ['A small bank vault door set in a steel block for a workshop bench: a round thick door with a spoked wheel handle standing half open, a drum of numbered ledger wheels inside, bolts round its rim.', 1.0, 'h', 6000],
  summarizer: ['A small bench press machine that squeezes paper: a tall untidy stack of printed pages going in at one side under a heavy plate, and a single neat card coming out on a tray at the other, a lever and a pressure dial on top.', 1.1, 'w', 6000],
  gpu: ['A large computer graphics card with two fans and a finned heat sink standing upright inside a clear glass case rimed with frost on a metal base, a small pause symbol light glowing on the base.', 1.0, 'h', 6000],
  arcadecab: ['An upright arcade cabinet for a space station arcade: a tall graphite and grey cabinet with a small square greenish screen in a deep dark bezel, a control deck with a cross-shaped direction pad and two round buttons, a lit blank marquee on top, speaker slots below.', 2.1, 'h', 7000],
  keepsake: ['A small toy rocket on a round stand, as made by a 3D printer: a smooth rounded rocket with three fins and a porthole, fine layer lines all the way up it, one pale colour.', 0.6, 'h', 3000],
};

export const BUILDINGS = {};
export const PROJECTS_PIECES = {};
for (const [piece, [prompt, metres, along, tris]] of Object.entries(PIECES)) {
  const name = `home-projects-${piece}`;
  BUILDINGS[name] = { prompt, look: LOOK, shot: OBJECT, metres, along, tris, tex: 1024, split: true, lod: false, out: `models/universe/home/projects/${piece}.glb` };
  PROJECTS_PIECES[name] = piece;
  // (its light cut for the low level, from the same tasks: maps half the size, fewer triangles)
  BUILDINGS[`${name}lo`] = { ...BUILDINGS[name], tris: Math.round(tris * LIGHT), tex: 512, out: BUILDINGS[name].out.replace('.glb', 'lo.glb') };
  // (and its high-detail cut for the high and ultra levels, the same tasks: Meshy’s maps as they came, 2,048)
  BUILDINGS[`${name}hq`] = { ...BUILDINGS[name], tex: 2048, out: BUILDINGS[name].out.replace('.glb', 'hq.glb') };
}
