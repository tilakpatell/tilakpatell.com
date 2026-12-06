// A heavy prop drawn twice over: the model itself for the places within
// `near` metres ahead of you, its far copy (scripts/cc0-far.mjs: a tenth to a
// third of the triangles, in the same materials) for the rest. It stands
// where a band's instanced model does in world.js (setMatrixAt, commit,
// addTo), keeps every place's matrix, and deals them out between the two
// each time one comes within reach or is laid again, so each copy draws only
// its own.
//
//   nearAndFar(a, b, count, near) → { setMatrixAt(i, m), commit(), addTo(parent), sort(z) }
//
// a and b: lib/models' instanced copies of the model and of its far copy
// ({ meshes, setMatrixAt, commit, addTo }), each with room for `count`.
// sort(z): once a frame, with how far down the road you are; a place stands
// at -z in the world, and one with no size is hidden.

import { Matrix4 } from 'three';

export function nearAndFar(a, b, count, near) {
  const at = Array.from({ length: count }, () => new Matrix4().makeScale(0, 0, 0));
  const which = new Uint8Array(count); // 0 hidden, 1 the model, 2 its far copy
  let laid = true;
  return {
    setMatrixAt(i, m) {
      at[i].copy(m);
      laid = true;
    },
    commit() {},
    addTo(parent) {
      a.addTo(parent);
      b.addTo(parent);
    },
    sort(z) {
      let changed = laid;
      for (let i = 0; i < count; i++) {
        const e = at[i].elements;
        const want = e[0] || e[1] || e[2] ? (-e[14] - z < near ? 1 : 2) : 0;
        if (want !== which[i]) {
          which[i] = want;
          changed = true;
        }
      }
      if (!changed) return;
      laid = false;
      let na = 0;
      let nb = 0;
      for (let i = 0; i < count; i++) {
        if (which[i] === 1) a.setMatrixAt(na++, at[i]);
        else if (which[i] === 2) b.setMatrixAt(nb++, at[i]);
      }
      for (const m of a.meshes) {
        m.count = na;
        m.visible = na > 0;
      }
      for (const m of b.meshes) {
        m.count = nb;
        m.visible = nb > 0;
      }
      a.commit();
      b.commit();
    },
  };
}
