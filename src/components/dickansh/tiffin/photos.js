// His photos in the Tiffin House (../photowall.js; the house is the family's,
// ../names.js `family`): a plain gilt frame of him on the hall's wall between,
// left of the pass past the calendar, at eye height; and over the pass on the
// kitchen's side, where a cook at work looks up, a wider one for the photo
// of him at a stove (`kitchen`). The hall's frame stands on the far side of
// the pass from the deity's picture, its garland and its lamp, and has none
// of its own: a photo of a person garlanded, or by a lit lamp, reads as a
// memorial. And in the hall, where the family's own pictures go up in a
// tiffin centre: three over the south tables past the wash basin, a tall one
// between two smaller (`south`), and one on the front wall's inside by the
// north tables (`front`), each by a window or a table, none by a lamp or a
// garland. And out on the court, under the sunshade at each end of the
// front, a framed print of him to either side of the windows (`outside`), as
// a shop puts its own up by its door. Every frame is one picture, so one draw between them all; each
// shows a painted stand-in (../housekit.js's scenes) until his photos open,
// and wherever none of the kind it takes is sealed.
//
// hangPhotos(k, { F, MID, t, group }) → [things to let go of] — the gilt frames on the house's
//   kit; the photos in them one mesh of their own in `group`, PHOTOS_AWAY: its bounds span the
//   hall, and merged in the kit it was drawn at every station, which sees none of them (each
//   looks down at its worktop): ./run.js puts it out of sight there

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cellOf, photoCell, photoTexture } from '../housekit';
import { createPhotoWall } from '../photowall';
import { TIFFIN } from './plan';

// where, along the wall between (z), and how big (w × h, m), bottom edge over the floor (y)
export const FRAMES = {
  hall: { z: TIFFIN.pass[1] + 2.75, y: 1.5, w: 0.42, h: 0.54, use: ['portrait', 'wall'] },
  kitchen: { z: (TIFFIN.pass[0] + TIFFIN.pass[1]) / 2, y: TIFFIN.passLintel + 0.75, w: 0.72, h: 0.5, use: ['kitchen'] },
};
// the hall's other walls (x along the south wall; z along the front's inside)
const [X0, , Z0, Z1] = TIFFIN.box;
export const PHOTOS_AWAY = 'tiffin-photos-hall';
export const WALL_FRAMES = [
  { wall: 'south', x: 31.25, y: 1.62, w: 0.36, h: 0.46, use: ['portrait', 'wall'] },
  { wall: 'south', x: 31.85, y: 1.5, w: 0.5, h: 0.7, use: ['standing', 'portrait', 'wall'] },
  { wall: 'south', x: 32.45, y: 1.62, w: 0.36, h: 0.46, use: ['wall'] },
  { wall: 'front', z: (TIFFIN.windows[1][1] + Z1) / 2, y: 1.45, w: 0.6, h: 0.44, use: ['wall'] },
  { wall: 'outside', z: (Z0 + TIFFIN.windows[0][0]) / 2, y: 1.2, w: 0.56, h: 0.74, use: ['standing', 'portrait', 'wall'] },
  { wall: 'outside', z: (TIFFIN.windows[1][1] + Z1) / 2, y: 1.2, w: 0.56, h: 0.74, use: ['portrait', 'wall'] },
];

export function hangPhotos(k, { F, MID, t, group }) {
  const wall = createPhotoWall({ slots: 2 + WALL_FRAMES.length, use: ['portrait', 'standing', 'wall'], standIn: photoTexture(), standInCell: (i) => photoCell([1, 5, 2, 3, 4, 6, 7, 0][i] ?? 1) });
  const mat = k.mat('tf-his-photos', { map: wall.texture, roughness: 0.55, emissive: 0xffffff, emissiveMap: wall.texture, emissiveIntensity: 0.18 });
  const gilt = k.mat('tf-hall-gilt', { color: 0xc9952e, metalness: 1, roughness: 0.4 });
  const own = [wall];
  const away = [];
  const m4 = new THREE.Matrix4();
  const lay = (plane, p, yaw) => away.push(plane.clone().applyMatrix4(m4.compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), new THREE.Vector3(1, 1, 1))));
  const hang = (f, side) => {
    // side −1: the hall's face of the wall between, facing the hall; +1: the kitchen's
    const face = MID + side * (t + 0.02);
    const yaw = side < 0 ? -Math.PI / 2 : Math.PI / 2;
    const yc = F + f.y + f.h / 2;
    k.add('box', gilt, { p: [face + side * 0.015, yc, f.z], s: [0.03, f.h + 0.08, f.w + 0.08] });
    const plane = cellOf(new THREE.PlaneGeometry(f.w, f.h), wall.cell(f.w, f.h, f.use));
    own.push(plane);
    lay(plane, [face + side * 0.032, yc, f.z], yaw);
  };
  hang(FRAMES.hall, -1);
  hang(FRAMES.kitchen, 1);
  // (the south wall's face looks down +z, the front's inside down +x, its outside down −x)
  for (const f of WALL_FRAMES) {
    const yc = F + f.y + f.h / 2;
    const south = f.wall === 'south';
    const out = f.wall === 'outside' ? -1 : 1;
    const at = (off) => (south ? [f.x, yc, Z0 + t + off] : [X0 + out * (t + off), yc, f.z]);
    // (outside, the frame stands off the dado and the plaster on its own batten: 2 cm deeper)
    const deep = out < 0 ? 0.05 : 0.03;
    k.add('box', gilt, { p: at(deep / 2), s: south ? [f.w + 0.08, f.h + 0.08, deep] : [deep, f.h + 0.08, f.w + 0.08] });
    const plane = cellOf(new THREE.PlaneGeometry(f.w, f.h), wall.cell(f.w, f.h, f.use));
    own.push(plane);
    lay(plane, at(deep + 0.002), south ? 0 : out * (Math.PI / 2));
  }
  const geo = mergeGeometries(away, false);
  for (const g of away) g.dispose();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = PHOTOS_AWAY;
  group.add(mesh);
  own.push(geo);
  return own;
}
