// What Invincible fetches (models, textures, skies, sound): the install's list (scripts/packs.mjs, src/runtime/install.js); scripts/pack-check.mjs fails when its source names an asset this misses.
// The page draws everything in code, so its pack is its own chunks and the lettering's font.
export const PACK = {
  id: '/invincible',
  pages: ['src/pages/Invincible.jsx'], // page modules: the build adds their JS/CSS chunks
  src: ['src/components/invincible', 'src/pages/Invincible.jsx'], // where its source is (files or folders, repo-relative): pack-check scans these
  urls: [], // single files
  globs: [], // folders: `*` within a folder, `**` any depth
  computed: [], // folders the source only builds paths in
};
