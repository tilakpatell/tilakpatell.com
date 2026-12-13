// His photos in the Tiffin House (../photowall.js; the house is the family's,
// ../names.js `family`): a plain gilt frame of him on the hall's wall between,
// left of the pass past the calendar, at eye height; and over the pass on the
// kitchen's side, where a cook at work looks up, a wider one for the photo
// of him at a stove (`kitchen`). The hall's frame stands on the far side of
// the pass from the deity's picture, its garland and its lamp, and has none
// of its own: a photo of a person garlanded, or by a lit lamp, reads as a
// memorial. Both frames are one picture, so one draw between them; each
// shows a painted stand-in (../housekit.js's scenes) until his photos open,
// and wherever none of the kind it takes is sealed.
//
// hangPhotos(k, { F, MID, t }) → [things to let go of] — on the house's kit

import * as THREE from 'three';
import { cellOf, photoCell, photoTexture } from '../housekit';
import { createPhotoWall } from '../photowall';
import { TIFFIN } from './plan';

// where, along the wall between (z), and how big (w × h, m), bottom edge over the floor (y)
export const FRAMES = {
  hall: { z: TIFFIN.pass[1] + 2.75, y: 1.5, w: 0.42, h: 0.54, use: ['portrait', 'wall'] },
  kitchen: { z: (TIFFIN.pass[0] + TIFFIN.pass[1]) / 2, y: TIFFIN.passLintel + 0.75, w: 0.72, h: 0.5, use: ['kitchen'] },
};

export function hangPhotos(k, { F, MID, t }) {
  const wall = createPhotoWall({ slots: 2, use: ['portrait', 'wall'], standIn: photoTexture(), standInCell: (i) => photoCell(i ? 5 : 1) });
  const mat = k.mat('tf-his-photos', { map: wall.texture, roughness: 0.55, emissive: 0xffffff, emissiveMap: wall.texture, emissiveIntensity: 0.18 });
  const gilt = k.mat('tf-hall-gilt', { color: 0xc9952e, metalness: 1, roughness: 0.4 });
  const own = [wall];
  const hang = (f, side) => {
    // side −1: the hall's face of the wall between, facing the hall; +1: the kitchen's
    const face = MID + side * (t + 0.02);
    const yaw = side < 0 ? -Math.PI / 2 : Math.PI / 2;
    const yc = F + f.y + f.h / 2;
    k.add('box', gilt, { p: [face + side * 0.015, yc, f.z], s: [0.03, f.h + 0.08, f.w + 0.08] });
    const plane = cellOf(new THREE.PlaneGeometry(f.w, f.h), wall.cell(f.w, f.h, f.use));
    own.push(plane);
    k.addGeo(plane, mat, { p: [face + side * 0.032, yc, f.z], r: [0, yaw, 0] });
  };
  hang(FRAMES.hall, -1);
  hang(FRAMES.kitchen, 1);
  return own;
}
