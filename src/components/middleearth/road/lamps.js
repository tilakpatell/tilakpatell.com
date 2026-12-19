// The stages' lamps (Gandalf's staff, the Phial, a camp's fire) drawn
// through a few lights the scene always has. three keys every lit
// material's shader by the lights it is drawn under (each light's id, in
// LightsNode's cache key), so a stage's own lights coming into the scene
// and going, a neighbour shown and then not, built every material on the
// Road again at each seam, and on a laptop's built-in chip the world stood
// half drawn while their pipelines came. A stage's lights are put on a
// layer no camera sees (they still say where and how bright), and each
// frame the brightest of them near the camera are copied onto the pool's,
// the rest of the pool left dark. A lamp keeps its light of the pool while
// it stays among them, and comes in and goes over FADE seconds: one coming
// in took a light from another in a frame, one lamp out and one on, and a
// lamp lit or put out (the fire in the deep, 0 to 900) did the same.
//
//   createLamps(scene, { count }) → { take(root) → how many, give(root), update(camera, dt), lights, dispose() }
//     take(root): a build's point lights into the pool's care; give(root): let go of them
//     update with no dt: a cut, everything where it is at once

import * as THREE from 'three';

export const LAMPS = 4; // the pool: Moria's staff, its fill, the shaft on the tomb and the fire in the deep at once
export const UNSEEN = 31; // the layer a stage's own lights are put on
export const FADE = 0.5; // s a lamp comes into the pool or leaves it over

// (a light and every group over it shown)
const shown = (o) => {
  for (let p = o; p; p = p.parent) if (!p.visible) return false;
  return true;
};

export function createLamps(scene, { count = LAMPS } = {}) {
  const lights = Array.from({ length: count }, (_, i) => {
    const l = new THREE.PointLight(0xffffff, 0, 1, 2);
    l.name = `road:lamp${i}`;
    scene.add(l);
    return l;
  });
  const own = new Map(); // root → its lights
  const at = new THREE.Vector3();
  const lit = [];
  // (rows reused each frame: no object made per lamp per frame)
  const rows = [];
  // each light of the pool’s: the lamp it shows and how far in (k), and where and how the lamp was last seen,
  // which it fades out as once the lamp has gone
  const slots = lights.map(() => ({ src: null, k: 0, x: 0, y: 0, z: 0, colour: new THREE.Color(), intensity: 0, distance: 0, decay: 2 }));
  const hold = (slot, s) => {
    slot.x = s.x;
    slot.y = s.y;
    slot.z = s.z;
    slot.colour.copy(s.l.color);
    slot.intensity = s.l.intensity;
    slot.distance = s.l.distance;
    slot.decay = s.l.decay;
  };
  return {
    lights,
    take(root) {
      const found = [];
      root?.traverse((o) => {
        if (!o.isPointLight || lights.includes(o)) return;
        o.layers.set(UNSEEN);
        found.push(o);
      });
      if (found.length) own.set(root, found);
      return found.length;
    },
    give(root) {
      own.delete(root);
    },
    // (the lamps lit and shown, by how much of them reaches the camera's
    // neighbourhood: their strength over the square of how far off they are)
    update(camera, dt = Infinity) {
      lit.length = 0;
      let n = 0;
      for (const list of own.values())
        for (const l of list) {
          if (!(l.intensity > 0) || !shown(l)) continue;
          l.getWorldPosition(at);
          const d = at.distanceTo(camera.position);
          const row = (rows[n] ??= { l: null, x: 0, y: 0, z: 0, w: 0 });
          n += 1;
          row.l = l;
          row.x = at.x;
          row.y = at.y;
          row.z = at.z;
          row.w = l.intensity / (1 + d * d);
          lit.push(row);
        }
      lit.sort((a, b) => b.w - a.w);
      const want = lit.slice(0, lights.length);
      const step = dt / FADE;
      // (those still among the brightest keep their light and come up; the rest go down as they were last seen)
      for (const slot of slots) {
        const s = slot.src && want.find((w) => w.l === slot.src);
        if (s) {
          hold(slot, s);
          slot.k = Math.min(1, slot.k + step);
        } else if (slot.src && (slot.k -= step) <= 0) {
          slot.src = null;
          slot.k = 0;
        }
      }
      // (one come among them takes a light no lamp holds, or waits for one to go)
      for (const s of want) {
        if (slots.some((slot) => slot.src === s.l)) continue;
        const free = slots.find((slot) => !slot.src);
        if (!free) break;
        free.src = s.l;
        free.k = Math.min(1, step);
        hold(free, s);
      }
      lights.forEach((p, i) => {
        const slot = slots[i];
        if (!slot.src) {
          p.intensity = 0;
          return;
        }
        p.position.set(slot.x, slot.y, slot.z);
        p.color.copy(slot.colour);
        p.intensity = slot.intensity * slot.k * slot.k * (3 - 2 * slot.k);
        p.distance = slot.distance;
        p.decay = slot.decay;
      });
    },
    dispose() {
      for (const l of lights) {
        l.removeFromParent();
        l.dispose();
      }
      own.clear();
    },
  };
}
