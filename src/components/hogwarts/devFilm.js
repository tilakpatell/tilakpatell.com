// What the film script (scripts/cutscene-film.mjs) asks of the world, in development only: the
// face module.js spreads into window.__HOGWARTS__ so that the world can be filmed from a camera
// the script places and a frame taken only once everything near it is in. It reads the world and
// changes nothing of it, except to add the sprites below; the world’s own code is untouched.
//
//   filmHook({ grounds, scene, renderer, camera, wand }) → { settle(), light(), puffs(on, opts), bare() }
//     settle() → Promise: the grounds’ near cells built and every pool and placed model loaded
//       (grounds.settle), the castle’s stone in, and the house’s look put on what came in. It yields
//       on a message channel and not a timer, so it runs under a page clock that stands still
//     light() → { sun: { dir, colour, intensity }, ambient: { colour, intensity }, toneMapping,
//       exposure }, as the scene’s own sun and sky light stand now (dir points from the ground to
//       the sun; colours are '#rrggbb'): what the ship drawn over the film is lit by
//     puffs(on, { kind, around, to, level, canvas })
//       on: add the sprites of `kind` (replacing that kind’s last set), or remove them. `kind` is
//       'cloud' (a tube of puffs from `around` to `to`, dense at the start and gone by three in five
//       of the way: the dive’s cloud break) or 'steam' (a ball of puffs about `around`, the cover
//       of a cut); `level` scales their opacity, 0 to 1; `canvas` is the puff, painted by the
//       script with jumps/cloudPuff.js’s paintPuff (a world may not import that folder). Asked
//       again for the same place, a set only has its opacity changed, so a fade costs no new
//       shader. With `on` false and no kind, every kind is taken away.
//     bare() puts away what the player holds in the view (the wand), so the film is of the world alone
//   puffField(kind, around, to) → { at, size, turn, opacity, s }[]: where the puffs stand, pure
//     and the same each time, so a film made twice is the same film

import * as THREE from 'three';
import { SpriteNodeMaterial } from 'three/webgpu';

// the tint of each kind: the dive’s cloud the blue hour’s white, the steam a warm white
const TINT = { cloud: 0xe4ecff, steam: 0xf2f1ee };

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

export function puffField(kind, around, to = null) {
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
  for (let i = 0; i < 110; i++) {
    // (more of them early: the camera begins in it)
    const s = rand() ** 1.4 * 0.95;
    const th = rand() * Math.PI * 2;
    const r = Math.sqrt(rand()) * 70;
    const at = [0, 1, 2].map((k) => around[k] + dir[k] * len * s + (u[k] * Math.cos(th) + w[k] * Math.sin(th)) * r);
    // (full to an eighth of the way, gone by three in five: the cloud thins and breaks, the world there beyond it)
    const opacity = clamp01((0.62 - s) / 0.5) * (0.75 + rand() * 0.25);
    out.push({ at, size: 90 + rand() * 170, turn: rand() * Math.PI * 2, opacity, s });
  }
  return out;
}

// a yield that no clock can hold: a page clock that stands still stops a timer, not a message
const yielded = () =>
  new Promise((resolve) => {
    const c = new MessageChannel();
    c.port1.onmessage = () => {
      c.port1.close();
      resolve();
    };
    c.port2.postMessage(0);
  });

// the most yields settle() waits for the grounds: the page clock standing still, the grounds’ own
// time-out never comes, so this is its cap
const MOST = 6000;

const hex = (c) => `#${c.getHexString()}`;
const round = (x) => Math.round(x * 1000) / 1000;

export function filmHook({ grounds, scene, renderer, camera, wand = null }) {
  void camera;
  const sets = new Map(); // kind → THREE.Group
  const drop = (kind) => {
    const g = sets.get(kind);
    if (!g) return;
    g.removeFromParent();
    for (const s of g.children) s.material.dispose();
    sets.delete(kind);
  };
  return {
    async settle() {
      let n = 0;
      await grounds.settle({
        wait: Infinity,
        alive: () => n < MOST,
        frame: () => {
          n += 1;
          return yielded();
        },
      });
      await grounds.castle?.ready;
    },
    bare() {
      wand?.visible?.(false);
    },
    light() {
      const sun = scene.children.find((o) => o.isDirectionalLight);
      const sky = scene.children.find((o) => o.isHemisphereLight || o.isAmbientLight);
      const dir = sun ? new THREE.Vector3().subVectors(sun.position, sun.target?.position ?? new THREE.Vector3()).normalize() : new THREE.Vector3(0, 1, 0);
      return {
        sun: { dir: dir.toArray().map(round), colour: hex(sun?.color ?? new THREE.Color(0xffffff)), intensity: round(sun?.intensity ?? 0) },
        ambient: { colour: hex(sky?.color ?? new THREE.Color(0xffffff)), intensity: round(sky?.intensity ?? 0) },
        toneMapping: renderer?.toneMapping ?? THREE.NoToneMapping,
        exposure: round(renderer?.toneMappingExposure ?? 1),
      };
    },
    puffs(on, { kind = null, around = [0, 0, 0], to = null, level = 1, canvas = null } = {}) {
      if (!on) {
        for (const k of kind ? [kind] : [...sets.keys()]) drop(k);
        return;
      }
      const k = kind ?? 'cloud';
      const key = JSON.stringify([around, to]);
      const had = sets.get(k);
      if (had && had.userData.key === key) {
        // (the same place: only the fade)
        for (const [i, p] of puffField(k, around, to).entries()) had.children[i].material.opacity = p.opacity * clamp01(level);
        return;
      }
      drop(k);
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      const group = new THREE.Group();
      group.name = `film:${k}`;
      group.userData.key = key;
      for (const p of puffField(k, around, to)) {
        const material = new SpriteNodeMaterial({ map, color: TINT[k] ?? 0xffffff, transparent: true, depthWrite: false, fog: false });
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
    },
  };
}
