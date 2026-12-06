import { describe, it, expect } from 'vitest';
import { hullFromTriangles } from './hulls.js';
import { createKeepOut } from './keepOut.js';

const I = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);

// a slab 1 long (z), 0.6 wide (x), 0.04 thick (y): a wing
function slab() {
  const [hx, hy, hz] = [0.3, 0.02, 0.5];
  const p = [];
  for (let i = 0; i < 8; i++) p.push(i & 1 ? hx : -hx, i & 2 ? hy : -hy, i & 4 ? hz : -hz);
  const quads = [
    [0, 2, 6, 4],
    [1, 3, 7, 5],
    [0, 1, 5, 4],
    [2, 3, 7, 6],
    [0, 1, 3, 2],
    [4, 5, 7, 6],
  ];
  const idx = quads.flatMap(([a, b, c, d]) => [a, b, c, a, c, d]);
  return hullFromTriangles(Float32Array.from(p), Uint32Array.from(idx));
}

// a ship flying straight: its way is (to − from) ÷ dt
const flying = (from, to, dt = 1 / 60) => {
  const ship = { x: to[0], y: to[1], z: to[2], speed: Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) / dt, v: [(to[0] - from[0]) / dt, (to[1] - from[1]) / dt, (to[2] - from[2]) / dt] };
  return { before: { x: from[0], y: from[1], z: from[2] }, ship };
};
const keep = createKeepOut({ radius: 0.15, crash: 2.4, mass: 2, velocity: (s, out) => out.splice(0, 3, ...s.v) });
// the wing, 20 long, at (100, 0, 0)
const wing = () => ({ id: 'cap', hull: slab(), pose: { at0: [100, 0, 0], at1: [100, 0, 0], basis: I, scale: 20 }, reach: 0.6 * 20 });

describe('a ship kept out of a hull', () => {
  it('is left alone with nothing near', () => {
    const { before, ship } = flying([0, 0, 0], [0, 0, 1]);
    const events = [];
    expect(keep(before, ship, [], events)).toBe(ship);
    expect(keep(before, ship, [wing()], events)).toBe(ship);
    expect(events).toEqual([]);
  });

  it('stops on the wing’s top where a ball down the middle would let it through', () => {
    // down onto the wing 5 out from the middle (the wing is 6 out each way), slowly
    const { before, ship } = flying([105, 1, 0], [105, 0.5, 0], 1);
    const events = [];
    const out = keep(before, ship, [wing()], events);
    // the wing’s top is at 0.4: the ball rests on it, its middle a radius above
    expect(out.y).toBeGreaterThan(0.4);
    expect(out.y).toBeLessThan(0.62);
    expect(out.x).toBeCloseTo(105, 5);
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('bump');
    expect(events[0].id).toBe('cap');
    expect(events[0].normal[1]).toBeCloseTo(1, 4);
    expect(events[0].force).toBeCloseTo(events[0].speed * 2, 6);
    expect(out.speed).toBeLessThan(ship.speed);
  });

  it('passes beside the wing’s edge', () => {
    const { before, ship } = flying([107, 1, 0], [107, -1, 0], 1);
    const events = [];
    expect(keep(before, ship, [wing()], events)).toBe(ship);
    expect(events).toEqual([]);
  });

  it('is a crash past the crash speed', () => {
    const { before, ship } = flying([105, 1, 0], [105, 0.3, 0], 1 / 60);
    const events = [];
    const out = keep(before, ship, [wing()], events);
    expect(events[0].type).toBe('crash');
    expect(events[0].speed).toBeGreaterThan(2.4);
    expect(out.speed).toBe(ship.speed); // (a crash is the scene’s to play: the speed is left)
    expect(out.y).toBeGreaterThan(0.4);
  });

  it('a soft touch is a bump that isn’t hard', () => {
    const { before, ship } = flying([105, 0.7, 0], [105, 0.5, 0], 1);
    const events = [];
    keep(before, ship, [wing()], events);
    expect(events[0].type).toBe('bump');
    expect(events[0].hard).toBe(false);
  });

  it('meets the hull where it’s turned', () => {
    // the wing stood on its edge (x and y swapped): 6 tall now, 0.4 either side
    const turned = { ...wing(), pose: { at0: [100, 0, 0], at1: [100, 0, 0], basis: new Float32Array([0, 1, 0, -1, 0, 0, 0, 0, 1]), scale: 20 } };
    const a = flying([105, 1, 0], [105, 0.5, 0], 1);
    expect(keep(a.before, a.ship, [turned], [])).toBe(a.ship);
    const b = flying([101, 5, 0], [100.2, 5, 0], 1);
    const out = keep(b.before, b.ship, [turned], []);
    expect(out.x).toBeGreaterThan(100.4);
  });
});

describe('a ship kept out of a hull, met as its map meets a solid', () => {
  // a meet that says how fast it closed and leaves it as it is (the universe's is handling.js's glanceShip)
  const met = [];
  const meet = (ship, normal, o) => (met.push(o), { ship: { ...ship, met: true }, into: -(ship.v[0] * normal[0] + ship.v[1] * normal[1] + ship.v[2] * normal[2]) });
  const keepMet = createKeepOut({ radius: 0.15, crash: 2.4, mass: 2, velocity: (s, out) => out.splice(0, 3, ...s.v), meet });

  it('is met its map’s way, told as a bump once, and keeps what it’s up against', () => {
    const { before, ship } = flying([105, 1, 0], [105, 0.5, 0], 1);
    const events = [];
    const out = keepMet(before, ship, [wing()], events, 1 / 60);
    expect(out.met).toBe(true);
    expect(out.touch).toBe('cap');
    expect(events.map((e) => e.type)).toEqual(['bump']);
    expect(met.at(-1)).toEqual({ pressed: false, dt: 1 / 60 });
  });

  it('pressed against it (up against it the frame before), is neither a bump nor a crash, however hard', () => {
    const { ship } = flying([105, 1, 0], [105, 0.3, 0], 1 / 60); // (closing at 42 a second)
    const events = [];
    const out = keepMet({ x: 105, y: 0.6, z: 0, touch: 'cap' }, ship, [wing()], events, 1 / 60);
    expect(events).toEqual([]);
    expect(out.touch).toBe('cap');
    expect(met.at(-1).pressed).toBe(true);
    // and met fresh that hard, a crash
    const fresh = [];
    keepMet({ x: 105, y: 1, z: 0 }, ship, [wing()], fresh, 1 / 60);
    expect(fresh.map((e) => e.type)).toEqual(['crash']);
  });
});
