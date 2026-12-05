import { describe, expect, it } from 'vitest';
import merchant from './merchant';
import { NPC } from './common';

describe('a merchant’s park', () => {
  it('goes with its station: worked out beside where the station is each time, never kept from when it came', () => {
    // (a station as the scene hands it: its place read live, here moved by the test)
    const at = { x: 140, y: 0, z: 0 };
    const station = { id: 'projects', at, r: 12 };
    const me = { pos: { x: 190, y: 0, z: 0 }, mind: {}, memory: null };
    const world = { you: null, hunters: [], stations: [station] };
    const first = merchant({}, me, world);
    expect(first.to).toEqual({ x: 140 + 12 + NPC.park, y: 0, z: 0 });
    // a minute on, the station is sixty on round the sun: the park is beside it still, the same side
    at.x = 121;
    at.z = 70;
    const later = merchant({}, me, world);
    expect(later.to).toEqual({ x: 121 + 12 + NPC.park, y: 0, z: 70 });
    // parked there, it holds beside the station as it goes on
    me.pos = { ...later.to };
    expect(merchant({}, me, world).to).toEqual(later.to);
    expect(me.mind.parked).toBe(true);
    at.x = 100;
    expect(merchant({}, me, world).to).toEqual({ x: 100 + 12 + NPC.park, y: 0, z: 70 });
  });

  it('parks where it is with no station near, and stays there', () => {
    const me = { pos: { x: 9000, y: 5, z: 9000 }, mind: {}, memory: null };
    const world = { you: null, hunters: [], stations: [{ id: 'far', at: { x: 0, y: 0, z: 0 }, r: 12 }] };
    expect(merchant({}, me, world).to).toEqual({ x: 9000, y: 5, z: 9000 });
    world.stations[0].at.x = 50;
    expect(merchant({}, me, world).to).toEqual({ x: 9000, y: 5, z: 9000 });
  });
});
