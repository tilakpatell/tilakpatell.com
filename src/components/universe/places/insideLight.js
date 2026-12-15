// A station's inside, lit as a hangar is: the scene's own three lights set
// for indoors while the dock hides the map (dockScene.js's light()), and what
// metal reflects in there, a room of its own made into an environment map
// once a dock (dockScene.js has the hangar's materials wear it while it
// hides the map, and gives the ship's back the frame it shows it again). Nothing here adds a
// light, so no material is made again for one. The room's reflections are
// the hangar's own: worn by the materials drawn in it (the rooms, the lift,
// who walks and the ship lent to it), never put on the scene, whose
// environment stays the space's.
//
// The key straight down from the roof's strips, white and strong; the fill
// low from one side in the station's own colour (a home station's, or the
// family's glow); the ambient a cool grey well under both, so a hull and a
// wall have a lit top and a shaded side, not the flat grey of a room lit
// evenly. The ship's edges catch the fill (livery.js's rim), from the fill's
// way, as they catch a star's fill out in the map.
//
// The reflections' room: a hangar's box, dark walls and floor, a roof of
// light strips and a band of the station's colour round the walls at deck
// and gantry height, drawn into a PMREM at the size the space's is made at
// (spaceEnvironment.js's, PMREMGenerator.fromScene's own 256), so swapping
// one for the other compiles no material again.
//
// INDOORS: { key, fill, ambient }: each light's way toward it (the scene's
//   axes), colour (null: the station's glow) and strength
// RIM = { strength }: the rim's colour, the glow times this
// indoorLights(glow) → { key: { dir, colour, intensity }, fill: { … }, ambient: { colour, intensity },
//   rim: { colour, dir, key } }   (colours as THREE.Colors; dir unit vectors)
// indoorRoom(glow, colours?) → { scene, dispose() }: the reflections' room, in metres round the origin
//   colours: a station's own (a home station's, homeLights.js's reflectOf: { walls, deck, strips, band, mouth },
//   each linear [r, g, b]): its walls and deck, its roof's strips' tint, the band and the bay's mouth
// ENV_SIZE: the PMREM's size
// createIndoorEnv(renderer) → { make(glow, colours?) → a PMREM render target (yours to dispose), dispose() }
// wearEnv(roots, texture, worn) → the PBR materials under roots given this one (but one that keeps a cube of
//   its own room’s, userData.keepEnv: lib/three/built/room.js’s), what each wore before kept
//   in `worn` (a Map); shedEnv(worn, texture) → each given back what it wore (its own cube, or the scene's)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const INDOORS = Object.freeze({
  key: Object.freeze({ dir: Object.freeze([0.18, 1, 0.12]), colour: '#fff3e4', intensity: 2.7 }),
  fill: Object.freeze({ dir: Object.freeze([-0.7, 0.18, -0.55]), colour: null, intensity: 0.7 }),
  ambient: Object.freeze({ colour: '#aab4c4', intensity: 0.34 }),
});
export const RIM = Object.freeze({ strength: 0.8 });
export const ENV_SIZE = 256;

const unit = (d) => new THREE.Vector3(...d).normalize();

export function indoorLights(glow = '#cfe8ff') {
  const g = new THREE.Color(glow);
  const key = { dir: unit(INDOORS.key.dir), colour: new THREE.Color(INDOORS.key.colour), intensity: INDOORS.key.intensity };
  // (the fill the station's colour, lifted toward white so a deep one still lights)
  const fill = { dir: unit(INDOORS.fill.dir), colour: g.clone().lerp(new THREE.Color('#ffffff'), 0.25), intensity: INDOORS.fill.intensity };
  const ambient = { colour: new THREE.Color(INDOORS.ambient.colour), intensity: INDOORS.ambient.intensity };
  return { key, fill, ambient, rim: { colour: g.clone().multiplyScalar(RIM.strength), dir: fill.dir.clone(), key: key.colour } };
}

