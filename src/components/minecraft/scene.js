// Minecraft, the scene: the terrain's sections (scene/chunks.js) in the one
// block material's three passes (scene/nodes.js) over the pack's texture
// array (scene/atlasTexture.js), under the sky (scene/sky.js), seen from
// the player's eyes at 70° as the game's default, or from behind them
// (rules/view.js, with you a Steve in his skin's colours; sync's `first`,
// the module's F5 or V; the two blended, lib/viewMode). sync(g, alpha) puts the
// camera between the last two ticks, so it's smooth at any frame rate;
// under water the fog closes in blue, as the game's does. The others online
// in your world (sync's `travellers`, ../rules/online.js) walk it as pale
// Steves (scene/others.js).
//
// createScene(rt, { manifest }) → { ready, camera, chunks, sync(g, alpha, travellers?, { first }?),
//   render(renderer), resize, setRenderDistance, dispose }

import * as THREE from 'three';
import { byName } from './rules/blocks.js';
import { sunBrightness } from './rules/time.js';
import { EYE } from './rules/player.js';
import { BIOME_CLIMATE, colormapAt } from './pack/colormap.js';
import { MC, loadBlockArray, loadItemArray, loadSprite, pixels } from './scene/atlasTexture.js';
import { createChunks } from './scene/chunks.js';
import { createCursor } from './scene/cursor.js';
import { createDrops } from './scene/drops.js';
import { createIcons } from './scene/icons.js';
import { TINT_COLOURS, blockMaterial, setFrames } from './scene/nodes.js';
import { createSky } from './scene/sky.js';
import { ghostLight, lightGhosts, makeSteve, ownSteve, stride } from './scene/others.js';
import { NEAR, thirdPose } from './rules/view.js';
import { easeView, hidden } from '../../lib/viewMode';
import { ghostNodeMaterial } from '../middleearth/shared/ghostNodes';
import { ABOVE } from './rules/online.js';
import { createGhostsOf } from '../middleearth/shared/ghostsOf';

const WATER = byName.get('water').id;
const UNDERWATER = new THREE.Vector3(0.02, 0.06, 0.24);

