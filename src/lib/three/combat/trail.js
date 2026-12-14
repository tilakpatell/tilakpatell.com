// The ribbon behind a lightsaber's blade through a stroke: the blade's last
// frames as lib/combat/blade.js keeps them (its ring buffer, the same one
// its sweep tests), each a hilt-to-tip line, joined into a strip that's
// drawn additive over the scene. The newest frame is at the front; once
// the stroke's over it shortens a frame at a time and is gone. One per
// blade: a staff's two and a pair's two each draw their own.
//
// It is the light the blade leaves in the eye, not a sheet of colour: bright
// at the blade and gone by its oldest frame, strongest out at the tip (which
// moves fastest) and almost nothing at the hilt, and a curve through the
// frames (SUB steps between each pair, a Catmull-Rom spline through the
// hilt's places and one through the tip's), so a stroke drawn in three slow
// frames is still an arc and never three flat triangles.
//
//   SUB                    steps drawn between two frames
//   fade(age) → 0 … 1      how much of the ribbon is left `age` (0 the blade … 1 its oldest frame) along it. Pure.
//   between(p0, p1, p2, p3, t, out) → out   the spline's point between p1 and p2. Pure.
//   createTrail(parent, { color, length = 14 }) → {
//     sync(frames, on): frames, oldest first ({ base, tip } as [x, y, z]),
//       drawn while `on`; off, the strip shortens a frame each call
//     color(c), dispose()
//   }

import * as THREE from 'three';

export const SUB = 4;
const HILT = 0.08; // the ribbon's strength at the hilt, against the tip's
const GLOW = 1.6; // the ribbon over white, for the bloom

export const fade = (age) => (1 - Math.min(1, Math.max(0, age))) ** 2;

export function between(p0, p1, p2, p3, t, out = [0, 0, 0]) {
  const t2 = t * t;
  const t3 = t2 * t;
  for (let k = 0; k < 3; k++) out[k] = 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t3);
  return out;
}

export function createTrail(parent, { color = '#4aa8ff', length = 14 } = {}) {
  const rows = (length - 1) * SUB + 1;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(rows * 2 * 3);
  const rgba = new Float32Array(rows * 2 * 4).fill(1);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(rgba, 4));
  const idx = [];
  for (let i = 0; i < rows - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  geo.setIndex(idx);
  const mat = new THREE.MeshBasicMaterial({ color, vertexColors: true, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  mat.color.multiplyScalar(GLOW);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.visible = false;
  parent?.add(mesh);
  let shown = 0; // frames drawn
  let last = []; // what was drawn, newest first, for the shortening after
  const a = [0, 0, 0];
  const b = [0, 0, 0];
  return {
    mesh,
    sync(frames, on) {
      if (on && frames.length) {
        last = frames.slice(-length).reverse();
        shown = last.length;
      } else shown = Math.max(0, shown - 1);
      mesh.visible = shown > 1;
      if (!mesh.visible) return;
      const at = (i) => last[Math.min(Math.max(i, 0), shown - 1)];
      for (let r = 0; r < rows; r++) {
        const i = Math.floor(r / SUB);
        const t = (r % SUB) / SUB;
        // (past the frames drawn: on the oldest, with nothing left of it)
        const age = Math.min(1, r / SUB / (shown - 1));
        if (i >= shown - 1) {
          const f = at(shown - 1);
          a[0] = f.base[0], a[1] = f.base[1], a[2] = f.base[2];
          b[0] = f.tip[0], b[1] = f.tip[1], b[2] = f.tip[2];
        } else {
          between(at(i - 1).base, at(i).base, at(i + 1).base, at(i + 2).base, t, a);
          between(at(i - 1).tip, at(i).tip, at(i + 1).tip, at(i + 2).tip, t, b);
        }
        pos.set(a, r * 6);
        pos.set(b, r * 6 + 3);
        const k = fade(age);
        rgba[r * 8 + 3] = k * HILT;
        rgba[r * 8 + 7] = k;
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    },
    color(c) {
      mat.color.set(c).multiplyScalar(GLOW);
    },
    dispose() {
      mesh.removeFromParent();
      geo.dispose();
      mat.dispose();
    },
  };
}
