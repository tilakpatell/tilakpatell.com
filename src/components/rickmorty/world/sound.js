// C-137's sounds: the synthesised ones ../../games/gameAudio has, fetched
// with the first and played by name; nothing if it won't load.
export const sound = (name) =>
  import('../../games/gameAudio')
    .then((g) => g[name]?.())
    .catch(() => {});
