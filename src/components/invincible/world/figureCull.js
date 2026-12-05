// The cast drawn only where it can be seen. A rigged figure is never culled
// by three (its bones move it out of the box its mesh was made in), so every
// one of the cast in the scene went to the graphics chip each frame, and to
// the shadow map again: a third of a million triangles on a phone for
// people behind the camera or a kilometre off. Each frame a figure's mesh is
// shown only within its tier's reach and inside the view (with room round
// it for its limbs and its shadow); who is in the scene at all stays the
// game's (the holders' own `visible` is never touched).
//
//   seen(d, ahead, side, tier) → bool   pure: `d` metres off, `ahead` along the view, `side` off its axis
//   createFigureCull(scene, { tier }) → { update(camera, dt), stats }

import * as THREE from 'three';

// how far a figure is drawn at all
export const REACH = { low: 260, mid: 420, high: 700, ultra: 1400 };
const ROOM = 8; // metres round a figure that count as in view: a wing, a cape, a shadow across the street
const NEAR = 14; // and within this it is always drawn, wherever the camera looks
const FIND = 1.5; // seconds between looks for figures new to the scene (the cast loads as it's needed)

// `slope` the view's half-width over its depth, at its wider side
export function seen(d, ahead, side, tier = 'mid', slope = 1.2) {
  if (d < NEAR) return true;
  if (d > (REACH[tier] ?? REACH.mid)) return false;
  return ahead > -ROOM && side < ahead * slope + ROOM;
}

export function createFigureCull(scene, { tier = 'mid' } = {}) {
  let figures = [];
  let wait = 0;
  const stats = { figures: 0, drawn: 0 };
  const P = new THREE.Vector3();
  const F = new THREE.Vector3();
  return {
    stats,
    update(camera, dt = 0) {
      wait -= dt;
      if (wait <= 0) {
        wait = FIND;
        figures = [];
        scene.traverse((o) => {
          if (o.isSkinnedMesh) figures.push(o);
        });
        stats.figures = figures.length;
      }
      camera.getWorldDirection(F);
      // (the wider of the view's two half-angles, with its aspect)
      const slope = Math.tan(THREE.MathUtils.degToRad(camera.fov ?? 60) / 2) * Math.max(1, camera.aspect ?? 1);
      let drawn = 0;
      for (const m of figures) {
        P.setFromMatrixPosition(m.matrixWorld).sub(camera.position);
        const d = P.length();
        const ahead = P.dot(F);
        const on = seen(d, ahead, Math.sqrt(Math.max(0, d * d - ahead * ahead)), tier, slope);
        if (m.visible !== on) m.visible = on;
        if (on) drawn++;
      }
      stats.drawn = drawn;
    },
  };
}
