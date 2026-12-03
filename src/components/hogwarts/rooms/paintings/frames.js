// The frames round the castle’s pictures, made into a room’s kit (merged
// with its statics, so a hundred frames are a few draws): a moulded gilt
// frame (a hollow, a roll and a bead, carried round and mitred), a dark oak
// one with a gilt slip inside it, a narrow black one for a print, a gilt oval,
// and for a tapestry no frame but an iron rod it hangs from, finials at its
// ends. Each has a dark back behind the picture, so no wall shows round it.
//
//   framePicture(kit, { at, ry, w, h, frame }) (at: the picture’s middle, its face on the wall)

import * as THREE from 'three';
import { sweep } from '../parts/stone';

// sections [out, proud] as fractions of the frame’s width
const GILT = [[-0.06, 0], [1, 0], [1, 0.28], [0.82, 0.5], [0.6, 0.3], [0.34, 0.56], [0.12, 0.34], [-0.06, 0.4]];
const OAK = [[-0.04, 0], [1, 0], [1, 0.22], [0.9, 0.36], [0.3, 0.36], [0.16, 0.26], [-0.04, 0.26]];
const SLIP = [[-0.02, 0], [1, 0], [1, 0.5], [0.4, 0.8], [-0.02, 0.6]];
const EBONY = [[-0.05, 0], [1, 0], [1, 0.4], [0.5, 0.62], [-0.05, 0.5]];

const rectPath = (a, b) => [[0, -b], [-a, -b], [-a, b], [a, b], [a, -b], [0, -b]];
const ovalPath = (a, b, n = 36) => Array.from({ length: n + 1 }, (_, i) => [Math.sin((i / n) * Math.PI * 2) * a, -Math.cos((i / n) * Math.PI * 2) * b]);

// (gilt wears the kit’s metal scan over its gold on mid and high: rubbed on the rolls, darker in the hollows;
// low keeps the plain gold)
const giltOf = (kit) => (kit.tier === 'low' ? 'gold' : kit.paint('#cfa64a', { rough: 0.3, metal: 1, scan: 'metal', metres: 0.35, strength: 0.5 }));

export function framePicture(kit, { at, ry = 0, w, h, frame = 'gilt' }) {
  const a = w / 2;
  const b = h / 2;
  const back = (d) => [at[0] - Math.sin(ry) * d, at[1], at[2] - Math.cos(ry) * d];
  if (frame === 'rod') {
    // (a tapestry: an iron rod a little wider than it, on two brackets, a knob at each end)
    const iron = kit.mat('iron');
    const top = at[1] + b + 0.04;
    const [x, , z] = back(-0.06);
    kit.add(iron, new THREE.CylinderGeometry(0.022, 0.022, w + 0.3, 8), { at: [x, top, z], ry, rz: Math.PI / 2 });
    for (const s of [-1, 1]) {
      const ex = x + Math.cos(ry) * s * (a + 0.17);
      const ez = z - Math.sin(ry) * s * (a + 0.17);
      kit.add(kit.mat('brass'), new THREE.SphereGeometry(0.045, 10, 8), { at: [ex, top, ez] });
    }
    kit.add(kit.paint('#14100c', { rough: 1 }), new THREE.BoxGeometry(w, h, 0.015), { at: back(0.012), ry });
    return;
  }
  const t = frame === 'ebony' ? Math.min(0.07, 0.035 + Math.max(w, h) * 0.02) : frame === 'oak' ? Math.min(0.16, 0.07 + Math.max(w, h) * 0.05) : Math.min(0.2, 0.08 + Math.max(w, h) * 0.05);
  const scaled = (sec, k = t) => sec.map(([o, z]) => [o * k, z * k]);
  if (frame === 'oval') {
    kit.add(giltOf(kit), sweep(ovalPath(a, b), scaled(GILT)), { at, ry });
    // (the square board behind an oval, hidden by it: a back the shape of the oval, so no corner shows)
    const disc = new THREE.CircleGeometry(0.5, 32);
    disc.scale(w + t * 1.6, h + t * 1.6, 1);
    disc.rotateY(0);
    kit.add(kit.paint('#1a140e', { rough: 1 }), disc, { at: back(0.01), ry });
    return;
  }
  const path = rectPath(a, b);
  if (frame === 'oak') {
    kit.add('darkoak', sweep(path, scaled(OAK)), { at, ry });
    kit.add(giltOf(kit), sweep(rectPath(a + 0.004, b + 0.004), scaled(SLIP, 0.025)), { at, ry });
  } else if (frame === 'ebony') kit.add(kit.paint('#16110c', { rough: 0.45, ...(kit.tier === 'low' ? {} : { scan: 'wood', metres: 0.8, strength: 0.4 }) }), sweep(path, scaled(EBONY)), { at, ry });
  else kit.add(giltOf(kit), sweep(path, scaled(GILT)), { at, ry });
  kit.add(kit.paint('#1a140e', { rough: 1 }), new THREE.BoxGeometry(w + t * 2, h + t * 2, 0.02), { at: back(0.012), ry });
}
