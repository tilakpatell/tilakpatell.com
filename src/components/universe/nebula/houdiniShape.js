// A Houdini brick in a nebula, behind a preview switch: with
// `?houdini=<member>` (pillars-1, walls-2, ...) the nursery's clouds near the
// ship have that member's columns standing in their gas. The brick gives the
// form and the cluster's light, brick.js marches it, and the gas round it is
// the cloud's own. Visitors never see it: the hook is the deep-space lane's to
// agree (#3001), and the bricks live in public/houdini-space/ only on a
// machine that baked or fetched them.
import * as THREE from 'three';
import { device } from '../../../lib/device.js';
import { loadSliceAtlas } from '../../../lib/three/sliceAtlas.js';
import { BRICK_STEPS, BRICK_TUNE } from './brick.js';

// The brick's size on each level: the same form on every level, smaller maps
// on the lighter ones (lib/shed.js's order), never a stand-in. A bake without
// the size has the largest one it does have under it.
export const SHAPE_SIZE = Object.freeze({ low: 64, mid: 128, high: 256, ultra: 384 });

// The families a bake can be (scripts/houdini/space/: the pillars' solve, and
// the walls lane's families/).
export const SHAPE_FAMILIES = Object.freeze(['pillars', 'walls', 'shells', 'globules']);
const MEMBER = new RegExp(`^(${SHAPE_FAMILIES.join('|')})-\\d{1,3}$`);

export function houdiniMember(search = typeof location !== 'undefined' ? location.search : '') {
  const member = new URLSearchParams(search).get('houdini');
  return member && MEMBER.test(member) ? member : null;
}

// A bake may carry its own look: meta.json's `tune`, four finite numbers in
// BRICK_TUNE's order. Anything else, and the bake takes BRICK_TUNE.
export function shapeTune(meta) {
  const tune = meta?.tune;
  return Array.isArray(tune) && tune.length === 4 && tune.every((v) => typeof v === 'number' && Number.isFinite(v)) ? tune : BRICK_TUNE;
}

// The level the brick is drawn at. createNebulae is handed the device's tier
// (scene.js), which lib/device.js makes 'high' on Ultra ('ultra' is a detail
// level, not a tier), so on its own the brick would never take its Ultra
// size, steps or slot. With a member, a 'high' tier whose detail is Ultra is
// Ultra; without one, nothing changes. (The Cradle's own row is still High's
// on Ultra: the report of 2026-12-16, not this switch's to change.)
export function shapeTier(member, tier, detail = () => device().detail) {
  return member && tier === 'high' && detail() === 'ultra' ? 'ultra' : tier;
}

export function shapeSize(tier) {
  return SHAPE_SIZE[tier] ?? SHAPE_SIZE.mid;
}

// What the clouds' shaders are compiled with: the pieces a step is cut into
// inside the brick, and nothing at all without one.
export const shapeDefines = (member, tier) => (member ? { NEB_SHAPE: BRICK_STEPS[tier] ?? BRICK_STEPS.mid } : {});

// On Ultra a cloud with a brick is marched at the frame's own pixels: its
// columns' edges are the sharpest thing in it, and a slot is a share of the
// frame (budget.js's `scale`), read back larger.
export const shapeShare = (ready, tier, share) => (ready && tier === 'ultra' ? 1 : share);

export function createHoudiniShape(member, tier, { load = loadSliceAtlas, fetchJson = (url) => fetch(url).then((r) => r.json()) } = {}) {
  const empty = new THREE.Data3DTexture(new Uint8Array(4), 1, 1, 1);
  empty.needsUpdate = true;
  const uniforms = { uShape: { value: empty }, uShapeReady: { value: 0 }, uShapeStar: { value: new THREE.Vector3(0, 1, 0) }, uShapeTune: { value: new THREE.Vector4(...BRICK_TUNE) } };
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
          const size = Math.max(...meta.tiers.map((t) => t.size).filter((t) => t <= n));
          if (!(size > 0)) throw new Error(`houdini: ${member} has no ${n}-cube`);
          job = load(`${at}/atlas-${size}.webp`, size);
          return job.promise.then((made) => {
            if (disposed) return made.dispose();
            texture = made;
            uniforms.uShape.value = made;
            // (its coarse levels say where there is anything to march, and the slope of a column's face)
            made.generateMipmaps = true;
            made.minFilter = THREE.LinearMipmapLinearFilter;
            made.needsUpdate = true;
            uniforms.uShapeStar.value.set(...meta.layout.star).normalize();
            uniforms.uShapeTune.value.set(...shapeTune(meta));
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
