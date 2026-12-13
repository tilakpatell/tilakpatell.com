// The secret world's terraces' furniture that no CC0 model does well
// (src/components/dickansh/foyer.js, cafe.js, stall.js), to be made with Meshy
// (meshy.ai, the site owner's account) in place of the shapes built in code
// that stand for them: the picture hall's projector, the net centre's water
// cooler and monitor, the towel stall's sewing machine. Each is drawn from
// words first, a concept image, then a textured model from it, by
// scripts/meshy-galaxy-buildings.mjs in its format (that script's header has
// the fields), into public/models/dickansh/terrace/<kind>.glb, stood on y = 0
// at its real size. Prompts name the thing only: no people, no names, no
// text. Their tasks go in scripts/meshy-terraces-tasks.json (MESHY_TASKS).
//
//   MESHY_TASKS=scripts/meshy-terraces-tasks.json MESHY_REVIEW=lab/meshy/terraces node scripts/meshy-galaxy-buildings.mjs <step> <kind …>
//
// Written 2026-12-13 and not yet run: the account had 1 credit, and a model
// costs about 36 (an image, then image to 3D). Once made, each goes in where
// its code-built shape stands, above the low tier (the code's shape stays the
// low tier's), as terrace.js's standModel does for the stools; the monitor
// keeps the screen the page draws as a plane of its own over its glass.

const LOOK = 'Highly detailed realistic 3D game asset, small-town India in the early 2000s, sharp physically based textures, believable worn materials, true to life.';
const SHOT = 'The whole object in frame, three-quarter view, isolated on a plain light grey background, evenly lit, no people, no text, no logos, no ground, no shadow.';
const prop = (name, prompt, metres, along, tris, more = {}) => [`dk-terrace-${name}`, { prompt, look: LOOK, shot: SHOT, metres, along, tris, tex: 1024, split: true, lod: false, ...more, out: `models/dickansh/terrace/${name}.glb` }];

export const BUILDINGS = Object.fromEntries([
  // the picture hall's projector in its booth (foyer.js), seen from two to five metres
  prop(
    'projector',
    'A vintage 35 mm cinema projector on a heavy cast-iron pedestal: a boxy projector head with a long brass-ringed lens at its front, a tall lamphouse behind it with a round chimney flue and cooling louvres, a large round film reel housing above the head and another below it, painted in a hammered green enamel worn at the edges, chrome knobs and levers.',
    3.3,
    'h',
    14000,
    { tex: 2048 },
  ),
  // the net centre's water cooler (cafe.js NET.cooler), seen from a metre or two
  prop('cooler', 'An office water dispenser: a cream plastic cabinet with a blue and a red push tap at its front over a small drip tray, a large upturned blue plastic water bottle sitting in its top, scuffed and a little yellowed.', 1.6, 'h', 6000),
  // a beige CRT monitor (cafe.js crt), its glass dark: the page's screen is laid over it
  prop('monitor', 'A beige 17-inch CRT computer monitor from around 2002: a deep rounded plastic case narrowing to its back, a dark curved glass screen inside a thick bezel, a small power button and a green light on its chin, on a short swivel foot, the plastic a little yellowed.', 0.45, 'h', 5000),
  // the towel stall's treadle sewing machine on its iron stand (stall.js STALL.machine)
  prop('sewing', 'A black cast-iron treadle sewing machine with gold decals on its arm, sitting on a worn wooden table top over an ornate black wrought-iron stand with a big flywheel and a wide foot treadle.', 1.05, 'h', 9000),
]);
