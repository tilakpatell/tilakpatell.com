// A galaxy black hole drawn (holes.js): the universe map's own drawing of
// one at its size (universe/shared/holes.js's blackHoleParts, as
// deepspace.js draws the Maw), and close in its light traced round it by the
// post, as the map's is (post.js's hole(), which the galaxy's post asks for:
// scene.js's createPost `hole`). Out past holeTrace.js's TRACE.far shadows
// the meshes draw it alone; nearer, the trace takes it over and they fade
// out by their blend, the jets left for the trace to bend.
//
// createHoleDraw(parent, { post, small, tier }) → {
//   set(hole | null): the system's hole, drawn (or none: what was, taken away)
//   frame(camera, time, { shown, reduced }) → how much of it the trace drew, 0 … 1
//     (shown: whether its system is in view, not behind a jump's tunnel)
//   dispose() }

import * as THREE from 'three';
import { TRACE, blackHoleParts, fadeLight, traceDisk, traceTake } from '../universe/shared/holes';

const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);

export function createHoleDraw(parent, { post, small = false, tier = 'mid' }) {
  const uTime = { value: 0 };
  const steps = TRACE.steps[tier] ?? TRACE.steps.mid;
  const at = new THREE.Vector3();
  const n = new THREE.Vector3();
  const u = new THREE.Vector3();
  const view = new THREE.Vector3();
  const owned = [];
  let hole = null;
  let parts = null;
  let group = null;
  let lit = -1;

  // how much of it the meshes draw, 1 … 0, as the trace takes it over (deepspace.js's showHole)
  const show = (k) => {
    if (!parts || k === lit) return;
    lit = k;
    for (const m of parts.traced) {
      fadeLight(m, k);
      if (m.userData.depthWhole) m.depthWrite = k >= 1;
    }
    parts.shadow.visible = k > 0.5;
  };
  const clear = () => {
    if (group) parent.remove(group);
    for (const x of owned) x.dispose();
    owned.length = 0;
    group = null;
    parts = null;
    lit = -1;
    post.hole(null);
  };

  return {
    set(h) {
      if (h === hole) return;
      clear();
      hole = h;
      if (!h) return;
      group = new THREE.Group();
      group.name = `hole-${h.id}`;
      group.position.set(...h.at);
      parts = blackHoleParts({ r: h.r, disk: h.disk, uTime, segments: small ? 112 : 192, fade: true });
      for (const m of parts.lit) fadeLight(m, 1);
      parts.tilt.rotation.set(...h.tilt); // (holes.js's axis is this turn's: its pull goes round the way the disk does)
      parts.aim();
      group.add(parts.tilt);
      for (const p of parts.parts) {
        const m = new THREE.Mesh(p.geometry, p.material);
        m.renderOrder = p.order;
        (p.tilted ? parts.tilt : group).add(m);
        owned.push(p.geometry, p.material);
      }
      parent.add(group);
      show(1);
      n.set(...h.axis);
      u.crossVectors(n, Math.abs(n.z) < 0.9 ? Z : Y).normalize(); // (a way along its disk, held with it: its gas turns with the disk)
    },
    frame(camera, time, { shown = true, reduced = false } = {}) {
      uTime.value = time;
      if (group) group.visible = shown;
      let take = 0;
      if (hole && shown && !reduced) {
        at.set(...hole.at);
        const d = at.distanceTo(camera.position);
        const disk = traceDisk(hole.r, hole.disk);
        view.copy(at).applyMatrix4(camera.matrixWorldInverse);
        // (none behind the camera unless it's in among it: nothing it bends would be in view)
        if (view.z < 0 || d < disk.bound * hole.r) take = traceTake(d / hole.r);
        if (take > 0 && !post.hole({ camera, at, n, u, r: hole.r, ...disk, mix: take, steps, time })) take = 0;
      }
      if (!take) post.hole(null);
      show(1 - take);
      return take;
    },
    dispose() {
      clear();
      hole = null;
    },
  };
}
