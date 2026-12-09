// Dickansh's temple gate's props (src/components/dickansh/gateway.js and the
// files beside it), made with Meshy (meshy.ai, the site owner's account) in
// place of the shapes built in code that stood for them: the tiffin cart,
// the banana plants at the door, the flag mast and the porch's bell. Each is
// drawn from words first, a concept image, then a textured model from it, by
// scripts/meshy-galaxy-buildings.mjs in its format (that script's header has
// the fields), into public/models/dickansh/gate/<kind>.glb, stood on y = 0
// at its real size. Prompts name the thing only: no people, no names, no
// text. Their tasks go in scripts/meshy-gate-tasks.json (MESHY_TASKS).
//
//   MESHY_TASKS=scripts/meshy-gate-tasks.json MESHY_REVIEW=lab/meshy/gate node --env-file=.env.local scripts/meshy-galaxy-buildings.mjs <step> <kind …>
//
// A prop here is seen from a few metres at eye height, so it has the
// triangles its silhouette wants and one 1K or 2K set of maps; the mast,
// ten metres tall and seen across the courtyard, gets a light copy too.

const LOOK = 'Highly detailed realistic 3D game asset, South Indian temple festival, sharp physically based textures, believable worn materials, true to life.';
const SHOT = 'The whole object in frame, three-quarter view, isolated on a plain light grey background, evenly lit, no people, no text, no logos, no ground, no shadow.';
const prop = (name, prompt, metres, along, tris, more = {}) => [`dk-${name}`, { prompt, look: LOOK, shot: SHOT, metres, along, tris, tex: 1024, split: true, lod: false, ...more, out: `models/dickansh/gate/${name}.glb` }];

export const BUILDINGS = Object.fromEntries([
  // the tiffin cart in the courtyard (festival.js CART), seen from three to six metres
  prop(
    'cart',
    'A South Indian street-food pushcart: a wooden counter on two large spoked cart wheels and a pair of push handles, its front panel painted teal-blue, a red and white striped cloth awning on four thin wooden poles, a round black iron tawa griddle on the counter, a few small steel tins and a stack of steel plates, a little worn and stained from use.',
    2.7,
    'w',
    12000,
    { tex: 2048 },
  ),
  // the banana plants either side of the door (festival.js PLANTS), drawn twice
  prop('banana', 'A young banana plant standing upright: a pale green fibrous stem of overlapping sheaths, seven long broad bright green leaves arching out and over from its top, a few torn along their ribs, a hanging bunch of small green bananas and a dark purple banana flower bud below it.', 3.2, 'h', 8000),
  // the flag mast by the path (festival.js MAST), ten metres tall
  prop(
    'mast',
    'A South Indian temple flag mast, a dhwajastambham: a tall slender polished brass-clad pole rising from a square carved granite base of two steps, banded with rings along its height, three short brass arms near its top each hung with small bells, a small brass finial on the very top.',
    10.4,
    'h',
    9000,
    { lod: true },
  ),
  // the bell in the porch (mandapam.js's bell), seen from a metre or two
  prop('bell', 'A cast-brass South Indian temple bell hanging from a short brass chain of oval links: a tall flared bell with moulded rings round its shoulder and lip, a small figure of a bull on its top where the chain meets it, warm polished brass darkened in the hollows.', 1.2, 'h', 6000),
]);
