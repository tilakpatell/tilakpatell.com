import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { MAW, pullAt } from './maw';
import { createPulls } from './pullScene';

// What pulls the ship each frame (pullScene.js), in Node: the Maw's gravity,
// and beside it the tide an event hands it (a black hole's tidal pull,
// events/playSweeps.js), which never adds to the Maw's.

const DT = 0.05;
const at = (d) => {
  const p = MAW.at.map((v, k) => v + [0.6, 0, 0.8][k] * d);
  return { x: p[0], y: p[1], z: p[2], heading: 0, pitch: 0, speed: 0 };
};

describe('the tide beside the Maw', () => {
  it('moves the ship by the tide where the Maw doesn’t pull, its k the tide’s, the Maw’s none', () => {
    const tide = vi.fn(() => ({ v: [1, 0, 0], k: 0.5 }));
    const pulls = createPulls(new THREE.Group(), { tide });
    const ship = at(3 * MAW.reach);
    expect(pullAt(ship.x, ship.y, ship.z)).toBeNull();
    const s = pulls.step(ship, { dt: DT });
    expect(tide).toHaveBeenCalledWith(ship);
    expect(s.x).toBeCloseTo(ship.x + DT, 9);
    expect(s.y).toBeCloseTo(ship.y, 9);
    expect(s.z).toBeCloseTo(ship.z, 9);
    expect(pulls.k).toBe(0.5);
    expect(pulls.maw).toBeNull();
  });

  it('never asks the tide inside the Maw’s reach: the Maw’s own pull, its k and its maw', () => {
    const tide = vi.fn(() => ({ v: [1, 0, 0], k: 0.5 }));
    const pulls = createPulls(new THREE.Group(), { tide });
    const ship = at(0.6 * MAW.reach);
    const g = pullAt(ship.x, ship.y, ship.z);
    expect(g).not.toBeNull();
    const s = pulls.step(ship, { dt: DT });
    expect(tide).not.toHaveBeenCalled();
    expect(pulls.k).toBe(g.k);
    expect(pulls.maw).toEqual(g);
    expect(s.x).toBeCloseTo(ship.x + g.v[0] * DT, 9);
    expect(s.z).toBeCloseTo(ship.z + g.v[2] * DT, 9);
  });

  it('pulls nothing while it’s off (a held pose, a jump, a crossing)', () => {
    const tide = vi.fn(() => ({ v: [1, 0, 0], k: 0.5 }));
    const pulls = createPulls(new THREE.Group(), { tide });
    for (const d of [3 * MAW.reach, 0.6 * MAW.reach]) {
      const ship = at(d);
      expect(pulls.step(ship, { dt: DT, off: true })).toBe(ship);
      expect(pulls.k).toBe(0);
    }
    expect(tide).not.toHaveBeenCalled();
  });

  it('is today’s with no tide, or a tide that gives nothing', () => {
    for (const tide of [undefined, () => null]) {
      const pulls = createPulls(new THREE.Group(), tide ? { tide } : {});
      const ship = at(3 * MAW.reach);
      expect(pulls.step(ship, { dt: DT })).toEqual(ship);
      expect(pulls.k).toBe(0);
      expect(pulls.maw).toBeNull();
    }
  });
});
