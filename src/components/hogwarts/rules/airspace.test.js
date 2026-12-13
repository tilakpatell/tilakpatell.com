import { describe, expect, it } from 'vitest';
import { EDGE, castleSolids, clearOf, landmarkSolids, roofAt } from './airspace';
import { BROOM, edgeOf, mount, settle, stepBroom } from './flight';
import { PLAN } from '../world/castle/plan';
import { CASTLE_FLOOR } from './places';

const still = { fwd: 0, side: 0, up: 0, down: 0, boost: false };
const solids = castleSolids(PLAN, { floor: CASTLE_FLOOR, ground: () => 4 });
const byId = (id) => solids.find((s) => s.id === id);
// fly for t seconds, a frame at a time, gathering the events
function fly(h, input, t, opts = {}, dt = 1 / 60) {
  const ev = [];
  for (let s = 0; s < t - 1e-9; s += dt) {
    h = stepBroom(h, typeof input === 'function' ? input(h, s) : input, dt, opts);
    ev.push(...h.ev);
    if (h.mode === 'ground') break;
  }
  return { h, ev };
}
const at = (p, yaw = 0, spd = 0) => ({ ...mount({ x: p[0], y: p[1], z: p[2], yaw }), p: [...p], spd, ev: [] });
const env = { solids, floorAt: () => 4 };

describe('the castle in the air', () => {
  it('stands every part to its height, the Astronomy Tower highest, under the ceiling', () => {
    const astro = byId('astronomy');
    expect(astro.y1 + astro.cone).toBeGreaterThan(190);
    for (const s of solids) expect((s.y1 ?? 0) + (s.cone ?? 0)).toBeLessThanOrEqual(astro.y1 + astro.cone);
    expect(astro.y1 + astro.cone).toBeLessThan(BROOM.ceiling - BROOM.thin);
  });
  it('stops you at the Great Hall’s side, but lets you over the whole castle', () => {
    const into = fly(at([120, 60, 10], -Math.PI / 2, 8), { ...still, fwd: 0.6 }, 20, env).h;
    expect(into.p[0]).toBeGreaterThan(-20);
    const over = fly(at([140, 215, -40], -Math.PI / 2, 25), { ...still, fwd: 1, boost: true }, 14, env).h;
    expect(over.p[0]).toBeLessThan(-150);
  });
  it('a fast flight into a tower tumbles you off it, a slow one only bumps', () => {
    const g = byId('gryffindor');
    const fast = fly(at([g.x + 30, 80, g.z], -Math.PI / 2, 25), { ...still, fwd: 1, boost: true }, 2, env);
    expect(fast.ev).toContain('crash');
    expect(Math.hypot(fast.h.p[0] - g.x, fast.h.p[2] - g.z)).toBeGreaterThan(g.r);
    const slow = fly(at([g.x + 15, 80, g.z], -Math.PI / 2, 6), { ...still, fwd: 0.4 }, 4, env);
    expect(slow.ev).not.toContain('crash');
    expect(Math.hypot(slow.h.p[0] - g.x, slow.h.p[2] - g.z)).toBeGreaterThanOrEqual(g.r + BROOM.r - 1e-6);
  });
  it('flies between the towers through a gap a broom fits', () => {
    // (between the Headmaster’s tower and the Grand Staircase, the towers course’s third ring)
    expect(clearOf(solids, [12, 110, -62], 5)).toBe(true);
  });
  it('a spire’s cone narrows: you pass close by it high up', () => {
    const a = byId('astronomy');
    const top = a.y1 + a.cone * 0.8;
    expect(clearOf(solids, [a.x + a.r * 0.5, top, a.z], 0.5)).toBe(true);
    expect(clearOf(solids, [a.x + a.r * 0.5, a.y1 - 5, a.z], 0.5)).toBe(false);
  });
  it('lands on a wall walk and a battlemented roof, gently', () => {
    const hall = byId('entrance-hall');
    const roof = fly(at([hall.x, hall.y1 + 12, hall.z]), (h) => settle(h, h.p[1] - hall.y1), 20, env);
    expect(roof.h.mode).toBe('ground');
    expect(roof.h.p[1]).toBeCloseTo(hall.y1);
    const wall = byId('wall-astronomy');
    const walk = fly(at([wall.x, wall.y1 + 6, wall.z]), (h) => settle(h, h.p[1] - wall.y1), 20, env);
    expect(walk.h.mode).toBe('ground');
    expect(walk.h.p[1]).toBeCloseTo(wall.y1);
    // and a figure off the broom stands there, not in the hall under it
    expect(roofAt(solids, hall.x, hall.z, hall.y1)).toBe(hall.y1);
    expect(roofAt(solids, hall.x, hall.z, CASTLE_FLOOR)).toBe(null);
  });
  it('slides off a pitched roof rather than landing on it', () => {
    const h = byId('great-hall');
    const r = fly(at([h.x, h.y1 + h.cone + 3, h.z]), (k) => settle(k, 3), 30, env);
    // (never landed on the roof: it’s on the ground beside the hall, or still sliding off it)
    if (r.h.mode === 'ground') expect(r.h.p[1]).toBeLessThan(h.y1);
    expect(r.ev).not.toContain('crash');
  });
  it('the landmarks stand to their heights over their ground', () => {
    const [willow, stand] = landmarkSolids(
      [
        { id: 'willow', kind: 'circle', at: [0, 0], r: 3 },
        { id: 'stand', kind: 'box', at: [10, 0], w: 30, d: 8, turn: 0.3 },
      ],
      () => 10,
    );
    expect(willow.y1).toBe(24);
    expect(stand.w).toBe(30);
    expect(fly(at([0, 20, -10], 0, 10), { ...still, fwd: 0.7 }, 3, { solids: [willow] }).h.p[2]).toBeLessThan(0);
  });
});

