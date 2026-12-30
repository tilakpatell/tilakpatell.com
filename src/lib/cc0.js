// The CC0 PBR materials the 3D games use (Poly Haven, fetched by
// scripts/cc0.mjs into /games/tex): colour, normal, and AO/roughness/
// metalness packed in one map. A set loads once per game; a material made
// from it can repeat its textures without uploading them again.

import * as THREE from 'three';
import { loadTexture } from './three/textures';

export function createLibrary(renderer) {
  const sets = new Map();
  const made = [];

  // (decoded off the main thread, as sharp at a slant as the device's tier
  // allows, and shared with any other scene that wants the same map)
  const one = (name, file, srgb) =>
    loadTexture(`/games/tex/${name}/${file}.webp`, { renderer, color: srgb, wrap: true }).then((t) => {
      made.push(t);
      return t;
    });

  // Resolves to { color, normal, arm, emission? }, or null if any part can't
  // load (the game then paints its own). `emission` for sets that glow (the
  // facades' lit windows).
  const load = (name, { emission = false } = {}) => {
    if (!sets.has(name)) {
      const parts = [one(name, 'color', true), one(name, 'normal', false), one(name, 'arm', false)];
      if (emission) parts.push(one(name, 'emission', true));
      sets.set(
        name,
        Promise.all(parts)
          .then(([color, normal, arm, glow]) => ({ color, normal, arm, emission: glow ?? null }))
          .catch(() => null),
      );
    }
    return sets.get(name);
  };

  const rep = (t, repeat) => {
    const c = t.clone();
    c.repeat.set(repeat[0], repeat[1]);
    c.needsUpdate = true;
    made.push(c);
    return c;
  };

  // A material from a set, its textures repeated `repeat` times. Clones share
  // the image (and the upload); only the UV transform differs.
  const material = (set, { repeat = [1, 1], metal = false, ...extra } = {}) => {
    const arm = rep(set.arm, repeat);
    return new THREE.MeshStandardMaterial({
      map: rep(set.color, repeat),
      normalMap: rep(set.normal, repeat),
      aoMap: arm,
      aoMapIntensity: 0.9,
      roughnessMap: arm,
      metalnessMap: metal ? arm : null,
      roughness: 1,
      metalness: metal ? 1 : 0,
      emissiveMap: set.emission ? rep(set.emission, repeat) : null,
      emissive: set.emission ? new THREE.Color(1, 1, 1) : new THREE.Color(0, 0, 0),
      ...extra,
    });
  };

  // Just the relief and the shine of a set, for surfaces whose colour comes
  // from elsewhere (painted armour).
  const detail = (set, { repeat = [1, 1] } = {}) => ({ normal: rep(set.normal, repeat), rough: rep(set.arm, repeat) });

  const dispose = () => {
    made.forEach((t) => t.dispose());
    made.length = 0;
    sets.clear();
  };

  return { load, material, detail, dispose };
}
