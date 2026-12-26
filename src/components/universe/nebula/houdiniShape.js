// Houdini bricks in the nebulae, behind a preview switch. `?houdini=` takes
// a comma-separated list: a bare member (pillars-1, walls-2, ...) stands its
// columns in every nursery cloud near the ship, and `<member>@<cloud id>`
// puts a member in that one cloud, hand-made (`cradle`) or generated (an
// Expanse wonder's id), whatever its form. A cloud named takes its own; up to
// SHAPE_MOST members at once. The brick gives the form and the cluster's
// light, its family's march draws it (houdiniShapeMarch.js: brick.js for
// every family today), and the gas round it is the cloud's own. Visitors
// never see it: the hook is the deep-space lane's to agree (#3001), and the
// bricks live in public/houdini-space/ only on a machine that baked or
// fetched them. With the switch off, nothing is compiled, loaded or drawn.
import * as THREE from 'three';
import { device } from '../../../lib/device.js';
import { loadSliceAtlas } from '../../../lib/three/sliceAtlas.js';
import { betweenSystems } from '../sizes.js';
import { BRICK_REST, BRICK_TUNE } from './brick.js';
import { SHAPE_MARCHES, SHAPE_MOST } from './houdiniShapeMarch.js';

export { SHAPE_MOST };

// The brick's size on each level: the same form on every level, smaller maps
// on the lighter ones (lib/shed.js's order), never a stand-in. A bake without
// the size has the largest one it does have under it.
export const SHAPE_SIZE = Object.freeze({ low: 64, mid: 128, high: 256, ultra: 384 });

// The families a bake can be (scripts/houdini/space/: the pillars' solve, and
// the other lanes' families/): each has a march in houdiniShapeMarch.js.
export const SHAPE_FAMILIES = Object.freeze(Object.keys(SHAPE_MARCHES));
const MEMBER = new RegExp(`^(${SHAPE_FAMILIES.join('|')})-\\d{1,3}$`);
// (a cloud's id: deep.js's and the Expanse's, `x:z:w3` and the like)
const CLOUD = /^[\w.:-]{1,80}$/;

const familyOf = (member) => member.slice(0, member.lastIndexOf('-'));
export const marchOf = (member) => SHAPE_MARCHES[familyOf(member)];

// What the page asked for: the members (a brick each, in order), the one
// every nursery takes (-1 for none) and the clouds named (id -> brick).
export function houdiniBricks(search = typeof location !== 'undefined' ? location.search : '') {
  const members = [];
  let every = -1;
  const byCloud = new Map();
  for (const part of (new URLSearchParams(search).get('houdini') ?? '').split(',')) {
    const at = part.indexOf('@');
    const member = at < 0 ? part : part.slice(0, at);
    const cloud = at < 0 ? null : part.slice(at + 1);
    if (!MEMBER.test(member) || (cloud !== null && !CLOUD.test(cloud))) continue;
    // (the first word for a place wins: a member nothing takes is never loaded or compiled)
    if (cloud === null ? every >= 0 : byCloud.has(cloud)) continue;
    let k = members.indexOf(member);
    if (k < 0) {
      if (members.length >= SHAPE_MOST) continue;
      k = members.push(member) - 1;
    }
    if (cloud === null) every = k;
    else byCloud.set(cloud, k);
  }
  return { members, every, byCloud };
}

export const NO_BRICKS = Object.freeze({ members: Object.freeze([]), every: -1, byCloud: new Map() });

