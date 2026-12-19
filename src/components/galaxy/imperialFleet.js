// The original Imperial hulls in open flight and over a landing. The game’s
// extracted catalogue stays separate for its level packs and hit-shape tools.
// Each distant silhouette is cut from the same ship as the close model.

import * as THREE from 'three';
import { imperialHull, lightImperial } from '../../lib/three/imperial';
import { cloneScene, loadGLTF } from '../../lib/three/gltfCache';
import { dimPorts } from '../../lib/three/destroyer';
import { loadTurrets } from '../../lib/three/destroyerTurrets';

// The galaxy's key (scene.js's first DirectionalLight): what a Star Destroyer's ports are set against.
export const FLEET_KEY = 2.2;

// Close ships use the cut of this device’s level (lib/three/imperial.js):
// the master on High and Ultra. The small file is for glints beyond
// forty-five ship lengths and remains if the close one cannot load. Where
// the level’s close cut is that small file, it is the only one.
export function imperialCuts(kind, farDistance, level = undefined) {
  const full = imperialHull(kind, 'near', level);
  if (!full) return [];
  const far = imperialHull(kind, 'far', level);
  const cuts = [{ ...full, distance: 0 }];
  if (far && far.url !== full.url) cuts.push({ ...far, distance: farDistance });
  return cuts;
}

export function hunterModels(catalogue) {
  const models = { ...catalogue };
  for (const kind of Object.keys(models)) {
    const hull = imperialHull(kind);
    if (hull) models[kind] = { ...hull, built: false }; // (never the built one while its file is coming: universe/glbFleet.js)
  }
  return models;
}

// Measure each cut on its own. A simplified wing can have a slightly
// different span and none of the light behind a ship counts as hull.
// `plate`: the Star Destroyer's paint layer, handed in by a scene in its renderer's own kind (lib/three/hullSurface.js's
// plateHull on the classic renderer, hullSurfaceNodes.js's on the node one): this file is reached by both.
export async function imperialModel(kind, cut, load = loadGLTF, powered = true, { plate = null } = {}) {
  const gltf = await load(cut.url);
  if (!gltf) return null;
  const root = cloneScene(gltf);
  const turn = new THREE.Group();
  turn.rotation.y = cut.nose;
  turn.add(root);
  turn.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(turn, true);
  const size = box.getSize(new THREE.Vector3());
  // Every Imperial ship here is fitted by its nose-to-tail length.
  const k = 1 / Math.max(size.z, 1e-6);
  // The far mesh stays a single draw, with no separate light.
  // The Star Destroyer carries no fill (the Photoreal rule): its paint as its own emissive map was 0.04 to 0.06, a
  // quarter of its sunlit plate, on every face, lit or not. The galaxy's sky (scene.environment) and its ambient
  // light its shade now. The fighters keep theirs till they are looked at.
  if (powered && !cut.distance) lightImperial(kind, root, { fill: kind !== 'destroyer' });
  // One ship, one look: the fleet's Star Destroyer has the flown one's ports and eight heavy gun houses
  // (lib/three/destroyer.js, lib/three/destroyerTurrets.js). Its far mesh has no such material, and is left.
  if (kind === 'destroyer' && !cut.distance) {
    dimPorts(root, FLEET_KEY);
    plate?.(root);
    await loadTurrets(root, undefined, load);
  }
  turn.position.copy(box.getCenter(new THREE.Vector3())).negate();
  const holder = new THREE.Group();
  holder.add(turn);
  holder.scale.setScalar(k);
  return { holder, size: size.multiplyScalar(k), distance: cut.distance };
}

// Geometry and textures belong to the page’s GLTF cache. The light and
// each copy’s own materials can go as soon as the world lets them go.
export function freeImperial({ holder }) {
  holder.traverse((o) => {
    if (o.isInstancedMesh) o.dispose();
    // Projecting the Low hull’s plates creates one geometry per template.
    if (o.material?.userData?.plated) o.geometry.dispose();
    if (o.userData.imperialExhaust) {
      o.geometry.dispose();
      o.material.map?.dispose();
    }
    if (o.material) for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose();
  });
}
