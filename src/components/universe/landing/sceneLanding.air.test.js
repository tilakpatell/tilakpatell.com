import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { airTop } from '../entry';
import { spawn } from '../ship';
import { createSceneLanding } from './sceneLanding';

// The air is looked at every frame the ship flies, so what it hands entry.js's `entering` is
// watched here: each list as it was handed, copied (the landing's own list is reused)
const seen = vi.hoisted(() => []);
vi.mock('../entry', async (importOriginal) => {
  const real = await importOriginal();
  return {
    ...real,
    entering: (s, list) => {
      if (list !== real.LANDABLE) seen.push([...list]);
      return real.entering(s, list);
    },
  };
});

const fakeShow = () => ({ group: new THREE.Group(), start: vi.fn(), stop: vi.fn(), update: vi.fn(), dispose: vi.fn() });
const fakeLink = () => ({ orbit: vi.fn(() => null), landable: () => true, release: vi.fn(), dispose: vi.fn() });
const build = (look, opts) => ({ group: new THREE.Group(), radius: opts.r, dispose: () => {} });
const of = (id) => ({ id, row: { id, type: 'rock' } });
const rogueRow = (id) => ({ id, kind: 'rogue', size: 40, seed: 7 });

describe('the scene’s landings: the air, each frame', () => {
  it('hands entering only the bodies whose air the ship is in, each in one record refilled', () => {
    const state = { ship: { ...spawn(null), x: 0, y: 0, z: 0 } }; // (at rest: in an air, never sinking into it)
    const map = new THREE.Group();
    const row = rogueRow('E:1,0:w9');
    const lent = [
      { id: row.id, kind: 'rogue', at: [30, 0, 0], size: row.size, row },
      { id: 'E:1,0:w8', kind: 'rogue', at: [9000, 0, 0], size: 40, row: rogueRow('E:1,0:w8') },
    ];
    const landing = createSceneLanding({ map, link: fakeLink(), things: () => lent, ship: () => state.ship, setShip: (s) => (state.ship = s), makeShow: fakeShow });
    const near = landing.dress('moon-dust', { r: 50, of: of('E:1,0:3:0') }, build);
    const far = landing.dress('moon-grey', { r: 50, of: of('E:1,0:3:1') }, build);
    map.add(near.group, far.group);
    near.group.position.set(-20, 0, 0);
    far.group.position.set(5000, 0, 0);
    expect(20).toBeLessThan(airTop({ r: 50 }));

    seen.length = 0;
    landing.air(state.ship);
    near.group.position.set(-25, 0, 0);
    landing.air(state.ship);
    expect(seen).toHaveLength(2);
    const [one, two] = seen;
    // (the far body and the far rogue left out before anything is made for them)
    expect(one.map((b) => b.id)).toEqual(['E:1,0:3:0', row.id]);
    expect(two.map((b) => b.id)).toEqual(['E:1,0:3:0', row.id]);
    // (the same record, and the same middle, frame to frame, refilled where the body is now)
    expect(two[0]).toBe(one[0]);
    expect(two[0].at).toBe(one[0].at);
    expect(two[0].at).toEqual([-25, 0, 0]);
    expect(two[0]).toMatchObject({ r: 50, of: { id: 'E:1,0:3:0' }, body: near });
    expect(two[1]).toBe(one[1]);
    expect(two[1]).toMatchObject({ at: [30, 0, 0], r: 40, body: null });
    // (moved off: out of its air, out of the list)
    landing.air({ ...state.ship, x: 4000 });
    expect(seen[2]).toEqual([]);
    landing.dispose();
  });
});