// The brick a cloud takes: its own if it is named, else the one every
// nursery takes if it is a nursery, else none (-1).
export function brickOf(bricks, id, nursery) {
  const own = bricks.byCloud.get(id);
  if (own !== undefined) return own;
  return nursery ? bricks.every : -1;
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
// size, steps or slot. With a brick asked for, a 'high' tier whose detail is Ultra is
// Ultra; without one, nothing changes. (The Cradle's own row is still High's
// on Ultra: the report of 2026-12-16, not this switch's to change.)
export function shapeTier(on, tier, detail = () => device().detail) {
  return on && tier === 'high' && detail() === 'ultra' ? 'ultra' : tier;
}

export function shapeSize(tier) {
  return SHAPE_SIZE[tier] ?? SHAPE_SIZE.mid;
}

// A bake's sparse fine tier (scripts/houdini/space/nebula_sparse.py: the
// tiles that hold dust or a front, at a few voxels a column's edge finer
// than any dense tier), taken on Ultra alone; null where there is none.
export function sparseOf(meta, tier) {
  const s = meta?.sparse;
  if (tier !== 'ultra' || !s) return null;
  const whole = ['size', 'tile', 'index', 'store'].every((k) => Number.isInteger(s[k]) && s[k] > 0);
  const named = [s.tiles, s.indexFile].every((f) => typeof f === 'string' && /^[\w.-]+\.webp$/.test(f));
  return whole && named && s.size === s.tile * s.index ? s : null;
}

// A bake's true size (nebula_bake.py's `extent`: its box across, in
// light-years, from the real size of what it holds and that size's source),
// or null where a bake states none and keeps its tune's fill.
export function extentOf(meta) {
  const e = meta?.extent;
  return e && e.unit === 'ly' && typeof e.box === 'number' && e.box > 0 && Number.isFinite(e.box) ? e : null;
}

// The brick's fill in a cloud of radius r (map units): the cloud's radius
// against the brick's half width at its true size, on the map's own ruler
// (sizes.js's betweenSystems, which a nebula's extent is). 0 where its size is
// not known yet: the shader then takes the tune's fill.
export const fillOf = (half, r) => (half > 0 && r > 0 ? r / half : 0);

// Where the solve carried the gas (nebula_bake.py's rest-<n>: how far each
// voxel's gas moved, at most BRICK_REST of the box), so the grain finer than
// a voxel runs along the flow; on every level, for it is small. Null where a
// bake has none, or one stored to another range.
export function restOf(meta) {
  const r = meta?.rest;
  if (!r || r.range !== BRICK_REST || !Number.isInteger(r.size) || r.size < 2) return null;
  return typeof r.file === 'string' && /^[\w.-]+\.webp$/.test(r.file) ? r : null;
}

// What the clouds' shaders are compiled with: the pieces a step is cut into
// inside a brick (the most any brick's march asks), and each brick's march
// (houdiniShapeMarch.js's shapeGlsl); nothing at all without one.
export function shapeDefines(bricks, tier) {
  if (!bricks.members.length) return {};
  const marches = bricks.members.map(marchOf);
  const defines = { NEB_SHAPE: Math.max(...marches.map((m) => m.steps[tier] ?? m.steps.mid)) };
  marches.forEach((m, k) => {
    defines[`NEB_SHAPE_AT${k}`] = m.at;
    defines[`NEB_SHAPE_NEAR${k}`] = m.near;
    defines[`NEB_SHAPE_HAZE${k}`] = m.haze;
  });
  return defines;
}

// On Ultra a cloud with a brick is marched at the frame's own pixels: its
// columns' edges are the sharpest thing in it, and a slot is a share of the
// frame (budget.js's `scale`), read back larger.
export const shapeShare = (ready, tier, share) => (ready && tier === 'ultra' ? 1 : share);

export function createHoudiniShape(member, tier, { load = loadSliceAtlas, fetchJson = (url) => fetch(url).then((r) => r.json()), lightYears = betweenSystems } = {}) {
  const empty = new THREE.Data3DTexture(new Uint8Array(4), 1, 1, 1);
  empty.needsUpdate = true;
  // (a sparse fine tier, where the bake has one and the level is Ultra:
  // uShapeSparse is its size, its tile, its store's size and whether it is there)
  const uniforms = {
    uShape: { value: empty },
    uShapeTiles: { value: empty },
    uShapeIndex: { value: empty },
    uShapeSparse: { value: new THREE.Vector4(0, 8, 1, 0) },
    // (where the solve carried the gas: restOf's)
    uShapeRest: { value: empty },
    uShapeReady: { value: 0 },
    uShapeStar: { value: new THREE.Vector3(0, 1, 0) },
    uShapeTune: { value: new THREE.Vector4(...BRICK_TUNE) },
  };
  let job = null;
  let texture = null;
  // (the brick's half width in map units, from its extent; 0 till it is known)
  let half = 0;
  const fine = [];
  // The fine pieces, after the dense tier is drawn: the picture sharpens as
  // each comes, and one that fails leaves the rest as they were.
  function loadFine(sparse, rest) {
    const at = `/houdini-space/${member}`;
    const one = (file, n) => {
      const f = { job: load(`${at}/${file}`, n), texture: null };
      fine.push(f);
      return f.job.promise.then((made) => {
        f.texture = made;
        return made;
      });
    };
    const quiet = (p) => p.catch(() => {});
    return Promise.all([
      sparse &&
        quiet(
          Promise.all([one(sparse.tiles, sparse.store), one(sparse.indexFile, sparse.index)]).then(([tiles, index]) => {
            if (disposed) return;
            // (the index is read texel by texel: a slot, never a blend of two)
            index.minFilter = index.magFilter = THREE.NearestFilter;
            index.needsUpdate = true;
            uniforms.uShapeTiles.value = tiles;
            uniforms.uShapeIndex.value = index;
            uniforms.uShapeSparse.value.set(sparse.size, sparse.tile, sparse.store, 1);
          }),
        ),
      rest &&
        quiet(
          one(rest.file, rest.size).then((made) => {
            if (!disposed) uniforms.uShapeRest.value = made;
          }),
        ),
    ]);
  }
  let asked = false;
  let disposed = false;
  return {
    member,
    uniforms,
    fill: (r) => fillOf(half, r),
    load() {
      if (asked || !member) return null;
      asked = true;
      const n = shapeSize(tier);
      const at = `/houdini-space/${member}`;
      return fetchJson(`${at}/meta.json`)
        .then((meta) => {
          const sparse = sparseOf(meta, tier);
          // (with a sparse fine tier the dense one is the coarse levels' alone: High's size is enough)
          const size = Math.max(...meta.tiers.map((t) => t.size).filter((t) => t <= (sparse ? SHAPE_SIZE.high : n)));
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
            const extent = extentOf(meta);
            half = extent ? lightYears(extent.box / 2) : 0;
            uniforms.uShapeReady.value = 1;
            return loadFine(sparse, restOf(meta));
          });
        })
        .catch(() => {});
    },
    dispose() {
      disposed = true;
      job?.cancel();
      texture?.dispose();
      fine.forEach((f) => (f.texture ? f.texture.dispose() : f.job.cancel()));
      empty.dispose();
      uniforms.uShapeReady.value = 0;
    },
  };
}

