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
//   createMaps({ …, scanLevel, scanBase, decode }): decode(url) → Promise<ImageBitmap>, the file decoded off the
//   main thread and turned for GL (./scanDecode.js); scanLevel the quality level’s name; scanBase the bucket’s URL
//     of(scanned name) → its own textures, his painted pictures until its set is held (the same textures then
//       carry the set, so every room’s copy of a material wearing them follows); without `decode`, his painted
//       surface itself, as before there were scans
//     want(names) → Promise<names arrived>: fetches those sets at the level’s size, each laid in its textures at
//       its repeat; one that fails, or is released before it comes, is left out
//     release(names) → his painted pictures back in their textures, the sets’ decoded images freed
//     held() → the names held or on their way

import * as THREE from 'three';
import { ROLES, SCANS, isScanned, repeatOf, scanUrl } from './scanned';
import { sharpen } from '../textures';
import { STRUCTURE } from './surfaces';
import { ROOMS, paintDetail } from './surfacesRooms';
import { HOME } from './surfacesHome';
import { EXPERIENCE } from './surfacesExperience';

export const SURFACES = Object.freeze({ ...STRUCTURE, ...ROOMS, ...HOME, ...EXPERIENCE });

export function sizeOf(name, { tex = 1024, deck = tex } = {}) {
  const s = SURFACES[name];
  if (!s) throw new Error(`no surface called ${name}`);
  if (s.size === 'deck') return deck;
  return s.size > 1 ? s.size : Math.round(tex * s.size);
}

export function createMaps({ tex = 1024, deck = tex, grain = 512, renderer = null, paint = null, now = () => 0, scanLevel = 'high', scanBase = '', decode = null } = {}) {
  const made = new Map();
  const scans = new Map(); // name → its entry: textures of its own, his painted pictures in them until its set comes
  const held = new Map(); // name → the set’s decoded images, laid in its entry’s textures
  const coming = new Set();
  const own = [];
  let fine = null;
  const texture = (canvas, colour) => {
    const t = sharpen(new THREE.CanvasTexture(canvas), { renderer, color: colour, wrap: true });
    own.push(t);
    return t;
  };
  const self = {
    of(name) {
      if (isScanned(name)) {
        if (!decode) return self.of(SCANS[name].from);
        let e = scans.get(name);
        if (!e) {
          const p = self.of(SCANS[name].from);
          const mine = (t) => {
            const c = t.clone();
            own.push(c);
            return c;
          };
          e = { map: mine(p.map), normalMap: mine(p.normalMap), orm: mine(p.orm), alphaMap: null, tile: p.tile, size: p.size, ms: 0, scanned: true, painted: [p.map.source, p.normalMap.source, p.orm.source] };
          scans.set(name, e);
        }
        return e;
      }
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
    async want(names) {
      if (!decode) return [];
      const asked = [...new Set(names)].filter((n) => isScanned(n) && !held.has(n) && !coming.has(n));
      const got = await Promise.all(
        asked.map((name) => {
          coming.add(name);
          return Promise.all(ROLES.map((role) => decode(scanUrl(name, role, scanLevel, scanBase))))
            .then((images) => {
              if (!coming.delete(name)) {
                for (const i of images) i.close?.();
                return null;
              }
              const e = self.of(name);
              const k = repeatOf(SCANS[name]);
              [e.map, e.normalMap, e.orm].forEach((t, i) => {
                t.dispose();
                t.source = new THREE.Source(images[i]);
                t.flipY = false; // (decoded turned already: an image bitmap is not turned as it is sent)
                t.repeat.set(k, k);
                t.needsUpdate = true;
              });
              held.set(name, images);
              return name;
            })
            .catch(() => (coming.delete(name), null));
        }),
      );
      return got.filter(Boolean);
    },
    release(names) {
      for (const name of names) {
        coming.delete(name);
        const images = held.get(name);
        if (!images) continue;
        const e = scans.get(name);
        [e.map, e.normalMap, e.orm].forEach((t, i) => {
          t.dispose();
          t.source = e.painted[i];
          t.flipY = true;
          t.repeat.set(1, 1);
          t.needsUpdate = true;
        });
        for (const i of images) i.close?.();
        held.delete(name);
      }
    },
    held: () => [...held.keys(), ...coming],
    dispose() {
      for (const t of own) t.dispose();
      own.length = 0;
      made.clear();
      for (const images of held.values()) for (const i of images) i.close?.();
      held.clear();
      coming.clear();
      scans.clear();
      fine = null;
    },
  };
  return self;
}
