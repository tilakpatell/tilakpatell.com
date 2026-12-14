// What the Curve fetches (models, textures, skies, sound): the install's list (scripts/packs.mjs, src/runtime/install.js); scripts/pack-check.mjs fails when its source names an asset this misses.
export const PACK = {
  id: '/curve',
  pages: ['src/pages/Curve.jsx'], // page modules: the build adds their JS/CSS chunks
  src: ['src/components/curve', 'src/pages/Curve.jsx'], // where its source is (files or folders, repo-relative): pack-check scans these
  urls: [
    '/games/meshy/cruiser.glb',
    '/games/meshy/cruiser.lo.glb',
    '/games/meshy/cruiser-plasma.bin',
    '/games/meshy/cruiser-hq.webp',
    '/games/meshy/saucer.glb',
    '/models/c137/rm/citadel-exterior.glb', // (the Citadel, as the map draws it: universe/citadelModel.js)
    '/models/c137/rm/gazorp-ship.glb', // (the Gazorpians' ship, the Curve's traffic and hunters: fleet.js)
  ], // single files
  globs: [], // folders: `*` within a folder, `**` any depth
};
