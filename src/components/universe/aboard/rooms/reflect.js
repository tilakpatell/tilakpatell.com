// What a walked ship's polished things mirror: the room itself, lit by its own lamps, taken once. The walk's picture
// bakes its environment from the space dome outside (lib/three/picture.js's sky, near black), so without this a steel
// rail, a chrome tap or a lacquered panel inside the Falcon or the RV reflected nothing, the fault GRAPHICS.md names
// ("a black environment is a fault"). Once the room is built and its lamps have lit a frame (so every shadow map is
// made), a cube is taken from a point in the room (three's PMREM, prefiltered for every roughness) and set as the
// `envMap` of each lit finish under it: a material's own envMap wins over the scene's, so the picture's sky bake is
// left as it is for everything else. Taken once a build, at a size by tier (smaller on Low and Mid, never left out);
// not on the node renderer, whose PMREM is another class (the room keeps the picture's sky there, as before).
//
//   ROOM_PROBE: { size (by tier), near, far (metres: far enough for the stars past the glass), intensity }
//   probeSize(tier, renderer) → size | null   (pure: null with no renderer or on the node renderer)
//   reflects(material, skip) → boolean        (pure: a lit finish with no environment of its own, not a glow)
//   reflectRoom(renderer, root, { at, tier, skip, intensity, under }) → { texture, count, dispose } | null
//     at: [x, y, z] where the cube is taken (the room's frame); under: the object whose meshes take it (root)
import * as THREE from 'three';

export const ROOM_PROBE = Object.freeze({
  size: Object.freeze({ low: 64, mid: 64, high: 128, ultra: 256 }),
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

export function reflectRoom(renderer, root, { at, tier = 'high', skip = new Set(), intensity = ROOM_PROBE.intensity, under = root } = {}) {
  const size = probeSize(tier, renderer);
  if (!size || !root || !at) return null;
  const pmrem = new THREE.PMREMGenerator(renderer);
  let target;
  try {
    target = pmrem.fromScene(root, 0, ROOM_PROBE.near, ROOM_PROBE.far, { size, position: new THREE.Vector3(...at) });
  } finally {
    pmrem.dispose();
  }
  const seen = new Set();
  under.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material ?? [])) {
      if (seen.has(m) || !reflects(m, skip)) continue;
      seen.add(m);
      m.envMap = target.texture;
      m.envMapIntensity = intensity * (m.envMapIntensity ?? 1);
      m.needsUpdate = true;
    }
  });
  return {
    texture: target.texture,
    count: seen.size,
    dispose() {
      for (const m of seen) if (m.envMap === target.texture) ((m.envMap = null), (m.needsUpdate = true));
      target.dispose();
    },
  };
}