// Every brick the page asked for, each its own texture, named for the
// shader by its number (uShape0, uShapeReady0, ...: houdiniShapeMarch.js).
// load(k) fetches brick k once; ready(k) is whether it is drawn yet.
export function createHoudiniShapes(bricks, tier, options) {
  const shapes = bricks.members.map((member) => createHoudiniShape(member, tier, options));
  const uniforms = {};
  shapes.forEach((shape, k) => {
    uniforms[`uShape${k}`] = shape.uniforms.uShape;
    uniforms[`uShapeTiles${k}`] = shape.uniforms.uShapeTiles;
    uniforms[`uShapeIndex${k}`] = shape.uniforms.uShapeIndex;
    uniforms[`uShapeSparse${k}`] = shape.uniforms.uShapeSparse;
    uniforms[`uShapeRest${k}`] = shape.uniforms.uShapeRest;
    uniforms[`uShapeReady${k}`] = shape.uniforms.uShapeReady;
    uniforms[`uShapeStar${k}`] = shape.uniforms.uShapeStar;
    uniforms[`uShapeTune${k}`] = shape.uniforms.uShapeTune;
  });
  return {
    uniforms,
    load: (k) => shapes[k]?.load() ?? null,
    ready: (k) => (shapes[k]?.uniforms.uShapeReady.value ?? 0) > 0.5,
    // (brick k's fill in a cloud of radius r: 0 where its size is not known)
    fill: (k, r) => shapes[k]?.fill(r) ?? 0,
    dispose: () => shapes.forEach((shape) => shape.dispose()),
  };
}
