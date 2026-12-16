// A fixed number of point lights handed each frame to whatever glows most
// on screen (an engine, a blast), on the classic renderer. The count never
// changes for a session (a change of count recompiles every lit material);
// a light with nothing to show is at nought. Each candidate's weight fades
// out by its size on screen, as Battlefront's light culling does, so a
// far blast gives its light up before a near one. The design:
// docs/superpowers/specs/2026-12-11-space-light-design.md (F).
//
//   onScreen(reach, distance, focal) → how many pixels across its light reaches
//   sizeFade(px) → 0 under SMALL pixels, 1 over LARGE, smooth between
//   choose(candidates, n, { eye, focal }) → the n that weigh most, each
//       { candidate, k } (k its fade), heaviest first. Pure.
//       A candidate: { at: { x, y, z }, colour (a colour or [r, g, b], linear),
//       strength (the light's intensity), reach (how far it lights) }
//   createLightPool(parent, n) → { lights, set(chosen) }

import * as THREE from 'three';

export const SMALL = 4;
export const LARGE = 24;

export const onScreen = (reach, distance, focal) => (2 * reach * focal) / Math.max(distance, 1e-6);

export function sizeFade(px) {
  const t = Math.min(1, Math.max(0, (px - SMALL) / (LARGE - SMALL)));
  return t * t * (3 - 2 * t);
}

export function choose(candidates, n, { eye, focal }) {
  const weighed = [];
  for (const c of candidates) {
    if (!(c.strength > 0) || !(c.reach > 0)) continue;
    const d = Math.hypot(c.at.x - eye.x, c.at.y - eye.y, c.at.z - eye.z);
    // (the eye inside its reach: as large as it gets)
    const k = d <= c.reach ? 1 : sizeFade(onScreen(c.reach, d, focal));
    if (k > 0) weighed.push({ candidate: c, k, weight: c.strength * k });
  }
  weighed.sort((a, b) => b.weight - a.weight);
  return weighed.slice(0, n).map(({ candidate, k }) => ({ candidate, k }));
}

export function createLightPool(parent, n) {
  const lights = Array.from({ length: n }, () => {
    const l = new THREE.PointLight('#ffffff', 0, 1, 2);
    parent?.add(l);
    return l;
  });
  return {
    lights,
    set(chosen) {
      for (let i = 0; i < lights.length; i++) {
        const l = lights[i];
        const c = chosen[i];
        if (!c) {
          l.intensity = 0;
          continue;
        }
        const { candidate } = c;
        // (a light handed a colour or a place that is not a number goes dark: one NaN light blackens every lit surface)
        const col = candidate.colour;
        const ok = [candidate.at.x, candidate.at.y, candidate.at.z, candidate.reach, candidate.strength * c.k].every(Number.isFinite) && (!Array.isArray(col) || col.every(Number.isFinite));
        if (!ok) {
          l.intensity = 0;
          continue;
        }
        l.position.set(candidate.at.x, candidate.at.y, candidate.at.z);
        if (Array.isArray(candidate.colour)) l.color.setRGB(candidate.colour[0], candidate.colour[1], candidate.colour[2]);
        else l.color.set(candidate.colour);
        if (!(Number.isFinite(l.color.r) && Number.isFinite(l.color.g) && Number.isFinite(l.color.b))) {
          l.color.setRGB(1, 1, 1);
          l.intensity = 0;
          continue;
        }
        l.distance = candidate.reach;
        l.intensity = candidate.strength * c.k;
      }
    },
    dispose() {
      for (const l of lights) l.removeFromParent();
    },
  };
}
