// The Infinity Stones round Marvel's Earth-616 (infinityStones.js): big
// enough to see from where a ship parks, and solid where they're drawn, so a
// ship meets one and doesn't fly through it (buildPlanet's solids,
// heldSolids.js's orbitSolids, the scene's step).
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

let buildPlanet, orbitSolids, byId, POSITIONS, LENGTH, SOLIDS, spawn, step, airTop, LANDABLE;
beforeAll(async () => {
  // (the builders paint on canvases: a canvas that takes every call and draws nothing)
  const gradient = { addColorStop() {} };
  const canvas = { width: 0, height: 0, getContext: () => new Proxy({}, { get: (_, k) => (k === 'canvas' ? canvas : () => gradient), set: () => true }) };
  vi.stubGlobal('document', { createElement: () => canvas });
  ({ buildPlanet, orbitSolids } = await import('./planets'));
  ({ byId } = await import('./universes'));
  ({ POSITIONS } = await import('./layout'));
  ({ LENGTH } = await import('./scale'));
  ({ SOLIDS, spawn, step } = await import('./ship'));
  ({ airTop, LANDABLE } = await import('./entry'));
});
afterAll(() => vi.unstubAllGlobals());

const marvel = () => {
  const p = buildPlanet(byId('marvel'), {}, { sun: [0, 0, 1], tier: 'low' });
  p.group.position.set(...POSITIONS.marvel);
  p.group.updateMatrixWorld(true);
  return p;
};
const from = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('the Infinity Stones', () => {
  it('are six balls a fifth of the world’s radius across, on a ring between the air and where a ship parks', () => {
    const p = marvel();
    p.update(4, null);
    const balls = p.solids([]);
    const r = p.radius;
    expect(balls).toHaveLength(6);
    const world = LANDABLE.find((w) => w.id === 'marvel');
    for (const b of balls) {
      expect(b.id).toMatch(/^stone:marvel:\d$/);
      expect(b.r).toBeCloseTo(r * 0.1, 9);
      expect(from(b.at, POSITIONS.marvel)).toBeCloseTo(r * 1.3, 6);
      // (over the air by its edge, and inside where a ship parks)
      expect(from(b.at, POSITIONS.marvel) - b.r).toBeGreaterThanOrEqual(airTop(world) - 1e-6);
      expect(from(b.at, POSITIONS.marvel) + b.r).toBeLessThan(world.reach);
      // (each some sixty ship lengths across: it was 27 before they grew)
      expect((2 * b.r) / LENGTH).toBeGreaterThan(55);
    }
  });

  it('are solid where they’re drawn, and go round with the clock', () => {
    const p = marvel();
    let gems = null;
    p.group.traverse((o) => (gems ??= o.isInstancedMesh && o.count === 6 ? o : null));
    expect(gems).not.toBeNull();
    const drawn = new THREE.Vector3();
    const m = new THREE.Matrix4();
    for (const t of [0, 3.7, 12]) {
      p.update(t, null);
      p.group.updateMatrixWorld(true);
      const balls = p.solids([]);
      balls.forEach((b, i) => {
        gems.getMatrixAt(i, m);
        drawn.setFromMatrixPosition(m).applyMatrix4(gems.matrixWorld);
        expect(from(b.at, drawn.toArray()), `${t}: ${b.id}`).toBeLessThan(1e-3); // (the drawn one in float32, a long way out)
      });
    }
    p.update(0, null);
    const a = p.solids([])[0].at;
    p.update(2, null);
    expect(from(p.solids([])[0].at, a)).toBeGreaterThan(p.radius * 0.5);
  });

  it('are handed to the step only near the world, and a world without any gives none', () => {
    const p = marvel();
    // (the travel world holds nothing round it: the Office has Michael's mug now, heldSolids.js)
    const other = buildPlanet(byId('travel'), {}, { sun: [0, 0, 1], tier: 'low' });
    other.group.position.set(...POSITIONS.travel);
    expect(other.solids).toBeNull();
    const [x, y, z] = POSITIONS.marvel;
    const out = [];
    expect(orbitSolids([p, other], { x: x + p.radius * 2, y, z }, out)).toHaveLength(6);
    expect(orbitSolids([p, other], { x: x + p.radius * 4, y, z }, out)).toHaveLength(0);
    expect(orbitSolids([other], { x: POSITIONS.travel[0], y: POSITIONS.travel[1], z: POSITIONS.travel[2] }, out)).toHaveLength(0);
  });

  it('stop a ship flown at one, flat out: it meets the stone, never goes through it', () => {
    const p = marvel();
    p.update(0, null);
    const stone = p.solids([])[0];
    const [sx, sy, sz] = stone.at;
    // from 30 off along z, nose at it (heading 0 flies along −z), at the boost
    let s = { ...spawn(null), x: sx, y: sy, z: sz + stone.r + 30, heading: 0, pitch: 0, speed: 12 };
    const events = [];
    for (let i = 0; i < 6 * 60; i++) {
      const r = step(s, { throttle: 1, boost: true }, 1 / 60, [...SOLIDS, stone]);
      s = r.ship;
      events.push(...r.events);
      expect(from([s.x, s.y, s.z], stone.at)).toBeGreaterThanOrEqual(stone.r);
    }
    expect(events.some((e) => (e.type === 'crash' || e.type === 'bump') && e.id === stone.id)).toBe(true);
  });
});
