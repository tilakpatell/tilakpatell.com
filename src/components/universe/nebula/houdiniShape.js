// A Houdini brick as a nebula's form, behind a preview switch: with
// `?houdini=<member>` (pillars-1, walls-2, ...) the clouds near the ship take
// that member's form. The brick gives the form, the march's own noise the
// fine detail, and its palette and fronts the light. Visitors never see it:
// the hook is the deep-space lane's to agree (#3001), and the bricks live in
// public/houdini-space/ only on a machine that baked them.
import * as THREE from 'three';
import { loadSliceAtlas } from '../../../lib/three/sliceAtlas.js';

// The brick's size on each level: the same form on every level, smaller maps
// on the lighter ones (lib/shed.js's order), never a stand-in.
export const SHAPE_SIZE = Object.freeze({ low: 64, mid: 128, high: 128, ultra: 256 });

// The brick's gas and dust against the march's own, its light, and how much
// of the cloud it fills (1: the whole outline; 1.6: the glowing heart).
export const SHAPE_TUNE = Object.freeze([32, 4.5, 3.3, 1.6]);

export function houdiniMember(search = typeof location !== 'undefined' ? location.search : '') {
  const member = new URLSearchParams(search).get('houdini');
  return member && /^(pillars|walls)-\d{1,3}$/.test(member) ? member : null;
}

export function shapeSize(tier) {
  return SHAPE_SIZE[tier] ?? SHAPE_SIZE.mid;
}

export function createHoudiniShape(member, tier, { load = loadSliceAtlas, fetchJson = (url) => fetch(url).then((r) => r.json()) } = {}) {
  const empty = new THREE.Data3DTexture(new Uint8Array(4), 1, 1, 1);
  empty.needsUpdate = true;
  const uniforms = { uShape: { value: empty }, uShapeReady: { value: 0 }, uShapeTop: { value: new THREE.Vector2(1, 1) }, uShapeTune: { value: new THREE.Vector4(...SHAPE_TUNE) } };
  let job = null;
  let texture = null;
  let asked = false;
  let disposed = false;
  return {
    member,
    uniforms,
    load() {
      if (asked || !member) return null;
      asked = true;
      const n = shapeSize(tier);
      const at = `/houdini-space/${member}`;
      return fetchJson(`${at}/meta.json`)
        .then((meta) => {
          const top = meta.tiers.find((t) => t.size === n);
          if (!top) throw new Error(`houdini: ${member} has no ${n}-cube`);
          job = load(`${at}/atlas-${n}.webp`, n);
          return job.promise.then((made) => {
            if (disposed) return made.dispose();
            texture = made;
            uniforms.uShape.value = made;
            uniforms.uShapeTop.value.set(top.gasMax, top.dustMax);
            uniforms.uShapeReady.value = 1;
          });
        })
        .catch(() => {});
    },
    dispose() {
      disposed = true;
      job?.cancel();
      texture?.dispose();
      empty.dispose();
      uniforms.uShapeReady.value = 0;
    },
  };
}
