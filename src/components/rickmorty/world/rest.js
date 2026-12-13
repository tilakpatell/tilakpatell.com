// The world at rest under a panel. While the list of things to do, the
// wardrobe, the dial or an episode's card is open over C-137 its clock
// stands (./RmWorld.jsx's `held`), so every frame it drew was the same
// picture: the scene, each figure's line, the bloom, all again. This says
// when a held frame may go undrawn: the frame before it was held and drawn,
// and nothing the picture is made from differs (the key: the area, where he
// and the camera are, the canvas's size and sharpness, the look he wears,
// what's loaded). The canvas keeps the frame it last showed.
//
//   createRest() → {
//     still(held, key) → may this frame go undrawn?
//     drawn(key)       a held frame was drawn with this key
//     missed()         it was asked for and not drawn (shaders still compiling): ask again
//     touch()          something changed that no key holds: draw the next one
//   }
// A key is an array of numbers, strings and things compared by identity; the
// caller may fill the same array every frame (a copy is kept).

export function createRest() {
  let last = null; // the key of the held frame last drawn; null: none
  const kept = [];
  const same = (key) => {
    if (key.length !== kept.length) return false;
    for (let i = 0; i < key.length; i++) if (!Object.is(key[i], kept[i])) return false;
    return true;
  };
  return {
    still(held, key) {
      if (!held) {
        last = null;
        return false;
      }
      return last !== null && same(key);
    },
    drawn(key) {
      kept.length = key.length;
      for (let i = 0; i < key.length; i++) kept[i] = key[i];
      last = kept;
    },
    missed() {
      last = null;
    },
    touch() {
      last = null;
    },
  };
}
