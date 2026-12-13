// The home stations’ things to do (the things-to-do lane, places/homeDo.js):
// what a visitor stops at to use, made with Meshy (meshy.ai, the site
// owner’s account, the key given for the home stations’ insides,
// 2026-12-13). In scripts/meshy-home.mjs’s format and its three cuts
// (<piece>hq.glb, <piece>.glb, <piece>lo.glb, from the one model task), into
// public/models/universe/home/do/, run through the galaxy’s script as a
// lane named on its command line; the task ids are kept in
// scripts/meshy-home-do-tasks.json, so nothing is paid for twice.
//
//   breaker   the Terminal’s breaker box on its wall, its slot empty: the
//             lever in it is built in code (home/terminalScene.js), since it
//             is thrown
//
//   MESHY_LANE=scripts/meshy-home-do.mjs MESHY_TASKS=scripts/meshy-home-do-tasks.json MESHY_REVIEW=lab/meshy/home-do \
//     MESHY_API_KEY="$(grep '^MESHY_API_KEY=' .env.local | cut -d= -f2-)" node scripts/meshy-galaxy-buildings.mjs <step> <name …>
//
// DO_PIECES → { [name]: piece }, the names as the scripts know them (home-do-<piece>)

const LIGHT = 0.6; // a light cut’s share of the full one’s triangles

const LOOK =
  'Highly detailed realistic 3D game asset for a premium space station interior: clean hard-surface sci-fi design, graphite and gunmetal panels, brushed metal trim, believable physically based materials, crisp detail that holds up close.';
const OBJECT = 'The whole object in frame, seen straight on from the front and very slightly above, isolated on a plain light grey background, evenly lit, no people, no text, no letters, no logos, no floor, no wall, nothing else.';

// piece → [the words, `metres`, `along`, triangles]
const PIECES = {
  breaker: [
    'A heavy industrial electrical breaker switch box for the wall of a space station server room: a tall flat rectangular gunmetal steel enclosure with softly rounded corners, a raised front plate held by four chunky corner bolts, a deep dark vertical recessed slot down the middle of the front plate that is empty, with no lever and no handle in it, a band of yellow and black diagonal hazard stripes across the bottom of the front plate, a small round glass indicator lens near the top, two thick armoured cable conduits leaving its top edge, small cooling vents on its sides.',
    0.95,
    'h',
    2500,
  ],
};

export const BUILDINGS = {};
export const DO_PIECES = {};
for (const [piece, [prompt, metres, along, tris]] of Object.entries(PIECES)) {
  const name = `home-do-${piece}`;
  BUILDINGS[name] = { prompt, look: LOOK, shot: OBJECT, metres, along, tris, tex: 1024, split: true, lod: false, out: `models/universe/home/do/${piece}.glb` };
  DO_PIECES[name] = piece;
  BUILDINGS[`${name}lo`] = { ...BUILDINGS[name], tris: Math.round(tris * LIGHT), tex: 512, out: BUILDINGS[name].out.replace('.glb', 'lo.glb') };
  BUILDINGS[`${name}hq`] = { ...BUILDINGS[name], tex: 2048, out: BUILDINGS[name].out.replace('.glb', 'hq.glb') };
}
