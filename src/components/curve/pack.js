// What the Curve fetches (models, textures, skies, sound): the install's list (scripts/packs.mjs, src/runtime/install.js); scripts/pack-check.mjs fails when its source names an asset this misses.
export const PACK = {
  id: '/curve',
  mb: 27, // Both detail levels together. The first visit takes one (WORLD_MB).
  pages: ['src/pages/Curve.jsx'], // page modules: the build adds their JS/CSS chunks
  src: ['src/components/curve', 'src/pages/Curve.jsx'], // where its source is (files or folders, repo-relative): pack-check scans these
  urls: [
    '/games/meshy/cruiser.glb',
    '/games/meshy/cruiser.lo.glb',
    '/games/meshy/cruiser-plasma.bin',
    '/games/meshy/cruiser-hq.webp',
    // The default seated crew comes through universe/shipLoad, outside this pack's source scan.
    '/games/meshy/rick.glb',
    '/games/meshy/rick.lo.glb',
    '/games/meshy/rick-sit.glb',
    '/games/meshy/rick-walk.glb',
    '/games/meshy/morty.glb',
    '/games/meshy/morty.lo.glb',
    '/games/meshy/morty-sit.glb',
    '/games/meshy/morty-walk.glb',
    '/games/meshy/clips-drink.glb',
    '/games/meshy/clips-scared.glb',
    '/games/meshy/saucer.glb',
    '/models/c137/rm/citadel-exterior.glb', // (the Citadel, as the map draws it: universe/citadelModel.js)
    '/models/c137/rm/gazorp-ship.glb', // (the Gazorpians' ship, the Curve's traffic and hunters: fleet.js)
  ], // single files
  globs: [], // folders: `*` within a folder, `**` any depth
};
