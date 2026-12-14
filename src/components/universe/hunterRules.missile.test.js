import { describe, expect, it } from 'vitest';
import { MISSILE, createHunt } from './hunterRules';
import { SEEKER } from '../../lib/combat/flight/incoming';

// a seeded random, so a fight is the same every time
const seeded = (seed = 7) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
const DT = 1 / 60;
const ship = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, speed: 0, vy: 0 };

// a missile boat's pack, flown till its first missile is away after you: the hunt, the missile, the events so far
function missileAway(seed = 3) {
  const hunt = createHunt({ rand: seeded(seed) });
  hunt.pack('empire', ship, { size: 1, ace: false, kinds: ['missileboat'] });
  const events = [];
  for (let t = 0; t < 90 && !hunt.incoming.length; t += DT) events.push(...hunt.update(DT, ship).map((e) => e.type));
  return { hunt, m: hunt.incoming[0] ?? null, events };
}

describe('a missile on you', () => {
  it('is in the hunters’ incoming while its seeker is on you, and its launch says so', () => {
    const { m, events } = missileAway();
    expect(m).not.toBeNull();
    expect(m).toMatchObject({ on: true, missile: true, at: 'you' });
    expect(m.seek).toBe(MISSILE.seek);
    expect(events).toContain('missile');
  });

  it('turned out of its sight past the grace (a hard break across it), it has lost you: shaken, out of incoming, flying straight', () => {
    const { hunt, m } = missileAway();
    // (as if the ship had broken across it: the missile going away from you, you out of what it sees)
    const sp = Math.hypot(m.vx, m.vy, m.vz);
    const away = [m.x - ship.x, m.y - ship.y, m.z - ship.z];
    const l = Math.hypot(...away);
    [m.vx, m.vy, m.vz] = away.map((k) => (k / l) * sp);
    const said = [];
    for (let t = 0; t < SEEKER.grace + 0.2; t += DT) for (const e of hunt.update(DT, ship)) said.push(e);
    const shaken = said.filter((e) => e.type === 'shaken');
    expect(shaken).toHaveLength(1);
    expect(shaken[0].by).toBe(m.by);
    expect(m.seek).toBe(0);
    expect(hunt.incoming).toHaveLength(0);
    // (straight on, though you're back in front of it: it never comes round again)
    const before = [m.vx, m.vy, m.vz];
    [m.vx, m.vy, m.vz] = before.map((k) => -k);
    hunt.update(DT, ship);
    expect([m.vx, m.vy, m.vz].map((k) => k.toFixed(6))).toEqual(before.map((k) => (-k).toFixed(6)));
  });

  it('a moment out of sight, inside the grace, and it comes round on you again', () => {
    const { hunt, m } = missileAway();
    m.lost = SEEKER.grace - 0.05; // (blind to you nearly the grace already)
    hunt.update(DT, ship);
    expect(m.seek).toBe(MISSILE.seek);
    expect(hunt.incoming).toContain(m);
  });
});