export function createScene(rt, { manifest }) {
  const anims = Object.values(manifest.anim ?? {});
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 1000);
  camera.rotation.order = 'YXZ';
  let distance = 10;
  let materials = null;
  let chunks = null;
  let sky = null;
  let cursor = null;
  let drops = null;
  // the others online here: on the world's own ground where they stand, put
  // back to the height over it they sent (the generator's, the same on the seed)
  let ground = null;
  const others = createGhostsOf({ paint: ghostNodeMaterial, height: (x, z) => (ground ? ABOVE(ground, x, z) : 0), make: makeSteve, animate: stride, tag: 0.3, halo: 0.9 });
  // (and the sky's light on them, theirs alone: scene/others.js)
  const othersLight = ghostLight();
  others.group.add(othersLight);
  scene.add(others.group);
  let othersAt = null;
  // you, from behind: drawn only while the camera is out of your head
  const me = ownSteve();
  me.group.visible = false;
  scene.add(me.group);
  let viewK = null; // (the blend: 0 behind, 1 at the eyes; lib/viewMode)
  const eyeAt = { x: 0, y: 0, z: 0 };

  const ready = (async () => {
    const map = (name) => pixels(`${MC}sprites/${name}.webp`).catch(() => null);
    const [array, items, sun, moon, clouds, grassMap, foliageMap] = await Promise.all([
      loadBlockArray(manifest),
      manifest.items?.length ? loadItemArray(manifest).catch(() => null) : null,
      loadSprite('sun').catch(() => null),
      loadSprite('moon_phases').catch(() => null),
      loadSprite('clouds').catch(() => null),
      map('colormap_grass'),
      map('colormap_foliage'),
    ]);
    // the pack's own greens, for plains until the biomes tint by place (Phase 6)
    const climate = BIOME_CLIMATE.plains;
    const colours = {};
    if (grassMap) colours.grass = colormapAt(grassMap, ...climate);
    if (foliageMap) colours.foliage = colormapAt(foliageMap, ...climate);
    materials = { opaque: blockMaterial({ array, pass: 'opaque', colours }), cutout: blockMaterial({ array, pass: 'cutout', colours }), water: blockMaterial({ array, pass: 'water', colours }) };
    chunks = createChunks(scene, { materials });
    sky = createSky(scene, { sun, moon, clouds });
    const blockLayers = new Map(manifest.blocks.map((t, i) => [t, i]));
    const itemLayers = new Map((manifest.items ?? []).map((t, i) => [t, i]));
    const tints = { ...TINT_COLOURS, ...colours };
    cursor = createCursor(scene, { array, layers: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => blockLayers.get(`destroy_stage_${i}`)) });
    drops = createDrops(scene, { blocks: array, items, blockLayers, itemLayers, colours: tints });
    api.icons = createIcons({ blocks: array.userData.strip, blockLayers, items: items?.userData.strip, itemLayers, tints });
    api.chunks = chunks;
    setRenderDistance(distance);
  })();

  function setRenderDistance(n) {
    distance = n;
    camera.far = Math.max(600, (n + 2) * 16 * 1.5);
    camera.updateProjectionMatrix();
    if (!materials) return;
    sky.setFog(n);
    for (const m of Object.values(materials)) {
      m.u.fogNear.value = n * 16 * 0.8;
      m.u.fogFar.value = n * 16;
      m.u.fogColour.value.copy(sky.fog);
    }
  }

  function sync(g, alpha, travellers = [], { first = true } = {}) {
    const p = g.player;
    ground = g.gen?.height ?? null;
    // (their clock in seconds, from the game's ticks)
    const t = (g.ticks + alpha) / 20;
    const dt = othersAt === null ? 0 : Math.max(0, Math.min(0.25, t - othersAt));
    others.update(travellers, t, dt);
    othersAt = t;
    const prev = g.prev ?? p;
    const eye = p.sneak ? EYE.sneak : EYE.stand;
    const fx = prev.x + (p.x - prev.x) * alpha;
    const fy = prev.y + (p.y - prev.y) * alpha;
    const fz = prev.z + (p.z - prev.z) * alpha;
    camera.position.set(fx, fy + eye, fz);
    camera.rotation.set(p.pitch, p.yaw, 0);
    // behind you, unless it's your eyes that were asked for: the camera
    // eased between the two, and you drawn once it's clear of your head
    viewK = easeView(viewK ?? (first ? 1 : 0), first, dt);
    let shown = false;
    if (viewK < 1) {
      eyeAt.x = fx;
      eyeAt.y = fy + eye;
      eyeAt.z = fz;
      const v = thirdPose(g.world, eyeAt, p.yaw, p.pitch);
      const k = 1 - viewK * viewK * (3 - 2 * viewK);
      camera.position.set(fx + (v.pos.x - fx) * k, eyeAt.y + (v.pos.y - eyeAt.y) * k, fz + (v.pos.z - fz) * k);
      camera.up.set(v.up.x, v.up.y, v.up.z);
      camera.lookAt(v.look.x, v.look.y, v.look.z);
      camera.up.set(0, 1, 0);
      shown = !hidden(viewK) && v.room > NEAR;
    }
    me.group.visible = shown;
    if (shown) {
      me.group.position.set(fx, fy, fz);
      me.group.rotation.y = p.yaw + Math.PI;
      const speed = Math.hypot(p.vx, p.vz) * 20;
      stride(me, t, { moving: speed > 0.4, speed }, dt);
      // (the arm goes at a block while it's being broken, three strokes a second)
      me.strike(g.breaking ? 1 - ((t * 3) % 1) : 0);
    }
    if (!materials) return;
    // the hour: the sky, and how much of the sky's light reaches the blocks
    sky.update(g.time + alpha, camera, distance * 16, g.ticks + alpha);
    const sun = sunBrightness(g.time + alpha);
    lightGhosts(othersLight, sun);
    me.light(sun);
    for (const m of Object.values(materials)) {
      m.u.sun.value = sun;
      setFrames(m, anims, g.ticks);
    }
    // the block under the crosshair, and its crack while it's being broken
    const br = g.breaking;
    cursor.set(g.cursor, br && g.cursor && br.x === g.cursor.x && br.y === g.cursor.y && br.z === g.cursor.z ? Math.min(9, Math.floor(br.progress * 10)) : -1);
    drops.sync(g.drops, g.ticks + alpha);
    // the eye under water: a close blue fog
    const wet = g.world.get(camera.position.x, camera.position.y, camera.position.z) === WATER;
    for (const m of Object.values(materials)) {
      m.u.fogColour.value.copy(wet ? UNDERWATER : sky.fog);
      m.u.fogNear.value = wet ? 0 : distance * 16 * 0.8;
      m.u.fogFar.value = wet ? 14 : distance * 16;
    }
  }

  const api = {
    scene,
    camera,
    ready,
    chunks: null,
    icons: null,
    get materials() {
      return materials;
    },
    sync,
    setRenderDistance,
    render(renderer) {
      // (the columns nearest the eye first)
      chunks?.flush(camera.position.x, camera.position.z);
      renderer.render(scene, camera);
    },
    resize(w, h) {
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    },
    dispose() {
      me.dispose();
      others.dispose();
      othersLight.dispose();
      chunks?.dispose();
      sky?.dispose();
      cursor?.dispose();
      drops?.dispose();
      for (const m of Object.values(materials ?? {})) {
        m.u.atlas.value?.dispose();
        m.dispose();
      }
    },
  };
  return api;
}
