// The planet flight's wonders (expanse/flight/wonderScene.js), made with
// Meshy (meshy.ai, the site owner's account) in place of the shapes built in
// code that stood for them: a stone arch, the bones of a giant, a ring of
// standing stones, fallen columns and a floating isle. Each is drawn from
// words first, a concept image, then a textured model from it, by
// scripts/meshy-galaxy-buildings.mjs in its format (that script's header has
// the fields), into public/models/flight/wonders/<kind>.glb; the flight fits
// each to the shape it stands in for and tints it the planet's colour, so its
// own colours are pale and plain. Their tasks go in
// scripts/meshy-wonders-tasks.json (MESHY_TASKS).
//
//   MESHY_TASKS=scripts/meshy-wonders-tasks.json MESHY_REVIEW=lab/meshy/wonders node scripts/meshy-galaxy-buildings.mjs <step> <kind …>
//
// A wonder is seen from the air, a few to a cell, so it has triangles enough
// for its silhouette and one 1K set of maps. Their light copies are not this
// pipeline's (lod: false): scripts/wonder-lod.mjs cuts them from the models.

const LOOK = 'Highly detailed realistic 3D game asset, a natural landmark for an alien planet, sharp physically based textures, weathered believable materials, pale neutral colours.';
const SHOT = 'The whole object in frame, three-quarter view from a little above, isolated on a plain light grey background, evenly lit, no text, no shadow, no people, no plants.';
const wonder = (prompt, tris, name) => ({ prompt, look: LOOK, shot: SHOT, metres: 1, along: 'w', tris, tex: 1024, split: true, lod: false, out: `models/flight/wonders/${name}.glb` });

export const BUILDINGS = {
  'w-arch': wonder('A huge natural stone arch: a single thick curved span of pale weathered sandstone standing on two broad legs, eroded layered rock strata, cracks and fallen boulders at its feet, on a small flat patch of the same rock.', 8000, 'arch'),
  'w-bones': wonder('The skeleton of a colossal ancient beast lying on the ground: a long spine of vertebrae with tall curved ribs arching up from it like a ribcage, a great horned skull at one end, bleached ivory bone, cracked and weathered, half sunk in a little sand.', 9000, 'bones'),
  'w-henge': wonder('A ring of ancient standing stones: ten tall rough-hewn grey monoliths standing in a circle, a few with flat lintel stones laid across their tops, one fallen, an altar slab in the middle, weathered lichen-spotted pale stone, on a round patch of bare ground.', 8000, 'henge'),
  'w-colonnade': wonder('The ruins of an ancient colonnade: two rows of tall fluted pale marble columns, broken off at different heights, one toppled lying on its side in pieces, a cracked stone floor platform under them, a fragment of a lintel still on two columns, weathered and chipped.', 9000, 'colonnade'),
  'w-isle': wonder('A floating island: a chunk of pale rock and earth shaped like an upside-down cone, its jagged underside tapering to a point with roots and small rocks hanging off it, a flat grassy top with a few boulders, cracked layered rock strata on its sides.', 8000, 'isle'),
};
