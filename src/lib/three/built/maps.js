// The painted surfaces (./surfaces.js, ./surfacesRooms.js, ./surfacesHome.js) as textures, for
// one place: each painted the first time it is asked for, at the size the
// level gives a tile (./roomRules.js’s LEVELS: `tex`, the deck’s own `deck`,
// the lesser surfaces half), sharp at a slant (textures.js’s sharpen),
// repeating, and freed with the place. Painted on a canvas at load: nothing
// is fetched. Either renderer: these are three’s own textures.
//
//   SURFACES: every recipe by name, { paint, tile, size }
//   sizeOf(name, { tex, deck }) → the tile’s side in texels
//   createMaps({ tex, deck, grain, renderer, paint? }) → {
//     of(name) → { map, normalMap, orm, alphaMap | null, tile, size }   orm: occlusion red, roughness green, metal blue
//     grain() → the fine grain every surface wears close to (./surfacesRooms.js’s paintDetail), `grain` texels
//     painted() → [{ name, size, ms }], what has been painted so far and how long each took
//     dispose() }
//     paint: (name, size) → the painter’s build, in place of the recipe (a test’s)
//   and the scanned surfaces (./scanned.js’s SCANS: his surface with a CC0 scan of its material laid in), on
//   createMaps({ …, scanLevel, scanBase, load }): load(url, { color }) → Promise<Texture> (lib/three/textures’
//   loadTexture), scanLevel the quality level’s name, scanBase the bucket’s URL
//     scan(names) → Promise<names arrived>: fetches those sets at the level’s size; one that fails is left out
//     of(scanned name) → the set as it arrived ({ …, tile, scale: its tile over his }), else his painted surface
//       it stands for (`from`), so a set that has not come shows what it replaces, never nothing
//     scanned() → the names that arrived

import * as THREE from 'three';
import { ROLES, SCANS, SCAN_SIZE, SIDE, isScanned, scanUrl } from './scanned';
import { sharpen } from '../textures';
import { STRUCTURE } from './surfaces';
import { ROOMS, paintDetail } from './surfacesRooms';
import { HOME } from './surfacesHome';

export const SURFACES = Object.freeze({ ...STRUCTURE, ...ROOMS, ...HOME });

export function sizeOf(name, { tex = 1024, deck = tex } = {}) {
  const s = SURFACES[name];
  if (!s) throw new Error(`no surface called ${name}`);
  if (s.size === 'deck') return deck;
  return s.size > 1 ? s.size : Math.round(tex * s.size);
}

export function createMaps({ tex = 1024, deck = tex, grain = 512, renderer = null, paint = null, now = () => 0, scanLevel = 'high', scanBase = '', load = null } = {}) {
  const made = new Map();
  const scans = new Map();
  const own = [];
  let fine = null;
  const texture = (canvas, colour) => {
    const t = sharpen(new THREE.CanvasTexture(canvas), { renderer, color: colour, wrap: true });
    own.push(t);
    return t;
  };
  const self = {
    of(name) {
      if (isScanned(name)) return scans.get(name) ?? self.of(SCANS[name].from);
      const had = made.get(name);
      if (had) return had;
      const size = sizeOf(name, { tex, deck });
      const t0 = now();
      const built = paint ? paint(name, size) : SURFACES[name].paint(size);
      const maps = {
        map: texture(built.colour, true),
        normalMap: texture(built.normal, false),
        orm: texture(built.orm, false),
        alphaMap: built.cut ? texture(built.cut, false) : null,
        tile: SURFACES[name].tile,
        size,
        ms: Math.round(now() - t0),
      };
      made.set(name, maps);
      return maps;
    },
    grain() {
      fine ??= texture(paintDetail(grain), false);
      return fine;
    },
    painted: () => [...made].map(([name, m]) => ({ name, size: m.size, ms: m.ms })),
    async scan(names) {
      const asked = [...new Set(names)].filter((n) => isScanned(n) && !scans.has(n));
      if (!load) return [];
      const got = await Promise.all(
        asked.map((name) =>
          Promise.all(ROLES.map((role) => load(scanUrl(name, role, scanLevel, scanBase), { color: role === 'color' })))
            .then(([colour, normal, arm]) => {
              const row = SCANS[name];
              const lay = (t, c) => sharpen(t, { renderer, color: c, wrap: true });
              scans.set(name, { map: lay(colour, true), normalMap: lay(normal, false), orm: lay(arm, false), alphaMap: null, tile: row.tile, scale: row.tile / row.his, size: SIDE[SCAN_SIZE[scanLevel] ?? '2k'], ms: 0, scanned: true });
              return name;
            })
            .catch(() => null),
        ),
      );
      return got.filter(Boolean);
    },
    scanned: () => [...scans.keys()],
    dispose() {
      for (const t of own) t.dispose();
      own.length = 0;
      made.clear();
      for (const m of scans.values()) for (const t of [m.map, m.normalMap, m.orm]) t.dispose();
      scans.clear();
      fine = null;
    },
  };
  return self;
}
