// The kit’s materials on the classic renderer, made from ./looks.js’s table
// over a place’s painted maps (./maps.js): each made the first time it is
// asked for, so a place paints only the surfaces it wears, and shared by
// every room of the place (a room takes its own copy as it is worn:
// ./room.js). The owner’s reference station’s library (its kit.js’s
// makeLib), name for name, so a room written for it reads `L.deck`,
// `L.pYellow`, `L.rm.bayA.wall` here unchanged. The classic renderer’s; it
// has no twin on the node renderer yet.
//
// A lamp you can see is not a lit material: glow() is unlit, its colour
// times its strength written past white into the picture, so the bloom finds
// the lamp and only the lamp; the light it gives is a real light put beside
// it by whoever builds the room.
//
//   createLibrary(maps, { coat? }) → L: a material a look by its name (L.deck, L.pYellow, L.chrome …), and
//     L.rm.<prom | bayA | bayB | bayC | bayD | deck>.<wall | floor | ceil>: a kind of room’s three;
//     L.made() → the names made so far;  L.dispose() → every material freed (the maps are the maps’)
//     coat: false leaves the clear coat off
//   glow(colour, strength = 4) → an unlit emitter, one a colour and strength, kept a page
//   screenMat(texture, boost = 1.4, { transparent, additive, opacity, side }) → an unlit lit screen
//   L.std(maps, o?, tile = 2), L.plain(o, tile = 0), L.phys(o, tile = 0): a material of a station’s own, the
//     reference’s makeLib’s three makers (a painted surface’s maps, ./maps.js’s of(); a plain standard one; a
//     physical one), freed with the rest;  L.roomSet(wall, floor, ceilColour, { wall, floor, wallTile,
//     floorTile, ceil }) → { wall, floor, ceil }: a room’s three from its surfaces’ names, the walls and
//     ceiling laid by where they stand, the floor taking the mirror;  L.wuv(m), L.fl(m): those two flags;
//     L.own(texture): a texture a station made that is freed with the library
//   userData on each, for the builder and the room: tile, worldUV, planar (it takes the floor’s mirror),
//     detail ([scale, lean, rough] where it is not the room’s default; false for none), envI (how
//     strongly it reads the room’s cube), shared (the room takes a copy of its own)

import * as THREE from 'three';
import { LOOKS, ROOM_SETS, tileOf } from './looks';
import { isScanned } from './scanned';

const glows = new Map();
export function glow(colour, strength = 4) {
  const key = `${colour}:${strength}`;
  let m = glows.get(key);
  if (!m) glows.set(key, (m = new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(strength) })));
  return m;
}

export function screenMat(texture, boost = 1.4, opts = {}) {
  return new THREE.MeshBasicMaterial({
    map: texture,
    color: new THREE.Color(boost, boost, boost),
    transparent: opts.transparent ?? true,
    depthWrite: false,
    side: opts.side ?? THREE.DoubleSide,
    blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    opacity: opts.opacity ?? 1,
  });
}

export function createLibrary(maps, { coat = true } = {}) {
  const made = new Map();
  const build = (name) => {
    const look = LOOKS[name];
    if (!look) throw new Error(`no look called ${name}`);
    const o = {};
    if (look.colour) o.color = look.colour;
    let tile = look.tile ?? 1;
    if (look.surface) {
      const t = maps.of(look.scan ?? look.surface);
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
    const m = physical ? new THREE.MeshPhysicalMaterial(o) : new THREE.MeshStandardMaterial(o);
    m.name = name;
    Object.assign(m.userData, { shared: true, tile, worldUV: Boolean(look.world), planar: Boolean(look.floor) });
    if (look.grain !== undefined) m.userData.detail = look.grain; // (false: none, room.js’s patch)
    if (look.env) m.userData.envI = look.env;
    // (the wear is the scan’s: his painted surface, standing in until the set has come, draws as it always did)
    if (look.wear && maps.of(look.scan ?? look.surface).scanned) m.userData.wear = look.wear;
    return m;
  };
  const get = (name) => {
    let m = made.get(name);
    if (!m) made.set(name, (m = build(name)));
    return m;
  };
  // (a station’s own materials, the reference’s std, plain and phys, and the textures it hands over)
  const own = [];
  const ownTex = [];
  const mine = (m, tile) => {
    m.userData.shared = true;
    m.userData.tile = tile;
    own.push(m);
    return m;
  };
  // (a surface by its name, or its maps as given: the reference passed T.<name>)
  const surface = (name) => (typeof name === 'string' ? maps.of(name) : name);
  // (a scanned surface’s tile is a whole number of his: `scale`, so his tile given here lays it right)
  const std = (t, o = {}, tile = 2) => mine(new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, roughnessMap: t.orm, metalnessMap: t.orm, aoMap: t.orm, roughness: 1, metalness: 1, ...o }), tile * (t.scale ?? 1));
  // (a room's wall or floor of a scanned surface, once its set has come, wears the room: ./room.js's wear)
  const worn = (m, name, kind) => (typeof name === 'string' && isScanned(name) && maps.of(name).scanned ? ((m.userData.wear = kind), m) : m);
  const wuv = (m) => ((m.userData.worldUV = true), m);
  const fl = (m) => ((m.userData.planar = true), m);
  const L = {
    made: () => [...made.keys()],
    std,
    plain: (o, tile = 0) => mine(new THREE.MeshStandardMaterial(o), tile),
    phys: (o, tile = 0) => mine(new THREE.MeshPhysicalMaterial(o), tile),
    wuv,
    fl,
    roomSet: (wall, floor, ceilColour = 0xa0a4aa, o = {}) => ({
      wall: worn(wuv(std(surface(wall), o.wall || {}, o.wallTile || 2)), wall, 'wall'),
      floor: worn(fl(std(surface(floor), o.floor || {}, o.floorTile || 2)), floor, 'floor'),
      ceil: wuv(std(surface(o.ceil || 'ceil'), { color: ceilColour }, 2)),
    }),
    own: (t) => (ownTex.push(t), t),
    dispose() {
      for (const m of made.values()) m.dispose();
      made.clear();
      for (const m of own) m.dispose();
      own.length = 0;
      for (const t of ownTex) t.dispose();
      ownTex.length = 0;
    },
  };
  for (const name of Object.keys(LOOKS)) if (!name.startsWith('rm.')) Object.defineProperty(L, name, { get: () => get(name), enumerable: true });
  L.rm = {};
  for (const [kind, set] of Object.entries(ROOM_SETS)) {
    const three = {};
    for (const part of ['wall', 'floor', 'ceil']) Object.defineProperty(three, part, { get: () => get(set[part]), enumerable: true });
    L.rm[kind] = three;
  }
  return L;
}
