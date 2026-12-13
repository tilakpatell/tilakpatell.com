// C-137's sounds: the synthesised ones ../../games/gameAudio has, played by
// name. The module is fetched once, with the first sound, and kept: a sound
// asked for while it loads plays when it's there; nothing if it won't load.
//
//   sound(name)   soundReady() → a promise, once it's there (for the tests)
let lib = null;
let loading = null;
const load = () =>
  (loading ??= import('../../games/gameAudio')
    .then((g) => (lib = g))
    .catch(() => {
      loading = null; // (offline a moment: the next sound tries again)
    }));
export const sound = (name) => {
  if (lib) return void lib[name]?.();
  load().then(() => lib?.[name]?.());
};
export const soundReady = () => load();
