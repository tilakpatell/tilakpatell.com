// A box with its edges chamfered: the six faces drawn in a little, a narrow
// strip at 45° along each edge and a small triangle at each corner, every
// one flat. The strips are what a worked piece of timber shows that a bare
// box doesn't: a line of light along each edge facing the lamp, a line of
// shade along the others. Forty-four triangles, where a rounded box of one
// segment is a hundred and eight.
//
//   chamferBox(w, h, d, c) → BufferGeometry (centred, as BoxGeometry; c: the chamfer, under half the thinnest side)

import * as THREE from 'three';

export function chamferBox(w, h, d, c) {
  const [x, y, z] = [w / 2, h / 2, d / 2];
  const pos = [];
  const nor = [];
  const quad = (a, b, cc, dd, n) => {
    // (wound so its face is toward n)
    const e1 = new THREE.Vector3().subVectors(b, a);
    const e2 = new THREE.Vector3().subVectors(cc, a);
    const flip = new THREE.Vector3().crossVectors(e1, e2).dot(n) < 0;
    const tris = flip ? [a, cc, b, a, dd, cc] : [a, b, cc, a, cc, dd];
    for (const p of tris) {
      pos.push(p.x, p.y, p.z);
      nor.push(n.x, n.y, n.z);
    }
  };
  const tri = (a, b, cc, n) => {
    const e1 = new THREE.Vector3().subVectors(b, a);
    const e2 = new THREE.Vector3().subVectors(cc, a);
    const t = new THREE.Vector3().crossVectors(e1, e2).dot(n) < 0 ? [a, cc, b] : [a, b, cc];
    for (const p of t) {
      pos.push(p.x, p.y, p.z);
      nor.push(n.x, n.y, n.z);
    }
  };
  const V = (a, b, cc) => new THREE.Vector3(a, b, cc);
  const half = [x, y, z];
  // the faces: for each axis and sign, the face drawn in by c on its other two axes
  for (let ax = 0; ax < 3; ax++)
    for (const s of [-1, 1]) {
      const [u, v] = [(ax + 1) % 3, (ax + 2) % 3];
      const pt = (su, sv) => {
        const p = [0, 0, 0];
        p[ax] = s * half[ax];
        p[u] = su * (half[u] - c);
        p[v] = sv * (half[v] - c);
        return V(...p);
      };
      const n = [0, 0, 0];
      n[ax] = s;
      quad(pt(-1, -1), pt(1, -1), pt(1, 1), pt(-1, 1), V(...n));
    }
  // the edge strips: along each axis, at each of the four corners of the other two
  const r = Math.SQRT1_2;
  for (let ax = 0; ax < 3; ax++) {
    const [u, v] = [(ax + 1) % 3, (ax + 2) % 3];
    for (const su of [-1, 1])
      for (const sv of [-1, 1]) {
        const pt = (sa, onU) => {
          const p = [0, 0, 0];
          p[ax] = sa * (half[ax] - c);
          p[u] = su * (onU ? half[u] : half[u] - c);
          p[v] = sv * (onU ? half[v] - c : half[v]);
          return V(...p);
        };
        const n = [0, 0, 0];
        n[u] = su * r;
        n[v] = sv * r;
        quad(pt(-1, true), pt(1, true), pt(1, false), pt(-1, false), V(...n));
      }
  }
  // the corners
  const k = 1 / Math.sqrt(3);
  for (const sx of [-1, 1])
    for (const sy of [-1, 1])
      for (const sz of [-1, 1])
        tri(V(sx * x, sy * (y - c), sz * (z - c)), V(sx * (x - c), sy * y, sz * (z - c)), V(sx * (x - c), sy * (y - c), sz * z), V(sx * k, sy * k, sz * k));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}
