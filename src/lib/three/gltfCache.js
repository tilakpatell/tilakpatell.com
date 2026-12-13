// One fetch and parse of each model file for the page's life, and copies of it
// that are safe to hand out.
//
// Every place that wants a model used to load it itself, so the same GLB was
// fetched and parsed again for each (the fleet, the galaxy's ships, the
// planets' models). loadGLTF(url) keeps the promise for each url, so the
// second asker and every one after gets the first's result, and a copy of it
// comes from cloneScene(gltf): geometry and textures are shared with the
// cached original (the big, GPU-held things, uploaded once), and each copy has
// materials of its own, so a copy can be tinted, faded or disposed without
// touching the others or the original. A skinned model's copies are made with
// SkeletonUtils so each has bones of its own.
//
// loadGLTF(url, { loader }) → Promise<GLTF | null>
//   The loader is the site's (gltf.js: meshopt, and KTX2 when a file needs it;
//   a test hands in a stand-in with just loadAsync(url); the cache is by url
//   alone, so whichever loader asks first is the one that loads it). Its maps
//   are sharpened once, on the original, as the copies share them.
//   A load that fails resolves null and isn't kept, so a later call tries again.
// cloneScene(gltf) → Object3D
// gltfStats() → { requests, parses }: loadGLTF calls and loads actually started
//   (counted in dev builds only; nought in a production one)
// forgetGLTF(url): a file let go of by the one part of the page that asks for
//   it (the universe map's stations, places/stationLook.js), for a model too
//   big to keep for the page's life: the cache forgets it, so the next
//   loadGLTF fetches and parses it again, and once it is in its pictures are
//   freed, on the chip and their decoded copies (an ImageBitmap closed). A
//   copy still out keeps its materials but loses those pictures with it.
// clearGLTFCache(): forgets everything, and the counts. For tests only: a
//   page keeps what it loaded.

import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { gltfLoader } from './gltf';
import { sharpenTree } from './textures';
import { ledger } from '../cacheLedger';

const cache = new Map(); // url → Promise<GLTF | null>
// (noted under the world in front, and forgotten, the entry alone, when it
// alone asked: lib/cacheLedger; forgetGLTF below also frees the pictures)
ledger.register('gltfCache', (url) => cache.delete(url));

// What every copy shares with the cached original, its geometry and its
// textures, marked (userData.shared) so a copy freed with lib/three/
// renderer's disposeTree(…, { keepShared }) frees its own materials and
// leaves these to the cache (the universe map's ship: freed whole, each
// return sent them to the chip again). Freed without it, as every other
// world frees its copies, they go as they always did.
function markShared(root) {
  root.traverse((o) => {
    if (o.geometry) o.geometry.userData.shared = true;
    for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) for (const v of Object.values(m)) if (v?.isTexture) v.userData.shared = true;
  });
}
const stats = { requests: 0, parses: 0 };

export function loadGLTF(url, { loader } = {}) {
  if (import.meta.env.DEV) stats.requests++;
  ledger.note('gltfCache', url);
  if (cache.has(url)) return cache.get(url);
  if (import.meta.env.DEV) stats.parses++;
  const p = Promise.resolve()
    .then(() => (loader ?? gltfLoader()).loadAsync(url))
    .then((gltf) => {
      if (gltf?.scene) {
        sharpenTree(gltf.scene);
        markShared(gltf.scene);
      }
      return gltf ?? null;
    })
    .catch(() => null)
    .then((gltf) => {
      // (a failure is forgotten, unless the cache was cleared and refilled meanwhile)
      if (!gltf && cache.get(url) === p) cache.delete(url);
      return gltf;
    });
  cache.set(url, p);
  return p;
}

export function cloneScene(gltf) {
  let skinned = false;
  gltf.scene.traverse((o) => o.isSkinnedMesh && (skinned = true));
  const copy = skinned ? cloneSkinned(gltf.scene) : gltf.scene.clone(true);
  // (SkeletonUtils gives every skinned mesh of the copy a Skeleton of its
  // own, so a body of six parts on one skin had six: six bone-matrix
  // updates and six bone textures a frame for one pose. The parts that
  // shared a skeleton in the original share one in the copy: the copy's
  // tree is the original's in the same order, so the pairs walk together)
  if (skinned) {
    const shared = new Map(); // the original's skeleton → this copy's
    const walk = (a, b) => {
      if (b.isSkinnedMesh && a.skeleton) {
        const s = shared.get(a.skeleton);
        if (s) b.bind(s, b.bindMatrix);
        else shared.set(a.skeleton, b.skeleton);
      }
      for (let i = 0; i < a.children.length && i < b.children.length; i++) walk(a.children[i], b.children[i]);
    };
    walk(gltf.scene, copy);
  }
  // (clone shares materials with the original; each copy gets its own, one for
  // each the original has, so meshes that shared a material still do: GLTFLoader
  // gives every primitive of a glTF material the one Material, and a ship of 30
  // primitives on 3 materials is 3 in a copy, not 30)
  const own = new Map(); // the original's material → this copy's
  const swap = (m) => {
    if (!own.has(m)) own.set(m, m.clone());
    return own.get(m);
  };
  copy.traverse((o) => {
    if (o.material) o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
  });
  return copy;
}

export function forgetGLTF(url) {
  const p = cache.get(url);
  if (!p) return;
  cache.delete(url);
  p.then((gltf) =>
    gltf?.scene?.traverse((o) => {
      for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : [])
        for (const v of Object.values(m))
          if (v?.isTexture) {
            v.dispose();
            v.image?.close?.();
          }
    }),
  );
}

export function gltfStats() {
  return { ...stats };
}

export function clearGLTFCache() {
  cache.clear();
  stats.requests = 0;
  stats.parses = 0;
}
