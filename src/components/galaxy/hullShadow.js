// The key's shadow from the ship you fly, on itself, in the galaxy: the
// universe map's own (universe/spaceLight.js, C; lib/three/light/heroShadow.js),
// so a hull's towers, trenches and wings shade what's behind them as they do on
// the map. Before it no light in the galaxy's space cast a shadow, though
// lib/three/shipLook.js's dressShip has every ship mesh casting and taking one.
//
// The box is framed round the ship's bounds in its own frame, found again when
// its meshes change and every 240 frames; glass takes the shadow and casts none
// (heroShadow's shadowRoles). The light is the galaxy's first sun, wherever the
// scene puts it; with no ship to follow the map keeps its last frame, so the
// shaders the shadow compiled into are never made again.
//
// The map's size is the level's (HULL_SHADOW, as the map's: 512 on Low to 4,096
// on Ultra). Measured on a smooth hull and a creased one at those sizes and
// three sun heights, the framing acnes nowhere and needs no depth offset of a
// hull's own (scripts/hull-acne.mjs; docs/superpowers/evidence/ship-pbr/).
//
//   HULL_SHADOW: the map's size by detail level
//   createHullShadow(renderer, key, level) → { follow(group) → framed?, dispose() }

import * as THREE from 'three';
import { createHeroShadow, heroSignature, heroSphere, shadowRoles } from '../../lib/three/light/heroShadow';

export const HULL_SHADOW = { low: 512, mid: 1024, high: 2048, ultra: 4096 };
// (frames between two measures of the same ship: a part still settling, a cloak's glass)
const AGAIN = 240;

export function createHullShadow(renderer, key, level = 'high') {
  const was = { enabled: renderer.shadowMap.enabled, cast: key.castShadow };
  // (on before anything is compiled: a material made without it would be made again)
  renderer.shadowMap.enabled = true;
  const shadow = createHeroShadow(key, { size: HULL_SHADOW[level] ?? HULL_SHADOW.high });
  const bounds = { of: null, sig: 0, at: new THREE.Vector3(), r: 0, reach: 0, frames: 0 };
  const centre = new THREE.Vector3();
  const takes = (o) => shadowRoles(o.material).receive;
  return {
    shadow,
    follow(group) {
      if (!group) return false;
      const sig = heroSignature(group);
      if (bounds.of !== group || bounds.sig !== sig || bounds.frames >= AGAIN) {
        bounds.of = group;
        bounds.sig = sig;
        bounds.frames = 0;
        heroSphere(group, bounds, takes);
        group.traverse((o) => {
          if (!o.isMesh) return;
          const { cast, receive } = shadowRoles(o.material);
          o.castShadow = cast;
          o.receiveShadow = receive;
        });
      }
      bounds.frames += 1;
      if (!(bounds.r > 0)) return false;
      group.updateWorldMatrix(true, false);
      centre.copy(bounds.at).applyMatrix4(group.matrixWorld);
      shadow.fit(centre, bounds.reach * group.matrixWorld.getMaxScaleOnAxis());
      return true;
    },
    dispose() {
      key.castShadow = was.cast;
      key.shadow.map?.dispose();
      key.shadow.map = null;
      renderer.shadowMap.enabled = was.enabled;
    },
  };
}
