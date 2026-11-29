import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { STAR_DESTROYER, createSetPieces, destroyerSpot } from './setpieces';
import { GOALS, SOLIDS, parkAt } from './ship';
import { ORDER } from './layout';
import { RIFT_R } from './nav';

const clear = (spot) => SOLIDS.every((o) => Math.hypot(spot[0] - o.at[0], spot[1] - o.at[1], spot[2] - o.at[2]) > o.r + STAR_DESTROYER * 0.6);

describe('where the Star Destroyer drops in', () => {
  it('ahead of the ship and off to the side asked, in open space', () => {
    const ship = { x: 0, y: 0, z: 1000, heading: 0 }; // facing −z, nothing near
    const [x, , z] = destroyerSpot(ship, 1, []);
    expect(z).toBeCloseTo(1000 - 28, 6);
    expect(x).toBeCloseTo(10, 6);
  });

  it('never inside a station, planet or the sun, parked at any of them, either side', () => {
    for (const id of ORDER) {
      if (!GOALS[id]) continue;
      const p = parkAt(id);
      for (const side of [-1, 1]) expect(clear(destroyerSpot({ ...p, y: p.y }, side)), `${id} ${side}`).toBe(true);
    }
  });

  it('keeps clear of whatever solids it is given, not the universe map\'s', () => {
    // a galaxy system: its planet at the middle, the ship just off it
    const planet = { id: 'planet', at: [0, 0, 0], r: 40 };
    const ship = { x: 0, y: 14, z: 90, heading: 0 }; // facing −z: 28 ahead is 62 out, inside the planet's half-length margin
    for (const side of [-1, 1]) {
      const p = destroyerSpot(ship, side, [planet]);
      expect(Math.hypot(p[0], p[1], p[2])).toBeGreaterThan(planet.r + STAR_DESTROYER * 0.6);
    }
  });
});

describe('the rift', () => {
  // (the set pieces' glow is drawn on a canvas: a stand-in, in Node)
  const canvas = () => ({ getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }) });
  afterEach(() => vi.unstubAllGlobals());
  const piecesWith = (solids) => {
    vi.stubGlobal('document', { createElement: canvas });
    return createSetPieces(new THREE.Group(), { fleet: { loaded: () => false, want() {}, make: () => null }, solids: () => solids });
  };

  it('opens clear of what is solid there now (the frame’s solids, not the map’s), and not at all with no room', () => {
    // (far out, nowhere near the map's own solids, facing −z)
    const ship = { x: 1e6, y: 0, z: 0, heading: 0 };
    const open = piecesWith([]);
    expect(open.rift(ship)).toBe(true);
    expect(open.riftAt.distanceTo(new THREE.Vector3(ship.x, ship.y, ship.z))).toBeLessThan(100);
    // a generated planet across the way, and a moon off to one side
    const moon = { id: 'E:9,0:1:p1', at: [1e6 + 12, 0, -35], r: 3 };
    for (let k = 0; k < 10; k++) {
      const beside = piecesWith([moon]);
      expect(beside.rift(ship)).toBe(true);
      expect(beside.riftAt.distanceTo(new THREE.Vector3(...moon.at))).toBeGreaterThan(moon.r + RIFT_R);
    }
    expect(piecesWith([{ id: 'E:9,0:1:p0', at: [1e6, 0, -55], r: 200 }]).rift(ship)).toBe(false);
    expect(SOLIDS.every((o) => Math.hypot(ship.x - o.at[0], ship.y - o.at[1], ship.z - o.at[2]) > o.r + 1000)).toBe(true);
  });
});