describe('the ground and the edge', () => {
  it('a slow touch lands you, a dive into the ground tumbles you', () => {
    const soft = fly(at([0, 10, 0]), (h) => settle(h, h.p[1]), 20, { floorAt: () => 0 });
    expect(soft.h.mode).toBe('ground');
    expect(soft.ev).not.toContain('crash');
    const hard = fly({ ...at([0, 3, 0]), vy: -12 }, { ...still, down: 1 }, 4, { floorAt: () => 0 });
    expect(hard.ev).toContain('crash');
    expect(hard.h.p[1]).toBeGreaterThanOrEqual(0);
    // (and steeply down at speed is a dive into the ground too: the charm’s cushion slows a sink the
    // keys ask for well before the floor, so only one already falling fast close to it goes in)
    const dive = fly({ ...at([0, 1.2, 0], 0, 15), vy: -7 }, { ...still, fwd: 1, down: 1 }, 1, { floorAt: () => 0 });
    expect(dive.ev).toContain('crash');
  });
  it('lands nowhere steep or wet: it hovers there instead', () => {
    const r = fly(at([0, 6, 0]), (h) => settle(h, h.p[1]), 10, { floorAt: () => 0, steep: () => true });
    expect(r.h.mode).toBe('air');
    expect(r.h.p[1]).toBeCloseTo(BROOM.clear, 2);
  });
  it('a dive gathers speed and a climb gives it back', () => {
    const g = { glide: true };
    const level = fly(at([0, 100, 0], 0, BROOM.cruise), { ...still, fwd: 1 }, 3, g).h;
    const dive = fly(at([0, 100, 0], 0, BROOM.cruise), { ...still, fwd: 1, down: 1 }, 3, g).h;
    const climb = fly(at([0, 100, 0], 0, BROOM.top), { ...still, fwd: 1, up: 1 }, 3, g).h;
    // (the match’s broom doesn’t: its Seekers were tuned without it)
    expect(fly(at([0, 100, 0], 0, BROOM.cruise), { ...still, fwd: 1, down: 1 }, 3).h.spd).toBeCloseTo(level.spd, 3);
    expect(dive.spd).toBeGreaterThan(level.spd + 3);
    expect(dive.spd).toBeLessThanOrEqual(BROOM.top + 1e-6);
    expect(climb.spd).toBeLessThan(BROOM.top - 3);
  });
  it('the wind past the grounds turns you home, and never lets you to the hard edge', () => {
    expect(edgeOf([0, 0], EDGE)).toBe(0);
    expect(edgeOf([EDGE.hard + 10, 0], EDGE)).toBe(1);
    const r = fly(at([EDGE.soft - 50, 60, 0], Math.PI / 2, BROOM.top), { ...still, fwd: 1, boost: true }, 60, { edge: EDGE });
    let far = 0;
    let h = at([EDGE.soft - 50, 60, 0], Math.PI / 2, BROOM.top);
    for (let t = 0; t < 60; t += 1 / 30) {
      h = stepBroom(h, { ...still, fwd: 1, boost: true }, 1 / 30, { edge: EDGE });
      far = Math.max(far, h.p[0]);
    }
    expect(far).toBeGreaterThan(EDGE.soft);
    expect(far).toBeLessThan(EDGE.hard - 20);
    // (and it has you heading home again)
    expect(Math.cos(r.h.yaw - -Math.PI / 2)).toBeGreaterThan(0);
    expect(r.h.p[0]).toBeLessThan(EDGE.soft + 100);
  });
  it('settle brings you down from high up inside a minute, landed', () => {
    const r = fly(at([0, 200, 0], 0, 20), (h) => settle(h, h.p[1]), 60, { floorAt: () => 0 });
    expect(r.h.mode).toBe('ground');
  });
});
