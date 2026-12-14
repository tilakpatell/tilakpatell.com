// The kit’s materials on the classic renderer, made from ./looks.js’s table
// over a place’s painted maps (./maps.js): each made the first time it is
// asked for, so a place paints only the surfaces it wears, and shared by
// every room of the place (a room takes its own copy as it is worn:
// ./room.js). ./libraryNodes.js is its twin on the node renderer.
//
// A lamp you can see is not a lit material: glow() is unlit, its colour
// times its strength written past white into the picture, so the bloom finds
// the lamp and only the lamp; the light it gives is a real light put beside
// it by whoever builds the room.
//
//   createLibrary(maps, { coat? }) → {
//     get(name) → the material of that look (LOOKS’ names: 'deck', 'paint:yellow', 'walnut.wall', …)
//     room(kind) → { wall, floor, ceil }: a kind of room’s three (ROOM_SETS)
//     glow(colour, strength = 4) → an unlit emitter, one a colour and strength
//     screen(texture, boost = 1.4, { transparent, additive, opacity, side }) → an unlit lit screen
//     made() → the names made so far;  dispose() → every material freed (the maps are the maps’)
//   }
//     coat: false leaves the clear coat off (the lightest level)
//   userData on each, for the builder and the room: tile, worldUV, floor, grain, env (./looks.js)

import * as THREE from 'three';
import { GRAIN_OF, LOOKS, ROOM_SETS, tileOf } from './looks';

export function createLibrary(maps, { coat = true } = {}) {
  const made = new Map();
  const glows = new Map();
  const own = [];
  const keep = (m) => (own.push(m), m);
  const build = (name) => {
    const look = LOOKS[name];
    if (!look) throw new Error(`no look called ${name}`);
    const o = { color: look.colour ?? '#ffffff' };
    let tile = look.tile ?? 1;
    if (look.surface) {
      const t = maps.of(look.surface);
      tile = tileOf(look, t.tile);
      Object.assign(o, { map: t.map, normalMap: t.normalMap, roughnessMap: t.orm, metalnessMap: t.orm, aoMap: t.orm, roughness: look.roughness ?? 1, metalness: look.metalness ?? 1 });
      if (look.cut && t.alphaMap) Object.assign(o, { alphaMap: t.alphaMap, alphaTest: 0.5, side: THREE.DoubleSide });
      if (look.normal) o.normalScale = new THREE.Vector2(look.normal, look.normal);
    } else {
      Object.assign(o, { roughness: look.roughness ?? 0.5, metalness: look.metalness ?? 0 });
      if (look.plain === true) {
        const t = maps.of('micro');
        const k = look.normal ?? 0.25;
        Object.assign(o, { roughnessMap: t.orm, normalMap: t.normalMap, normalScale: new THREE.Vector2(k, k) });
      }
    }
    if (look.glass) Object.assign(o, { transparent: true, opacity: look.glass, depthWrite: false, side: THREE.DoubleSide });
    const physical = Boolean(look.coat && coat) || Boolean(look.glass);
    if (look.coat && coat) Object.assign(o, { clearcoat: look.coat[0], clearcoatRoughness: look.coat[1] });
    const m = keep(physical ? new THREE.MeshPhysicalMaterial(o) : new THREE.MeshStandardMaterial(o));
    m.name = name;
    Object.assign(m.userData, { tile, worldUV: Boolean(look.world), floor: Boolean(look.floor), grain: m.normalMap ? GRAIN_OF(look, tile) : null, env: look.env ?? 1 });
    return m;
  };
  const lib = {
    get(name) {
      let m = made.get(name);
      if (!m) made.set(name, (m = build(name)));
      return m;
    },
    room(kind) {
      const set = ROOM_SETS[kind];
      if (!set) throw new Error(`no room set called ${kind}`);
      return { wall: lib.get(set.wall), floor: lib.get(set.floor), ceil: lib.get(set.ceil) };
    },
    glow(colour, strength = 4) {
      const key = `${colour}:${strength}`;
      let m = glows.get(key);
      if (!m) glows.set(key, (m = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(strength) }))));
      return m;
    },
    screen(texture, boost = 1.4, { transparent = true, additive = false, opacity = 1, side = THREE.DoubleSide } = {}) {
      return keep(
        new THREE.MeshBasicMaterial({
          map: texture,
          color: new THREE.Color(boost, boost, boost),
          transparent,
          depthWrite: !transparent,
          side,
          blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
          opacity,
        }),
      );
    },
    made: () => [...made.keys()],
    dispose() {
      for (const m of own) m.dispose();
      own.length = 0;
      made.clear();
      glows.clear();
    },
  };
  return lib;
}
