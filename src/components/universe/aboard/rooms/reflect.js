// What a walked ship's polished things mirror: the room itself, lit by its own lamps, taken once. The walk's picture
// bakes its environment from the space dome outside (lib/three/picture.js's sky, near black), so without this a steel
// rail, a chrome tap or a lacquered panel inside the Falcon or the RV reflected nothing, the fault GRAPHICS.md names
// ("a black environment is a fault"). A cube is taken from a point in the room (three's PMREM, prefiltered for every
// roughness) and set as the `envMap` of each lit finish under it: a material's own envMap wins over the scene's, so
// the picture's sky bake is left as it is for everything else. At a size by tier (smaller on Low and Mid, never left
// out); not on the node renderer, whose PMREM is another class (the room keeps the picture's sky there, as before).
// The wearing and the giving back are lib/three/light/wornEnv.js's (wearEnv, shedEnv), so dispose() hands each
// finish its own envMap and envMapIntensity again; what is this file's own is where the cube is taken, its size by
// level and which finishes take it. (wornEnv's bakeEnv takes no point or size, so the cube is taken here.)
//
// In two steps, so the room's shaders are made once: roomProbe wears a black cube of the probe's size before the room
// is first drawn (its finishes' programs made with an envMap in them), and take() draws the room into a cube of the
// same size and swaps it in, which three reads through the same programs. The walk calls take() on its first frame
// aboard, as the room is drawn: the star aimed, the key's shadow made, the programs the frame needs made by the
// cube's own drawing. A cube taken before then mirrored a room no frame drew: the star's disc where it waits at the
// ship's origin, the key through every wall with no shadow yet, and a second set of programs to make (2026-12-19).
//
//   ROOM_PROBE: { size (by tier), near, far (metres: far enough for the stars past the glass), intensity }
//   probeSize(tier, renderer) → size | null   (pure: null with no renderer or on the node renderer)
//   reflects(material, skip) → boolean        (pure: a lit finish with no environment of its own, not a glow)
//   roomProbe(renderer, { tier, skip, intensity, under }) → { take(root, at, { hide }), taken, texture, count,
//     dispose } | null: the finishes under `under` worn with a black cube now; take() draws `root` from `at`
//     ([x, y, z], the room's frame) with each of `hide` unseen, once, and swaps it in
//   reflectRoom(renderer, root, { at, tier, skip, intensity, under, hide }) → the probe, worn and taken at once
import * as THREE from 'three';
import { shedEnv, wearEnv } from '../../../../lib/three/light/wornEnv';

export const ROOM_PROBE = Object.freeze({
  // (64 px a face at most: a room's walls seen blurred by every finish rougher than a mirror; 256 drew the Falcon's
  // 4 million triangles into six faces twice over, and filtered sixteen times the texels)
  size: Object.freeze({ low: 32, mid: 32, high: 64, ultra: 64 }),
  near: 0.05,
  far: 450,
  intensity: 1,
});

export function probeSize(tier, renderer) {
  if (!renderer || renderer.isWebGPURenderer) return null;
  return ROOM_PROBE.size[tier] ?? ROOM_PROBE.size.high;
}

const luma = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

export function reflects(material, skip = new Set()) {
  if (!material?.isMeshStandardMaterial || material.isShaderMaterial || skip.has(material)) return false;
  if (material.envMap) return false;
  // (a glow is light, not a surface: GRAPHICS.md, "what gives light is drawn as light")
  return !(material.emissive && luma(material.emissive) * (material.emissiveIntensity ?? 1) > 0.5 && luma(material.color) < 0.1);
}

// (`scene` from `at` as a cube of the probe's size: of an empty scene, black)
const cubeOf = (pmrem, size, scene, at = [0, 0, 0]) => pmrem.fromScene(scene, 0, ROOM_PROBE.near, ROOM_PROBE.far, { size, position: new THREE.Vector3(...at) });

export function roomProbe(renderer, { tier = 'high', skip = new Set(), intensity = ROOM_PROBE.intensity, under } = {}) {
  const size = probeSize(tier, renderer);
  if (!size || !under) return null;
  // (one generator from the black cube to the taken one, so its filters' programs are made once, not let go between)
  let pmrem = new THREE.PMREMGenerator(renderer);
  let target = cubeOf(pmrem, size, new THREE.Scene());
  // (each finish worn at its own envMapIntensity times the probe's, a pane's 0.25 kept a pane's)
  const worn = new Map();
  under.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material ?? [])) {
      if (worn.has(m) || !reflects(m, skip)) continue;
      wearEnv([m], target.texture, intensity * (m.envMapIntensity ?? 1), worn);
    }
  });
  const probe = {
    taken: false,
    texture: target.texture,
    count: worn.size,
    take(root, at, { hide = [] } = {}) {
      if (probe.taken || !root || !at) return probe.taken;
      const was = hide.map((o) => o.visible);
      for (const o of hide) o.visible = false;
      let cube;
      try {
        cube = cubeOf(pmrem, size, root, at);
      } finally {
        hide.forEach((o, i) => (o.visible = was[i]));
        pmrem.dispose();
        pmrem = null;
      }
      // (the same size and kind as the black one: no program made again)
      for (const [m, own] of worn) wearEnv([m], cube.texture, intensity * (own.envMapIntensity ?? 1), worn);
      target.dispose();
      target = cube;
      probe.texture = cube.texture;
      return (probe.taken = true);
    },
    dispose() {
      shedEnv(worn);
      target.dispose();
      pmrem?.dispose();
    },
  };
  return probe;
}

export function reflectRoom(renderer, root, { at, hide, under = root, ...rest } = {}) {
  if (!root || !at) return null;
  const probe = roomProbe(renderer, { ...rest, under });
  probe?.take(root, at, { hide });
  return probe;
}
