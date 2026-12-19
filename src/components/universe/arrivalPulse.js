// The arrival ring: as the ship arrives at a place, a ring in the place's own
// colour runs out from its edge past its moons and fades (1.3 s by the
// scene's clock). It lies flat in the place's plane: from above a ring, from
// the chase camera a thin line round the place. Where its band runs past the
// camera, close to it, its near arc would be a flat bar across the whole
// screen, so it fades as the band comes near the camera; and it isn't
// started at all where the camera already sits inside the sweep it would make,
// close to the plane (docked at a station: the ring would only cross it).
//
// Its band is soft at both edges (a colour per ring of vertices, added
// to what's behind), brightest in its middle at today's brightness.
//
// createArrivalPulse() → { mesh, start(at, place, cam), follow(at), update(dt, cam), busy }
//   at: the place's [x, y, z]; place: { size, swatch }; cam: the camera, in the
//   same space as `at` (scene.js's camLocal).
// nearFade(cam, at, radius) → 0..1, sweepOf(size) → the ring's last radius,
// skipsAt(cam, at, size) → true where it isn't started

import * as THREE from 'three';
import { clamp01 } from '../../lib/three/renderer';

export const PULSE = Object.freeze({
  life: 1.3, // s
  from: 1.05, // its first radius, in the place's sizes
  grows: 1.6, // what it grows by, in the place's sizes
  glow: 2.6, // its colour's strength at the start, times (1 - k)²
  inner: 0.97, // the band, in its own radius
  clear: [0.3, 0.8], // the camera's way to the band, in the ring's radii: gone nearer than the first, whole past the second
  near: 0.25, // close to the plane: within this much of its sweep above or below it
});
// the band's brightness across it, inner edge to outer: soft at both edges
export const PROFILE = [0, 1, 0.3];

export const sweepOf = (size) => size * (PULSE.from + PULSE.grows);

const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// how much of it shows from the camera: 1 with its band well clear of the camera (from above, or
// from outside it as a thin line), 0 as the band runs past close by (its near arc a bar)
export function nearFade(cam, at, radius) {
  if (!(radius > 0)) return 0;
  const out = Math.hypot(cam[0] - at[0], cam[2] - at[2]) - radius;
  const way = Math.hypot(out, cam[1] - at[1]) / radius;
  return smoothstep(PULSE.clear[0], PULSE.clear[1], way);
}

// where the camera is inside the sweep it would make, close to its plane
export function skipsAt(cam, at, size) {
  const reach = sweepOf(size);
  return Math.hypot(cam[0] - at[0], cam[2] - at[2]) < reach && Math.abs(cam[1] - at[1]) < reach * PULSE.near;
}

function bandGeometry() {
  // (64 round × 2 across: its 256 triangles, as the flat ring had at 128 × 1)
  const geo = new THREE.RingGeometry(PULSE.inner, 1, 64, PROFILE.length - 1);
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const r = Math.hypot(pos.getX(i), pos.getY(i));
    const ring = Math.round(((r - PULSE.inner) / (1 - PULSE.inner)) * (PROFILE.length - 1));
    col.fill(PROFILE[ring], i * 3, i * 3 + 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

export function createArrivalPulse() {
  const mesh = new THREE.Mesh(bandGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  mesh.name = 'arrival-pulse';
  mesh.rotation.x = -Math.PI / 2;
  mesh.visible = false;
  const swatch = new THREE.Color();
  let on = null; // { at, size, age }

  const pulse = {
    mesh,
    get busy() {
      return on !== null;
    },
    start(at, place, cam) {
      if (cam && skipsAt(cam, at, place.size)) {
        on = null;
        mesh.visible = false;
        return false;
      }
      on = { at: [...at], size: place.size, age: 0 };
      swatch.set(place.swatch);
      mesh.position.set(at[0], at[1], at[2]);
      return true;
    },
    follow(at) {
      if (!on || !at) return false;
      on.at[0] = at[0];
      on.at[1] = at[1];
      on.at[2] = at[2];
      mesh.position.set(at[0], at[1], at[2]);
      return true;
    },
    update(dt, cam) {
      if (!on) return false;
      on.age += dt;
      const k = clamp01(on.age / PULSE.life);
      mesh.visible = k < 1;
      const radius = on.size * (PULSE.from + k * PULSE.grows);
      mesh.scale.setScalar(radius);
      const fade = cam ? nearFade(cam, on.at, radius) : 1;
      mesh.material.color.copy(swatch).multiplyScalar(PULSE.glow * (1 - k) ** 2 * fade);
      if (k >= 1) on = null;
      return on !== null;
    },
    dispose() {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    },
  };
  return pulse;
}
