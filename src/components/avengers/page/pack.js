// What the Doomsday page fetches: the install's list (scripts/packs.mjs, src/runtime/install.js); scripts/pack-check.mjs fails when its source names an asset this misses.
// The page draws its sky, its clock and its strands in code, so its pack is its own chunks, the lettering's font and the soundboard's clips.
export const PACK = {
  id: '/avengers',
  pages: ['src/pages/Avengers.jsx'], // page modules: the build adds their JS/CSS chunks
  src: ['src/components/avengers/page', 'src/components/avengers/clock', 'src/pages/Avengers.jsx'], // where its source is (files or folders, repo-relative): pack-check scans these
  urls: [
    '/audio/clips/hulk-smash.mp3',
    '/audio/clips/puny-god.mp3',
    '/audio/clips/avengers-assemble.mp3',
    '/audio/clips/i-am-iron-man.mp3',
    '/audio/clips/i-can-do-this-all-day.mp3',
    '/audio/clips/i-am-groot.mp3',
    '/audio/clips/wakanda-forever.mp3',
    '/audio/clips/we-have-a-hulk.mp3',
    '/audio/clips/hes-adopted.mp3',
    '/audio/clips/mr-stark-i-dont-feel-so-good.mp3',
    '/audio/clips/i-am-inevitable.mp3',
    '/audio/clips/small-price-to-pay-for-salvation.mp3',
    '/audio/clips/fine-ill-do-it-myself.mp3',
    '/audio/clips/hulk-roar.mp3',
    '/audio/clips/snap.mp3',
    '/audio/clips/marvel-opening.mp3',
  ], // single files: the archive's soundboard (src/lib/clips.js)
  globs: [], // folders: `*` within a folder, `**` any depth
  computed: [], // folders the source only builds paths in
};
