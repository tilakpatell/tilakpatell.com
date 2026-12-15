import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { airTop } from '../entry';
import { spawn } from '../ship';
import { HOLD_LINES, holdAt, holdOff } from '../holdOff';
import { mapLength } from '../../../data/hulls';
import { createSceneLanding } from './sceneLanding';

// The Star Destroyer you fly, at its true 1,600 m, flown straight at a generated planet in the
// Expanse: the landing's own lookup (near(): the bodies it keeps, where they are now, the top of
// their air) is what the scene holds it off, as it holds off the map's own (holdOff.js)
const fakeShow = () => ({ group: new THREE.Group(), start: vi.fn(), stop: vi.fn(), update: vi.fn(), dispose: vi.fn() });
const fakeLink = () => ({ orbit: vi.fn(() => null), landable: () => true, release: vi.fn(), dispose: vi.fn() });
const build = (look, opts) => ({ group: new THREE.Group(), radius: opts.r, dispose: () => {} });

describe('a ship too big for any bay, flown at a generated planet', () => {
  it('stops nose-in, its own length clear of the air, and says why', () => {
    const map = new THREE.Group();
    const state = { ship: { ...spawn(null), x: 0, y: 0, z: 1200, heading: 0, pitch: 0, speed: 4 } }; // (heading 0: toward −z, at the planet)
    const landing = createSceneLanding({ map, link: fakeLink(), things: () => [], ship: () => state.ship, setShip: (s) => (state.ship = s), makeShow: fakeShow });
    const world = landing.dress('moon-dust', { r: 200, of: { id: 'E:1,0:3:0', row: { id: 'E:1,0:3:0', type: 'rock' } } }, build);
    map.add(world.group);
    map.updateMatrixWorld(true);
    const near = landing.near();
    expect(near.map((b) => b.id)).toEqual(['E:1,0:3:0']);
    expect(near[0]).toMatchObject({ at: [0, 0, 0], r: 200, air: airTop({ r: 200 }) });
    const length = mapLength('destroyer');
    let held = null;
    for (let t = 0; t < 600 && state.ship.speed > 0; t += 1) {
      const s = state.ship;
      const moved = { ...s, z: s.z - s.speed }; // (a second's flight along its nose)
      const h = holdOff(moved, landing.near(), length);
      state.ship = h.ship;
      held = h.body ?? held;
    }
    expect(held).toBe('E:1,0:3:0');
    expect(state.ship.speed).toBe(0);
    expect(Math.hypot(state.ship.x, state.ship.y, state.ship.z)).toBeCloseTo(holdAt(near[0], length), 9);
    expect(state.ship.z).toBeGreaterThan(airTop({ r: 200 }) + length - 1e-9);
    expect(HOLD_LINES.land).toBe('Too large to land: holding station outside.');
  });
});
