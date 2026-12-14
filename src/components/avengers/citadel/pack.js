// What the Citadel at the End of Time fetches: the install's list (scripts/packs.mjs, src/runtime/install.js); scripts/pack-check.mjs fails when its source names an asset this misses.
// Its 22 Meshy models' three cuts (./world/places.js names them, lib/three/gen3d builds the address), Spider-Man and his clips (./world/hero.js, through the compound's Sketchfab manifest) and the galaxy's rock scan (./world/rock.js); the sky, the asteroid and the hall's shell are made in code.
export const PACK = {
  id: '/avengers/citadel',
  pages: ['src/pages/MarvelCitadel.jsx'], // page modules: the build adds their JS/CSS chunks
  src: ['src/components/avengers/citadel', 'src/pages/MarvelCitadel.jsx'], // where its source is (files or folders, repo-relative): pack-check scans these
  urls: ['/models/marvel/spiderman.glb', '/models/sketchfab/avengers/manifest.json', '/models/sketchfab/avengers/spiderman-moves.glb'], // single files
  globs: ['/models/gen3d/mv-*.glb', '/cc0/galaxy/rock/*'], // folders: `*` within a folder, `**` any depth
  computed: ['/models/gen3d', '/cc0/galaxy'], // folders the source only builds paths in
};
