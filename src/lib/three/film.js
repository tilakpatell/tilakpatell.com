// What the film script (scripts/cutscene-film.mjs) asks of a world, in development only: one face,
// window.__FILM__, the same for every world, so that a world can be filmed from a camera the script
// places and a frame taken only once everything near it is in. A world builds its face here from
// its own scene, camera and steps, and loads this file only behind import.meta.env.DEV, so none of
// it ships. It reads the world and changes nothing of it, except to add the sprites below.
//
//   filmFace({ id, scene, camera, renderer, canvas, open, step, view, settle, act }) → face
//     id        the world’s name, as the script’s table has it
//     open(o)   → seconds: the world held for filming (its hour, if it keeps one, at o.hour and
//               standing still; what the player holds in the view put away; its own panels and
//               prompts out of the frame), and the seconds of steps it has taken since it began
//     step(dt)  one step of the world’s own time, undrawn (its water, its sky, its crowds)
//     view(at, look, fov)  the camera held there, whatever the player’s controls say, until
//               view(null) gives it back
//     settle()  → Promise: what is near the camera built and loaded; the default yields a few times
//     act(name, o) → Promise: something of the world’s own the film shows (Hogwarts’ arrival)
//   The face adds:
//     act('ship', o) → a ship set into the world for the film (./filmShip.js: loaded, posed, its
//               reflections taken), for any world: its own acts are asked for every other name
//     light()   → { sun: { dir, colour, intensity }, ambient: { colour, intensity }, toneMapping,
//               exposure }, as the scene’s own sun and sky light stand now (dir points from the
//               ground to the sun; colours are '#rrggbb'): what the ship drawn over the film is lit by
//     puffs(on, { kind, around, to, level, canvas, tint, scale, list })
//       on: add the sprites of `kind` (replacing that kind’s last set), or remove them. `kind` is
//       'cloud' (a tube of puffs from `around` to `to`, dense at the start and gone by three in five
//       of the way: the dive’s cloud break) or 'steam' (a ball of puffs about `around`, the cover
//       of a cut); `level` scales their opacity, 0 to 1; `tint` is their colour (each kind has its
//       own); `scale` the cloud’s width and its puffs’ size (1: Hogwarts’ 350 m dive); `canvas` is the puff, painted by the script with jumps/cloudPuff.js’s paintPuff (a
//       world may not import that folder). Asked again for the same place, a set only has its
//       opacity changed, so a fade costs no new shader. With `on` false and no kind, every kind is
//       taken away. A node renderer’s puffs are node sprites, any other’s plain ones. `list` places
//       the puffs itself, [{ at, size, opacity, turn }] (a crash’s smoke and dust, each puff where it
//       was left), in place of the kind’s own field.
//   expose(face) → () => void: window.__FILM__ set to the face; the function takes it away again,
//     if it is still that face (a world unmounted, another mounted after it)
//   readLight({ scene, renderer }) → light(), as above
//   puffField(kind, around, to, scale) → { at, size, turn, opacity, s }[]: where the puffs stand, pure
//     and the same each time, so a film made twice is the same film
//   yielded() → Promise: a yield that a page clock standing still can’t hold up (a message, not a timer)

import * as THREE from 'three';
import { SpriteNodeMaterial } from 'three/webgpu';
import { filmShip } from './filmShip';

// the tint of each kind: the cloud a cool white, the steam a warm white, a crash’s smoke and dust
const TINT = { cloud: 0xe4ecff, steam: 0xf2f1ee, smoke: 0x4c4f55, dust: 0x8a7354 };

// a small seeded generator (mulberry32), so the field is the same on every run
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp01 = (x) => Math.min(1, Math.max(0, x));

