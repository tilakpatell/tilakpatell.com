// A jump's flash, drawn: the light a ship drops out of hyperspace in, or
// goes in, where it is (./arrive.js says how bright, frame by frame). Each
// is a soft added ball, hot past the bloom's threshold as a respawn's flash
// is (crash.js), from a pool: one an owner while it's shown, none past the
// pool's size (a flash missed, never a frame dropped).
//
// createJumpFlashes(parent, { most }) → { show(owner, at, size, strength),
//   sweep(), count, dispose() }
//   show: `owner`'s flash this frame at `at` ({ x, y, z }, `parent`'s space),
//   `size` map units across at its brightest, `strength` how bright (0 none);
//   sweep(): hides every flash not shown since the last sweep (once a frame)

import * as THREE from 'three';

// its colour at a strength of 1 (a respawn's, crash.js), and how small it starts
export const JUMP_FLASH = Object.freeze({ colour: Object.freeze([1.6, 2.3, 4]), least: 0.4 });

export function createJumpFlashes(parent, { most = 8 } = {}) {
  const geometry = new THREE.SphereGeometry(0.5, 12, 8);
  const meshes = Array.from({ length: most }, () => {
    const m = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    m.visible = false;
    m.frustumCulled = false;
    m.renderOrder = 4;
    m.name = 'a jump’s flash';
    parent.add(m);
    return m;
  });
  const free = [...meshes];
  const held = new Map(); // owner → { mesh, shown }
  return {
    show(owner, at, size, strength) {
      let h = held.get(owner);
      if (!(strength > 0.01)) {
        if (h) h.mesh.visible = false;
        return;
      }
      if (!h) {
        const mesh = free.pop();
        if (!mesh) return;
        h = { mesh, shown: true };
        held.set(owner, h);
      }
      h.shown = true;
      const m = h.mesh;
      m.visible = true;
      m.position.set(at.x, at.y, at.z);
      m.scale.setScalar(size * (JUMP_FLASH.least + (1 - JUMP_FLASH.least) * Math.min(1, strength)));
      m.material.color.setRGB(JUMP_FLASH.colour[0], JUMP_FLASH.colour[1], JUMP_FLASH.colour[2]).multiplyScalar(strength);
    },
    sweep() {
      for (const [owner, h] of held) {
        if (h.shown && h.mesh.visible) {
          h.shown = false;
          continue;
        }
        h.mesh.visible = false;
        free.push(h.mesh);
        held.delete(owner);
      }
    },
    get count() {
      return held.size;
    },
    dispose() {
      for (const m of meshes) {
        m.removeFromParent();
        m.material.dispose();
      }
      geometry.dispose();
      held.clear();
      free.length = 0;
    },
  };
}
