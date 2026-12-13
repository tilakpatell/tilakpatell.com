import { describe, expect, it } from 'vitest';
import { createFriends } from './friends';
import { sideOf, track } from './targeting';

const P = (x, y, z) => ({ x, y, z });
const ship = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, bank: 0, speed: 0 };

describe('the friends the guns may be pointed at by hand', () => {
  it('are this frame’s allies as lock candidates, each a friend', () => {
    const f = createFriends();
    f.start();
    f.add('w:1', P(0, 0, -10), P(1, 0, 0), 0.6, 'xwing', 'Red Two');
    f.add('p:ann', P(3, 0, -20), null, 0.3, 'falcon', 'ann');
    expect(f.list.map((c) => [c.id, sideOf(c), c.name])).toEqual([
      ['w:1', 'friend', 'Red Two'],
      ['p:ann', 'friend', 'ann'],
    ]);
    expect(f.list[1].vel).toEqual(P(0, 0, 0)); // (no way known: still)
  });

  it('keeps each one’s record from frame to frame, and lets one gone go', () => {
    const f = createFriends();
    f.start();
    f.add('w:1', P(0, 0, -10), null, 0.6, 'xwing', 'Red Two');
    const first = f.list[0];
    f.start();
    f.add('w:1', P(1, 0, -10), null, 0.6, 'xwing', 'Red Two');
    expect(f.list[0]).toBe(first);
    expect(first.at).toEqual(P(1, 0, -10));
    f.start();
    f.done();
    expect(f.list).toEqual([]);
    expect(f.kept).toBe(0);
  });

  it('are never picked up by the guns on their own, only kept once picked by hand', () => {
    const f = createFriends();
    f.start();
    f.add('w:1', P(0, 0, -10), null, 0.6, 'xwing', 'Red Two');
    f.done();
    expect(track(ship, f.list, null, 1 / 60)).toBeNull();
    expect(track(ship, f.list, { id: 'w:1', out: 0, manual: true }, 1 / 60).id).toBe('w:1');
  });
});
