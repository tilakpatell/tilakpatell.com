// The Tiffin House's kitchen props (src/components/dickansh/tiffin/house.js),
// made with Meshy (meshy.ai, the site owner's account) in place of the shapes
// built in code that stood for them along the kitchen's back wall: the rice
// sacks (scaled spheres) and what fills the vegetable crates (spheres in a
// box). The crates themselves are Poly Haven's plastic crate (tiffin/crate.glb,
// about 0.30 × 0.41 m and 0.26 m high), so the onions and tomatoes are made
// as heaps to sit in it. Drawn from words first, a concept image, then a
// textured model from it, by scripts/meshy-galaxy-buildings.mjs in its format,
// into public/models/dickansh/tiffin/<name>.glb, stood on y = 0 at its size.
// Prompts name the thing only: no people, no names, no text. Their tasks go
// in scripts/meshy-tiffin-tasks.json (MESHY_TASKS).
//
//   MESHY_TASKS=scripts/meshy-tiffin-tasks.json MESHY_REVIEW=lab/meshy/tiffin node --env-file=.env.local scripts/meshy-galaxy-buildings.mjs <step> <kind …>
//
// Seen from the hall through the pass and from the stations, a few metres off.

const LOOK = 'Highly detailed realistic 3D game asset, South Indian restaurant kitchen, sharp physically based textures, believable materials, true to life.';
const SHOT = 'The whole object in frame, three-quarter view, isolated on a plain light grey background, evenly lit, no people, no text, no logos, no container, no ground, no shadow.';
const prop = (name, prompt, metres, along, tris, more = {}) => [`dk-tiffin-${name}`, { prompt, look: LOOK, shot: SHOT, metres, along, tris, tex: 1024, split: true, lod: false, ...more, out: `models/dickansh/tiffin/${name}.glb` }];

export const BUILDINGS = Object.fromEntries([
  // the rice sacks against the back wall, drawn three times
  prop('ricesack', 'A full burlap rice sack standing upright, its coarse woven jute bulging with grain, the top gathered and tied with twine, a little dusty, a few grains of white rice caught in the weave.', 0.75, 'h', 5000),
  // what fills a vegetable crate: a heap shaped to sit in the crate, its top rounded over the rim
  prop('onions', 'A low rectangular heap of whole red onions, about forty of them piled together with papery purple-red skins and dry root ends, flat-bottomed and rectangular in plan so it fits inside a crate, rounded on top.', 0.4, 'w', 6000),
  prop('tomatoes', 'A low rectangular heap of whole ripe red tomatoes, about forty of them piled together, glossy skins with small green stems, flat-bottomed and rectangular in plan so it fits inside a crate, rounded on top.', 0.4, 'w', 6000),
]);
