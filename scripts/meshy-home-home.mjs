// The Home station’s own models (the concourse: src/components/universe/
// places/home/home.js), made with Meshy (meshy.ai, the site owner’s account)
// for the pieces a visitor stops at for their own sake, where the repository
// has nothing of the kind. The lane’s share is 900 credits (docs/superpowers/
// HANDOFF-home-insides.md, “Meshy”); a piece is a concept image (6) and a
// textured model from it (30), its three cuts from the one model task.
//
//   crown      the orrery’s frame: the brass crown it hangs from, under the dome’s mouth
//   console    the course console on the atrium’s floor by the orrery, where a course is set
//   backbar    the cantina’s bar back: shelves of bottles and a mirror against the wall behind the bar
//   bronze     the garden’s bronze in its pool (in the place of a found whale)
//   telescope  the gallery’s telescope at its windows
//
// Each faces +z, stood on y = 0, `metres` along its widest side ('w') or its
// height ('h'). By scripts/meshy-galaxy-buildings.mjs in its format
// (meshy-home.mjs is the pattern), into public/models/universe/home/home/
// <piece>hq.glb (2,048 maps; high and ultra), <piece>.glb (1,024; mid) and
// <piece>lo.glb (512, three-fifths the triangles; low), where the scene’s
// furniture is loaded from. The prompts never name a film, a show or a
// maker. The task ids are kept in scripts/meshy-home-home-tasks.json, so
// nothing is paid for twice.
//
//   MESHY_TASKS=scripts/meshy-home-home-tasks.json MESHY_REVIEW=lab/meshy/home-home \
//     node scripts/meshy-galaxy-buildings.mjs <step> <name …>
//   (MESHY_API_KEY from .env.local as the hand-off says, or MESHY_VIA_PROXY=1 where a proxy holds it)
//
// HOME_PIECES → { [name]: piece }, the names as the scripts know them (concourse-<piece>)

const LIGHT = 0.6; // a light cut’s share of the full one’s triangles

const LOOK =
  'Highly detailed realistic 3D game asset for a premium space station concourse: warm and inviting, polished brass and bronze, dark walnut wood, warm off-white and graphite panels, soft amber inset lights, believable physically based materials, crisp detail that holds up close.';
const OBJECT = 'The whole object in frame, three-quarter view from slightly above, isolated on a plain light grey background, evenly lit, no people, no text, no letters, no logos, no floor, nothing else.';

// piece → [the words, `metres`, `along`, triangles]
const PIECES = {
  crown: ['A grand ornamental brass ceiling crown for a planetarium orrery, seen from below and the side: a wide flat ring of polished brass with engraved degree marks, six curved spokes meeting at a central geared hub, interlocking gear wheels on top of the hub, a short hanging rod down from the hub with a bearing collar at its foot, small amber lamps set round the ring.', 3.2, 'w', 9000],
  console: ['A standing navigation console for a space station concourse: a waist-high pedestal of graphite panels and brass trim with a slanted round glass map table on top, a ring of brass dials and small toggle switches round the glass, a polished brass handle wheel at the front, a short curved rail to lean on.', 1.3, 'h', 7000],
  backbar: ['A long back bar for a cosy space station cantina, seen from the front: a tall dark walnut cabinet with three rows of glass shelves full of coloured bottles, a long tarnished mirror behind the middle shelves, brass rails and small amber lamps under each shelf, closed cupboards along the bottom, a row of hanging glasses.', 5.4, 'w', 10000],
  bronze: ['A bronze sculpture for a garden fountain: a graceful human figure in a flowing long coat standing on a round rock, one arm raised to hold up a small sphere with a ring around it like a little planet, the figure gazing up at it, warm aged bronze with green patina in the folds, no face details.', 2.4, 'h', 8000],
  telescope: ['A handsome brass refracting telescope on a heavy wooden tripod for a space station observation gallery: a long tapered polished brass tube with a dew shield, a small finder scope along its side, a geared mount with little hand wheels, an eyepiece on an angled diagonal, dark walnut legs with brass feet and a brass spreader tray.', 2, 'h', 6000],
};

export const BUILDINGS = {};
export const HOME_PIECES = {};
for (const [piece, [prompt, metres, along, tris]] of Object.entries(PIECES)) {
  const name = `concourse-${piece}`;
  BUILDINGS[name] = { prompt, look: LOOK, shot: OBJECT, metres, along, tris, tex: 1024, split: true, lod: false, out: `models/universe/home/home/${piece}.glb` };
  HOME_PIECES[name] = piece;
  // (its light cut for the low level, from the same tasks: maps half the size, fewer triangles)
  BUILDINGS[`${name}lo`] = { ...BUILDINGS[name], tris: Math.round(tris * LIGHT), tex: 512, out: BUILDINGS[name].out.replace('.glb', 'lo.glb') };
  // (and its high-detail cut for the high and ultra levels, the same tasks: Meshy’s maps as they came, 2,048)
  BUILDINGS[`${name}hq`] = { ...BUILDINGS[name], tex: 2048, out: BUILDINGS[name].out.replace('.glb', 'hq.glb') };
}
