// What the village’s iron reflects (the lamp posts, the railings, the
// brackets and the hinges): the street round it, the sky over it, the
// snow or the setts under it and the shops’ lit windows in between. The
// village has no environment of its own, and a metal with none is black;
// lib/three/light/wornEnv.js’s open-air scene is made of the street’s
// light by the hour and worn by the iron alone, so the grounds’ sky and
// the glass (which mirrors the sky its own way, ./materials.js) are as
// they were.
//
//   reflectAt(L, { snow }) → { ground, fronts, windows }: linear radiance, from ./light.js’s skyAt
//   createStreetEnv({ renderer, sky }) → { bake(L, { snow }) → whether it was baked,
//     wear(materials, k) → how many took it, texture, dispose() }
//   `sky` the village’s sky mesh (./sky.js), drawn in the cube as it is; baked again only once the
//   light has moved AGAIN’s hour or snow since the last, so a relight for a notice bakes nothing

import { PMREMGenerator } from 'three/webgpu';
import { bakeEnv, groundLight, lambert, openScene, shedEnv, sideLight, wearEnv } from '../../../../lib/three/light/wornEnv';

// the albedos the street is drawn in: the setts and flags, the snow on them, the fronts (stone, plaster
// and oak together), and how much of a lit window’s glass shows through its lead
export const REFLECT = { street: 0.25, snow: 0.85, fronts: 0.35, glass: 0.6 };
// the glass lit from inside (./materials.js’s glassLit: hot(0xffa850, 1.8) times the hour’s `windows`)
const GLOW = { colour: [1, 0.659, 0.314], k: 1.8 };
export const AGAIN = { hour: 0.25, snow: 0.05 };

const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const clamp01 = (v) => Math.min(1, Math.max(0, v));
// (hours round the clock: 23.9 and 0.1 are a fifth of an hour apart)
export const hourGap = (a, b) => {
  const d = Math.abs((((a - b) % 24) + 24) % 24);
  return Math.min(d, 24 - d);
};

export function reflectAt(L, { snow = 0 } = {}) {
  const key = { colour: L.key.colour.map(lin), intensity: L.key.intensity, dir: L.key.dir };
  const hemi = { sky: L.hemi.sky.map(lin), ground: L.hemi.ground.map(lin), intensity: L.hemi.intensity };
  const s = clamp01(snow);
  return {
    ground: lambert(REFLECT.street + (REFLECT.snow - REFLECT.street) * s, groundLight({ key, hemi })),
    fronts: lambert(REFLECT.fronts, sideLight({ key, hemi })),
    windows: GLOW.colour.map((c) => lin(c) * GLOW.k * REFLECT.glass * clamp01(L.windows)),
  };
}

export function createStreetEnv({ renderer = null, sky = null, PMREM = PMREMGenerator } = {}) {
  const open = openScene({ sky });
  const worn = new Map();
  let texture = null;
  let last = null;
  let wearing = [];
  let strength = 1;
  return {
    get texture() {
      return texture;
    },
    bake(L, { snow = 0 } = {}) {
      if (!renderer) return false;
      if (last && hourGap(L.hour, last.hour) < AGAIN.hour && Math.abs(snow - last.snow) < AGAIN.snow) return false;
      open.set(reflectAt(L, { snow }));
      const next = bakeEnv(renderer, open.scene, { PMREMGenerator: PMREM });
      if (!next) return false;
      last = { hour: L.hour, snow };
      const was = texture;
      texture = next;
      // (the new one worn before the old is let go: nothing reads a freed target)
      if (wearing.length) wearEnv(wearing, texture, strength, worn);
      was?.dispose();
      return true;
    },
    wear(materials, k = 1) {
      wearing = materials;
      strength = k;
      return wearEnv(materials, texture, k, worn);
    },
    dispose() {
      shedEnv(worn);
      texture?.dispose();
      texture = null;
      wearing = [];
      open.dispose();
    },
  };
}