// the room: boxes, each placed, merged into one geometry a colour
const HALL = { w: 44, h: 16, d: 44 };
const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const merged = (list) => {
  const g = mergeGeometries(list, false);
  for (const x of list) x.dispose();
  return g;
};

export function indoorRoom(glow = '#cfe8ff', colours = null) {
  const own = (rgb, k = 1) => new THREE.Color(rgb[0] * k, rgb[1] * k, rgb[2] * k);
  const scene = new THREE.Scene();
  const made = [];
  const add = (geometry, color, extra = {}) => {
    const material = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide, ...extra });
    const m = new THREE.Mesh(geometry, material);
    made.push(geometry, material);
    scene.add(m);
    return m;
  };
  const { w, h, d } = HALL;
  // the hall: dark walls, a darker deck, the roof's steel between its strips
  add(new THREE.BoxGeometry(w, h, d).translate(0, h / 2 - 2, 0), colours ? own(colours.walls) : new THREE.Color(0.05, 0.055, 0.065)).name = 'room-hall';
  // (a station's own deck, a hair over the hall's floor)
  if (colours) add(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(0, -1.98, 0), own(colours.deck), { side: THREE.DoubleSide }).name = 'room-deck';
  // the roof's light strips, rows along x, bright (over 1: the PMREM keeps it, so a gloss shows a strip, not a smear)
  const strips = [];
  for (let i = -3; i <= 3; i++) strips.push(box(w * 0.8, 0.2, 1.1, 0, h - 2.2, i * 5.5));
  add(merged(strips), colours ? own(colours.strips, 7) : new THREE.Color(7, 6.8, 6.4), { side: THREE.DoubleSide }).name = 'room-strips';
  // a band of the station's colour round the walls, at the deck and at a gantry's height
  const g = colours ? own(colours.band, 2.2) : new THREE.Color(glow).multiplyScalar(2.2);
  const bands = [];
  for (const y of [0.6, 6]) {
    bands.push(box(w - 0.4, 0.35, 0.2, 0, y, -d / 2 + 0.3), box(w - 0.4, 0.35, 0.2, 0, y, d / 2 - 0.3));
    bands.push(box(0.2, 0.35, d - 0.4, -w / 2 + 0.3, y, 0), box(0.2, 0.35, d - 0.4, w / 2 - 0.3, y, 0));
  }
  add(merged(bands), g, { side: THREE.DoubleSide }).name = 'room-bands';
  // and the bay's open side, the space's soft blue beyond it
  add(box(w * 0.6, h * 0.5, 0.2, 0, h * 0.3, d / 2 - 0.15), colours ? own(colours.mouth, 3.2) : new THREE.Color(0.35, 0.45, 0.8), { side: THREE.DoubleSide }).name = 'room-mouth';
  return {
    scene,
    dispose() {
      for (const x of made) x.dispose();
    },
  };
}

export function createIndoorEnv(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  return {
    make(glow, colours = null) {
      const room = indoorRoom(glow, colours);
      try {
        // (the cube's eye at a person's height over the deck, in the hall's middle)
        return pmrem.fromScene(room.scene, 0.02, 0.1, 100, { size: ENV_SIZE, position: new THREE.Vector3(0, 2, 0) });
      } finally {
        room.dispose();
      }
    },
    dispose() {
      pmrem.dispose();
    },
  };
}

// (a texture of the same kind and size as the scene's, worn in its place: the same program, nothing compiled)
const pbr = (m) => m?.isMeshStandardMaterial;
export function wearEnv(roots, texture, worn) {
  for (const root of roots)
    root?.traverse?.((o) => {
      if (!o.isMesh) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material])
        if (pbr(m) && !m.userData.keepEnv && m.envMap !== texture) {
          worn.set(m, m.envMap ?? null); // (what it wore, the map's sky cube or the scene's, kept to give back)
          m.envMap = texture;
        }
    });
}
export function shedEnv(worn, texture) {
  for (const [m, was] of worn) if (m.envMap === texture) m.envMap = was;
  worn.clear();
}
