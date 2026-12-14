// The painted surfaces (./surfaces.js, ./surfacesRooms.js) as textures, for
// one place: each painted the first time it is asked for, at the size the
// device’s level gives it (lib/detail’s texScale: a half on Low, the design
// on Mid and High, twice it on Ultra, under each surface’s own most), sharp
// at a slant (textures.js’s sharpen), repeating, and freed with the place.
// Painted on a canvas at load: nothing is fetched. Either renderer: these
// are three’s own textures.
//
//   SURFACES: every recipe by name, { paint, tile, design, most }
//   sizeOf(name, level) → the tile’s side in texels at that level
//   GRAIN: the fine grain’s side in texels, by level
//   createMaps({ level, renderer, paint? }) → {
//     of(name) → { map, normalMap, orm, alphaMap | null, tile, size }   orm: occlusion red, roughness green, metal blue
//     grain() → the fine grain every surface wears close to (./surfacesRooms.js’s paintDetail)
//     painted() → [{ name, size }], what has been painted so far
//     dispose() }
//     paint: (name, size) → the painter’s build, in place of the recipe (a test’s)

import * as THREE from 'three';
import { texScale } from '../../detail';
import { sharpen } from '../textures';
import { STRUCTURE } from './surfaces';
import { ROOMS, paintDetail } from './surfacesRooms';

export const SURFACES = Object.freeze({ ...STRUCTURE, ...ROOMS });
export const GRAIN = Object.freeze({ low: 256, mid: 512, high: 512, ultra: 1024 });

export function sizeOf(name, level) {
  const s = SURFACES[name];
  if (!s) throw new Error(`no surface called ${name}`);
  return Math.round(s.design * texScale(s.design, { level, max: s.most }));
}

export function createMaps({ level = 'high', renderer = null, paint = null } = {}) {
  const made = new Map();
  const own = [];
  let fine = null;
  const texture = (canvas, colour) => {
    const t = sharpen(new THREE.CanvasTexture(canvas), { renderer, color: colour, wrap: true });
    own.push(t);
    return t;
  };
  return {
    of(name) {
      const had = made.get(name);
      if (had) return had;
      const size = sizeOf(name, level);
      const built = paint ? paint(name, size) : SURFACES[name].paint(size);
      const maps = {
        map: texture(built.colour, true),
        normalMap: texture(built.normal, false),
        orm: texture(built.orm, false),
        alphaMap: built.cut ? texture(built.cut, false) : null,
        tile: SURFACES[name].tile,
        size,
      };
      made.set(name, maps);
      return maps;
    },
    grain() {
      fine ??= texture(paintDetail(GRAIN[level] ?? GRAIN.high), false);
      return fine;
    },
    painted: () => [...made].map(([name, m]) => ({ name, size: m.size })),
    dispose() {
      for (const t of own) t.dispose();
      own.length = 0;
      made.clear();
      fine = null;
    },
  };
}
