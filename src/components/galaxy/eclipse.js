// A planet's shadow on the galaxy's ships, a point at a time: the system's
// planet, its moons and the giant it orbits handed to the universe map's
// trace (lib/three/light/traced.js's slEclipse: the sun's disc against each
// world's, from each lit point), so a capital half in the planet's shadow is
// half dark. The galaxy's sun has a way and a size, not a place: it is put
// STAR_FAR away along its way, at the angle the sky draws its disc
// (hullShadow.js's sunAngle), which is all the trace reads of it.
//
//   traceOf({ solids, parent, sunDir, sunSize, ship, most }) → { star: { at, r }, casters: [{ at, r }] }
//     (world space; the worlds nearest the ship first, `most` of them)
//   writeTrace(uniforms, trace, camera, keyDir, fix) → uniforms: TRACED's, in the camera's view, shadows on and
//     reflections off (the galaxy has no probe of the worlds to lay them on); `fix` the key's light given back
//     on a hull that traces its own shadow (traced.js's keyFix of what the scene took off the key at the ship)

import * as THREE from 'three';
import { sunAngle } from './hullShadow';

export const STAR_FAR = 1e6;

const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

export function traceOf({ solids = [], parent = null, sunDir, sunSize = 1, ship, most = 3 }) {
  const n = Math.hypot(sunDir[0], sunDir[1], sunDir[2]) || 1;
  const d = [sunDir[0] / n, sunDir[1] / n, sunDir[2] / n];
  const star = { at: [ship[0] + d[0] * STAR_FAR, ship[1] + d[1] * STAR_FAR, ship[2] + d[2] * STAR_FAR], r: STAR_FAR * Math.tan(sunAngle(sunSize)) };
  const worlds = solids.filter((s) => (s.planet || String(s.id).startsWith('moon-')) && s.r > 0.05).map((s) => ({ at: [...s.at], r: s.r }));
  if (parent?.r > 0) worlds.push({ at: [...parent.at], r: parent.r });
  worlds.sort((a, b) => dist2(a.at, ship) - dist2(b.at, ship));
  return { star, casters: worlds.slice(0, Math.max(0, most)) };
}

const v = new THREE.Vector3();
export function writeTrace(u, { star, casters }, camera, keyDir, fix = [1, 1, 1]) {
  const view = camera.matrixWorldInverse;
  v.set(...star.at).applyMatrix4(view);
  u.uSlStar.value.set(v.x, v.y, v.z, star.r);
  const slots = u.uSlWorld.value.length;
  for (let i = 0; i < slots; i++) {
    const c = casters[i];
    if (!c) {
      u.uSlWorld.value[i].set(0, 0, 0, 0);
      continue;
    }
    v.set(...c.at).applyMatrix4(view);
    u.uSlWorld.value[i].set(v.x, v.y, v.z, c.r);
    u.uSlWorldAir.value[i].set(1, 1, 1, 0);
  }
  u.uSlKeyDir.value.set(...keyDir).transformDirection(view);
  u.uSlKeyFix.value.set(fix[0], fix[1], fix[2]);
  u.uSlTrace.value.set(1, 0);
  return u;
}
