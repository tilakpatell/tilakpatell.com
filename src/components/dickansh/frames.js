// The frames the floating stills hang in round the island: a gilt moulding
// (bevelled, rounded at its corners, the picture set back inside it), a
// rosette at each corner and a crest on top, and a dark board behind, so a
// still that turns shows a back, not a card's edge. One geometry for all of
// them, instanced; group 0 is the gilt, group 1 the board.
//
// pictureFrame(w, h, { low }) → BufferGeometry about the picture's middle,
//   in front of the picture's own plane at z = -BACK; with `low`, four
//   plain bars instead of the moulding (tested: ./frames.test.js)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const BACK = 0.1;

function rounded(w, h, r) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + r, -h / 2);
  s.lineTo(w / 2 - r, -h / 2);
  s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  s.lineTo(w / 2, h / 2 - r);
  s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  s.lineTo(-w / 2 + r, h / 2);
  s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
  s.lineTo(-w / 2, -h / 2 + r);
  s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  return s;
}

const flat = (g) => {
  const out = g.index ? g.toNonIndexed() : g;
  if (out !== g) g.dispose();
  return out;
};

// (the lowest tier's: four gilt bars and a crest on the board, a few dozen
// triangles where the moulding is a thousand and more; 23 of them hang round
// the island, in every view of it)
function plainFrame(w, h) {
  const bar = 0.5;
  const gilt = [
    new THREE.BoxGeometry(w + 2 * bar, bar, 0.2).translate(0, h / 2 + bar / 2, BACK + 0.02),
    new THREE.BoxGeometry(w + 2 * bar, bar, 0.2).translate(0, -h / 2 - bar / 2, BACK + 0.02),
    new THREE.BoxGeometry(bar, h, 0.2).translate(-w / 2 - bar / 2, 0, BACK + 0.02),
    new THREE.BoxGeometry(bar, h, 0.2).translate(w / 2 + bar / 2, 0, BACK + 0.02),
    new THREE.CircleGeometry(0.9, 4, 0, Math.PI).scale(1.4, 1, 1).translate(0, h / 2 + bar, BACK + 0.02),
  ];
  const front = mergeGeometries(gilt.map(flat));
  const board = flat(new THREE.BoxGeometry(w + 0.9, h + 0.9, 0.04).translate(0, 0, -0.06));
  const geo = mergeGeometries([front, board], true);
  front.dispose();
  board.dispose();
  return geo;
}

export function pictureFrame(w, h, { low = false } = {}) {
  if (low) return plainFrame(w, h);
  const shape = rounded(w + 1.0, h + 1.0, 0.18);
  const hole = new THREE.Path();
  hole.moveTo(-w / 2 + 0.06, -h / 2 + 0.06);
  hole.lineTo(-w / 2 + 0.06, h / 2 - 0.06);
  hole.lineTo(w / 2 - 0.06, h / 2 - 0.06);
  hole.lineTo(w / 2 - 0.06, -h / 2 + 0.06);
  hole.closePath();
  shape.holes.push(hole);
  // (a moulding: the bevel rolls from its outer edge down to the picture)
  const moulding = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.14, bevelSegments: 3, curveSegments: 4 });
  const gilt = [moulding.translate(0, 0, BACK - 0.08)];
  for (const [sx, sy] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ])
    gilt.push(new THREE.SphereGeometry(0.26, 12, 8).scale(1, 1, 0.5).translate((sx * (w + 0.8)) / 2, (sy * (h + 0.8)) / 2, BACK + 0.12));
  gilt.push(new THREE.CircleGeometry(0.9, 18, 0, Math.PI).scale(1.4, 1, 1).translate(0, h / 2 + 0.45, BACK + 0.02));
  gilt.push(new THREE.SphereGeometry(0.2, 10, 8).translate(0, h / 2 + 1.25, BACK + 0.05));
  const front = mergeGeometries(gilt.map(flat));
  const board = flat(new THREE.BoxGeometry(w + 0.9, h + 0.9, 0.04).translate(0, 0, -0.06));
  const geo = mergeGeometries([front, board], true);
  front.dispose();
  board.dispose();
  return geo;
}
