import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { MAW, pullAt, wellOf } from './maw';
import { createPulls } from './pullScene';
import { PULLS } from './pull';
import { heatAt, hotEdge } from './starHeat';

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

  it.each(PULLS)('releases the $id pull and its effects when a jump interrupts it', (gate) => {
    const parent = new THREE.Group();
    const pivot = new THREE.Group();
    const pulls = createPulls(parent, { model: () => ({ pivot }) });
    // (flown in across the edge of its reach: one put down inside it is spared, pull.js)
    const approach = { x: gate.at[0] + gate.reach - 1, y: gate.at[1], z: gate.at[2], speed: 10, pitch: 0, heading: Math.PI / 2 };
    pulls.step({ ...approach, x: approach.x + 2 }, { dt: DT });
    pulls.step(approach, { dt: DT });
    expect(pulls.state.id).toBe(gate.id);
    pulls.step(approach, { dt: DT, off: true });
    expect(pulls.state.phase).toBe('free');
    expect(parent.getObjectByName('tractor-beam').visible).toBe(false);
    expect(pivot.scale.toArray()).toEqual([1, 1, 1]);
    const arrival = { ...approach, x: gate.at[0] + gate.reach * 20 };
    expect(pulls.step(arrival, { dt: DT })).toBe(arrival);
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

describe('a generated black hole’s pull', () => {
  const well = wellOf({ id: 'E:1,3,1:w3', at: [400000, -2000, 130000], r: 450, axis: [0, 1, 0] });
  const by = (d) => ({ x: well.at[0] + d, y: well.at[1], z: well.at[2], heading: 0, pitch: 0, speed: 0 });

  it('moves the ship by the well it’s in, as the Maw’s moves it, and says whose it is', () => {
    const tide = vi.fn(() => ({ v: [1, 0, 0], k: 0.5 }));
    const pulls = createPulls(new THREE.Group(), { tide, wells: () => [well] });
    const ship = by(0.6 * well.reach);
    const g = pullAt(ship.x, ship.y, ship.z, well);
    const s = pulls.step(ship, { dt: DT });
    expect(s.x).toBeCloseTo(ship.x + g.v[0] * DT, 9);
    expect(s.z).toBeCloseTo(ship.z + g.v[2] * DT, 9);
    expect(pulls.k).toBeCloseTo(g.k, 12);
    expect(pulls.maw.well).toBe(well);
    expect(tide).not.toHaveBeenCalled(); // (a tide never adds to a black hole's own pull)
  });

  it('has the ship by the hardest of two, leaves it be out of reach, and pulls nothing while off', () => {
    const other = wellOf({ id: 'E:1,3,1:w48', at: [well.at[0] + 0.7 * well.reach, well.at[1], well.at[2]], r: 80, axis: [0, 1, 0] });
    const pulls = createPulls(new THREE.Group(), { wells: () => [well, other] });
    const ship = by(0.7 * well.reach + 0.5 * other.capture); // (deep in the small one's, in the edge of the big one's)
    pulls.step(ship, { dt: DT });
    expect(pulls.maw.well).toBe(other);
    const out = by(3 * well.reach);
    expect(pulls.step(out, { dt: DT })).toEqual(out);
    expect(pulls.maw).toBeNull();
    expect(pulls.step(ship, { dt: DT, off: true })).toBe(ship);
    expect(pulls.k).toBe(0);
  });

  it('is the Maw’s alone where the Maw pulls', () => {
    const wells = vi.fn(() => [well]);
    const pulls = createPulls(new THREE.Group(), { wells });
    pulls.step(at(0.6 * MAW.reach), { dt: DT });
    expect(pulls.maw.well).toBe(MAW);
    expect(wells).not.toHaveBeenCalled();
  });
});

describe('a star flown too near', () => {
  const star = { id: 'E:2,0,1:s4', at: [300000, 500, -90000], r: 120, colour: '#ffd2a1', strength: 0.7 };
  const by = (d) => ({ x: star.at[0], y: star.at[1], z: star.at[2] - d, heading: 0, pitch: 0, speed: 0 });

  it('draws the ship in by its heatAt and says how hot, the black holes’ pull untouched', () => {
    const pulls = createPulls(new THREE.Group(), { stars: () => [star] });
    const ship = by(star.r * 1.1);
    const h = heatAt(ship.x, ship.y, ship.z, star);
    const s = pulls.step(ship, { dt: DT });
    expect(s.z).toBeCloseTo(ship.z + h.v[2] * DT, 9);
    expect(s.z).toBeGreaterThan(ship.z); // (toward it)
    expect(pulls.heat.k).toBeCloseTo(h.k, 12);
    expect(pulls.heat.star).toBe(star);
    expect(pulls.k).toBe(0);
    expect(pulls.maw).toBeNull();
  });

  it('burns from a companion marked hot, never from a planet', () => {
    const companion = { id: 'E:2,0,1:s4:c0', at: star.at, r: star.r, reach: star.r * 1.2, hot: true };
    const planet = { id: 'E:2,0,1:s4:p0', at: star.at, r: star.r, reach: star.r * 1.2 };
    const hot = createPulls(new THREE.Group(), { companions: () => [planet, companion] });
    hot.step(by(star.r * 1.1), { dt: DT });
    expect(hot.heat.star).toBe(companion);
    const cold = createPulls(new THREE.Group(), { companions: () => [planet] });
    const ship = by(star.r * 1.1);
    expect(cold.step(ship, { dt: DT })).toEqual(ship);
    expect(cold.heat).toBeNull();
  });

  it('leaves the ship be outside its zone, and pulls nothing while off', () => {
    const pulls = createPulls(new THREE.Group(), { stars: () => [star] });
    const out = by(hotEdge(star.r) + 1);
    expect(pulls.step(out, { dt: DT })).toEqual(out);
    expect(pulls.heat).toBeNull();
    const ship = by(star.r * 1.05);
    pulls.step(ship, { dt: DT });
    expect(pulls.heat).not.toBeNull();
    expect(pulls.step(ship, { dt: DT, off: true })).toBe(ship);
    expect(pulls.heat).toBeNull();
  });
});