export function puffField(kind, around, to = null, scale = 1) {
  const rand = seeded(kind === 'steam' ? 71 : 29);
  const out = [];
  if (kind === 'steam') {
    // (round the eye, so that wherever it looks there is steam: sizes of a few metres at a few metres)
    for (let i = 0; i < 48; i++) {
      const u = rand() * 2 - 1;
      const th = rand() * Math.PI * 2;
      const r = 3 + rand() * 8;
      const k = Math.sqrt(1 - u * u);
      const at = [around[0] + r * k * Math.cos(th), around[1] + r * u * 0.8, around[2] + r * k * Math.sin(th)];
      out.push({ at, size: 8 + rand() * 8, turn: rand() * Math.PI * 2, opacity: 0.6 + rand() * 0.4, s: 0 });
    }
    return out;
  }
  const end = to ?? [around[0], around[1] - 300, around[2]];
  const way = [end[0] - around[0], end[1] - around[1], end[2] - around[2]];
  const len = Math.hypot(...way) || 1;
  const dir = way.map((v) => v / len);
  // (two axes across the way, to scatter the puffs about it)
  const side = Math.abs(dir[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  const a = [dir[1] * side[2] - dir[2] * side[1], dir[2] * side[0] - dir[0] * side[2], dir[0] * side[1] - dir[1] * side[0]];
  const al = Math.hypot(...a) || 1;
  const u = a.map((v) => v / al);
  const w = [dir[1] * u[2] - dir[2] * u[1], dir[2] * u[0] - dir[0] * u[2], dir[0] * u[1] - dir[1] * u[0]];
  // (the tube’s width and the puffs’ size: Hogwarts’ 350 m dive is 1, a shorter dive smaller)
  const k = scale;
  for (let i = 0; i < 110; i++) {
    // (more of them early: the camera begins in it)
    const s = rand() ** 1.4 * 0.95;
    const th = rand() * Math.PI * 2;
    const r = Math.sqrt(rand()) * 70 * k;
    const at = [0, 1, 2].map((j) => around[j] + dir[j] * len * s + (u[j] * Math.cos(th) + w[j] * Math.sin(th)) * r);
    // (full to an eighth of the way, gone by three in five: the cloud thins and breaks, the world there beyond it)
    const opacity = clamp01((0.62 - s) / 0.5) * (0.75 + rand() * 0.25);
    out.push({ at, size: (90 + rand() * 170) * k, turn: rand() * Math.PI * 2, opacity, s });
  }
  return out;
}

// a yield that no clock can hold: a page clock that stands still stops a timer, not a message
export const yielded = () =>
  new Promise((resolve) => {
    const c = new MessageChannel();
    c.port1.onmessage = () => {
      c.port1.close();
      resolve();
    };
    c.port2.postMessage(0);
  });

const hex = (c) => `#${c.getHexString()}`;
const round = (x) => Math.round(x * 1000) / 1000;

export function readLight({ scene, renderer }) {
  let sun = null;
  let sky = null;
  // (the brightest of each, wherever in the scene they hang: a world may keep its lights in a group)
  scene.traverse((o) => {
    if (o.isDirectionalLight && o.visible && (!sun || o.intensity > sun.intensity)) sun = o;
    if ((o.isHemisphereLight || o.isAmbientLight) && o.visible && (!sky || o.intensity > sky.intensity)) sky = o;
  });
  const dir = sun ? new THREE.Vector3().subVectors(sun.getWorldPosition(new THREE.Vector3()), sun.target?.getWorldPosition(new THREE.Vector3()) ?? new THREE.Vector3()).normalize() : new THREE.Vector3(0, 1, 0);
  return {
    sun: { dir: dir.toArray().map(round), colour: hex(sun?.color ?? new THREE.Color(0xffffff)), intensity: round(sun?.intensity ?? 0) },
    ambient: { colour: hex(sky?.color ?? new THREE.Color(0xffffff)), intensity: round(sky?.intensity ?? 0) },
    toneMapping: renderer?.toneMapping ?? THREE.NoToneMapping,
    exposure: round(renderer?.toneMappingExposure ?? 1),
  };
}

function puffSets({ scene, renderer }) {
  const sets = new Map(); // kind → THREE.Group
  const drop = (kind) => {
    const g = sets.get(kind);
    if (!g) return;
    g.removeFromParent();
    for (const s of g.children) s.material.dispose();
    g.userData.map?.dispose();
    sets.delete(kind);
  };
  const Material = renderer?.isWebGPURenderer ? SpriteNodeMaterial : THREE.SpriteMaterial;
  return (on, { kind = null, around = [0, 0, 0], to = null, level = 1, canvas = null, tint = null, scale = 1, list = null } = {}) => {
    if (!on) {
      for (const k of kind ? [kind] : [...sets.keys()]) drop(k);
      return;
    }
    const k = kind ?? 'cloud';
    const key = JSON.stringify([around, to, tint, scale, list]);
    const field = () => list?.map((p) => ({ turn: 0, opacity: 1, ...p })) ?? puffField(k, around, to, scale);
    const had = sets.get(k);
    if (had && had.userData.key === key) {
      // (the same place: only the fade)
      for (const [i, p] of field().entries()) had.children[i].material.opacity = p.opacity * clamp01(level);
      return;
    }
    drop(k);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const group = new THREE.Group();
    group.name = `film:${k}`;
    // (a group’s order is sorted on before its members’ own, so it is the group’s too: a world’s
    // water in a group of its own order, as Hobbiton’s, was drawn over a set that was only its sprites’)
    group.renderOrder = 5000;
    group.userData.key = key;
    group.userData.map = map;
    for (const p of field()) {
      const material = new Material({ map, color: tint ?? TINT[k] ?? 0xffffff, transparent: true, depthWrite: false, fog: false });
      material.opacity = p.opacity * clamp01(level);
      material.rotation = p.turn;
      const sprite = new THREE.Sprite(material);
      sprite.position.set(...p.at);
      sprite.scale.set(p.size, p.size, 1);
      sprite.frustumCulled = false;
      // (after the water and the rest that is drawn blended, which would otherwise be drawn over it)
      sprite.renderOrder = 5000;
      group.add(sprite);
    }
    scene.add(group);
    sets.set(k, group);
  };
}

// a camera held by setting it: for a world whose own loop doesn’t move it between the set and the draw
function setCamera(camera) {
  return (at, look, fov) => {
    if (!at) return;
    camera.position.set(...at);
    camera.lookAt(...look);
    if (fov != null && camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
  };
}

export function filmFace({ id, scene, camera, renderer = null, canvas = renderer?.domElement ?? null, open = null, step = null, view = null, settle = null, act = null }) {
  let ship = null;
  return {
    id,
    scene,
    camera,
    renderer,
    canvas,
    open: async (o = {}) => (open ? ((await open(o)) ?? 0) : 0),
    step: (dt) => step?.(dt),
    view: view ?? setCamera(camera),
    async settle() {
      if (settle) return settle();
      for (let i = 0; i < 3; i++) await yielded();
      return undefined;
    },
    act: async (name, o) => {
      if (name === 'ship') return (ship ??= filmShip({ scene, renderer })).act(o ?? {});
      if (!act) throw new Error(`${id}: the film asked for “${name}”, and this world has no acts`);
      return act(name, o);
    },
    light: () => readLight({ scene, renderer }),
    puffs: puffSets({ scene, renderer }),
  };
}

export function expose(face) {
  if (typeof window === 'undefined') return () => {};
  window.__FILM__ = face;
  return () => {
    if (window.__FILM__ === face) delete window.__FILM__;
  };
}
