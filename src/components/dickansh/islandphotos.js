// A few of his photos among the island's film stills: in the near ring of
// gilt frames (./universe.js's, the stills of the films he loves), every
// fifth still gives way to a photo of him once his photos have opened, and
// goes back to its film still when they're let go, or where no photo of the
// kind is sealed. Each still is already its own picture in its own frame, so
// a photo costs no draw: it's the same mesh with another map, the three
// photos one atlas (../photowall.js) cover-cropped to the stills' 16:9
// round each photo's focus.
//
// hangIslandPhotos(pics, { every, from }) → { dispose } — pics: the ring's
//   turning pictures, [{ pic }] (a mesh each, its material's map the still)
// slotsOf(n, every, from) → the indices that take a photo: pure, tested

import { createPhotoWall } from './photowall';

export const slotsOf = (n, every = 5, from = 2) => Array.from({ length: n }, (_, i) => i).filter((i) => i >= from && (i - from) % every === 0);

export function hangIslandPhotos(pics, { every = 5, from = 2 } = {}) {
  const at = slotsOf(pics.length, every, from);
  if (!at.length) return { dispose() {} };
  const mats = at.map((i) => pics[i].pic.material);
  const stills = mats.map((m) => m.map);
  let views = [];
  const wall = createPhotoWall({
    slots: at.length,
    use: ['wall', 'portrait'],
    onPaint(shown) {
      shown.forEach((on, k) => {
        mats[k].map = on ? views[k] : stills[k];
        mats[k].needsUpdate = true;
      });
    },
  });
  // (a still is 16:9; the frame's own shape, so the photo fills it)
  views = at.map(() => wall.view(wall.cell(16, 9)));
  return {
    dispose() {
      mats.forEach((m, k) => (m.map = stills[k]));
      wall.dispose();
    },
  };
}
