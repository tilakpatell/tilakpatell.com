import { describe, expect, it } from 'vitest';
import { createPress } from '../../../lib/press';
import { CRUST, WALK, blocked, createSolids, drops, floorCame, footing, groundAt, firstFrom, leftAt, nearestFloor, overVoid, pushOut, putDown, resettle, setDown, zoneTop, ride, rider, shoreStep, tooDeep, walk, walker } from './walker';

const flat = (h = 0, extra = {}) => ({ heightAt: () => h, normalAt: () => [0, 1, 0], reach: 500, ...extra });
const run = (s, input, secs, world, fn = walk) => {
  const out = [];
  for (let t = 0; t < secs; t += 1 / 60) out.push(fn(s, input, 1 / 60, world));
  return out;
};

describe('on foot', () => {
  it('walks the way the stick points, from the camera, and turns to face it', () => {
    const s = walker();
    run(s, { x: 0, y: 1, heading: 0 }, 2, flat());
    expect(s.z).toBeGreaterThan(WALK.walk * 1.6);
    expect(Math.abs(s.x)).toBeLessThan(0.01);
    expect(s.yaw).toBeCloseTo(0, 3);
    // the camera turned a quarter round (looking along +x): forward is +x
    const t = walker();
    run(t, { x: 0, y: 1, heading: Math.PI / 2 }, 2, flat());
    expect(t.x).toBeGreaterThan(5);
    expect(t.yaw).toBeCloseTo(Math.PI / 2, 2);
    // and right is the camera's right
    const u = walker();
    run(u, { x: 1, y: 0, heading: 0 }, 1, flat());
    expect(u.x).toBeLessThan(-2);
  });

  it('runs faster than it walks', () => {
    const a = walker();
    const b = walker();
    run(a, { x: 0, y: 1, heading: 0 }, 3, flat());
    run(b, { x: 0, y: 1, heading: 0, run: true }, 3, flat());
    expect(b.z).toBeGreaterThan(a.z * 1.8);
  });

  it('jumps, and comes down where it took off', () => {
    const s = walker(0, 0, 2);
    s.y = 2;
    const outs = run(s, { x: 0, y: 0, jump: true }, 0.05, flat(2));
    expect(outs.some((o) => o.jumped)).toBe(true);
    let top = 0;
    for (let i = 0; i < 120; i++) {
      walk(s, { x: 0, y: 0 }, 1 / 60, flat(2));
      top = Math.max(top, s.y);
    }
    expect(top).toBeGreaterThan(2.7);
    expect(s.y).toBe(2);
    expect(s.grounded).toBe(true);
  });

  // a press (lib/press.js) as the jump: the scene ages it by each step's
  // dt and whether you were on the ground, and walk() takes it
  const pressed = (s, press, world, steps, x = 0) => {
    const outs = [];
    for (let i = 0; i < steps; i++) {
      press.ground(s.grounded, 1 / 60);
      outs.push(walk(s, { x: 0, y: x, heading: 0, jump: press }, 1 / 60, world));
    }
    return outs;
  };

  it('lands a jump pressed a moment before the feet touch (the buffer)', () => {
    const s = walker(0, 0, 3);
    s.grounded = false;
    const press = createPress();
    // falling from 3 m: about 0.62 s to the ground
    let steps = 0;
    while (!s.grounded && steps < 200) {
      // pressed 0.08 s (5 steps) before the landing
      if (s.y + s.vy * (5 / 60) - 0.5 * WALK.gravity * (5 / 60) ** 2 <= 0 && !press.pending && steps > 0 && s.vy < -5) press.press();
      pressed(s, press, flat(0), 1);
      steps++;
    }
    expect(s.grounded).toBe(true);
    const outs = pressed(s, press, flat(0), 2);
    expect(outs.some((o) => o.jumped)).toBe(true);
    // and once only: the press is spent
    for (let i = 0; i < 80; i++) pressed(s, press, flat(0), 1);
    expect(s.grounded).toBe(true);
    expect(pressed(s, press, flat(0), 30).some((o) => o.jumped)).toBe(false);
  });

  it('drops a press made too long before the landing', () => {
    const s = walker(0, 0, 3);
    s.grounded = false;
    const press = createPress();
    press.press();
    for (let i = 0; i < 12; i++) pressed(s, press, flat(0), 1); // 0.2 s up there
    const outs = pressed(s, press, flat(0), 60);
    expect(outs.some((o) => o.jumped)).toBe(false);
  });

  it('still jumps a moment after running off an edge (the coyote time)', () => {
    // a ledge 2 m high ending at z = 1
    const world = { heightAt: (x, z) => (z < 1 ? 2 : 0), normalAt: () => [0, 1, 0], reach: 500 };
    const s = walker(0, 0, 2);
    s.y = 2;
    const press = createPress();
    let off = 0;
    for (let i = 0; i < 200 && s.grounded; i++) pressed(s, press, world, 1, 1);
    expect(s.grounded).toBe(false);
    // 0.08 s off the edge
    for (; off < 4; off++) pressed(s, press, world, 1, 1);
    press.press();
    const [o] = pressed(s, press, world, 1, 1);
    expect(o.jumped).toBe(true);
    expect(s.vy).toBeGreaterThan(0);
  });

  it('no longer jumps once the coyote time is up', () => {
    const world = { heightAt: (x, z) => (z < 1 ? 2 : 0), normalAt: () => [0, 1, 0], reach: 500 };
    const s = walker(0, 0, 2);
    s.y = 2;
    const press = createPress();
    for (let i = 0; i < 200 && s.grounded; i++) pressed(s, press, world, 1, 1);
    pressed(s, press, world, 9, 1); // 0.15 s
    press.press();
    expect(pressed(s, press, world, 1, 1)[0].jumped).toBe(false);
  });

  it('follows the ground up and down a gentle slope without leaving it', () => {
    const world = { heightAt: (x, z) => z * 0.2, normalAt: () => [0, 0.98, -0.196], reach: 500 };
    const s = walker();
    for (let i = 0; i < 300; i++) {
      walk(s, { x: 0, y: 1, heading: 0, run: true }, 1 / 60, world);
      expect(s.grounded).toBe(true);
    }
    expect(s.y).toBeCloseTo(s.z * 0.2, 5);
    for (let i = 0; i < 300; i++) walk(s, { x: 0, y: 1, heading: Math.PI, run: true }, 1 / 60, world);
    expect(s.y).toBeCloseTo(s.z * 0.2, 5);
  });

  it('won’t climb a cliff', () => {
    // a wall of rock from z = 5 on
    const world = { heightAt: (x, z) => (z > 5 ? (z - 5) * 4 : 0), normalAt: (x, z) => (z > 5 ? [0, 0.24, -0.97] : [0, 1, 0]), reach: 500 };
    const s = walker();
    run(s, { x: 0, y: 1, heading: 0 }, 5, world);
    expect(s.z).toBeLessThan(5.6);
    expect(s.y).toBeLessThan(2.5);
  });

  it('stops against trees and walls, and slides round them', () => {
    const solids = createSolids();
    solids.circle(0, 5, 1);
    solids.box(10, 5, 3, 0.5);
    const s = walker();
    run(s, { x: 0, y: 1, heading: 0 }, 3, flat(0, { solids }));
    expect(Math.hypot(s.x, s.z - 5)).toBeGreaterThanOrEqual(1 + WALK.radius - 1e-6);
    const b = walker(10, 0);
    run(b, { x: 0, y: 1, heading: 0 }, 3, flat(0, { solids }));
    expect(b.z).toBeLessThanOrEqual(4.5 - WALK.radius + 1e-6);
  });

  it('pushes out of a box turned any way, through its nearest side', () => {
    const solids = createSolids();
    const box = solids.box(0, 0, 2, 1, Math.PI / 4);
    // just inside one long side
    const p = pushOut(box, 0.6, -0.6, 0.3);
    expect(p).not.toBeNull();
    expect(pushOut(box, 10, 10, 0.3)).toBeNull();
    expect(solids.near(0, 0, 1)).toContain(box);
    expect(solids.near(100, 100, 1)).not.toContain(box);
  });

  it('takes a solid back: gone from every cell it spanned, and the rest as they were', () => {
    const solids = createSolids();
    const wide = solids.box(0, 0, 20, 2);
    const tree = solids.circle(3, 0, 0.5);
    solids.remove(wide);
    expect(solids.all).toEqual([tree]);
    expect(solids.near(-18, 0, 1)).toEqual([]);
    expect(solids.near(3, 0, 1)).toEqual([tree]);
    // (twice, or one it never had: nothing)
    solids.remove(wide);
    solids.remove({ type: 'circle' });
    expect(solids.all).toEqual([tree]);
    const s = walker(3, -3);
    run(s, { x: 0, y: 1, heading: 0 }, 2, flat(0, { solids }));
    expect(Math.hypot(s.x - 3, s.z)).toBeGreaterThanOrEqual(0.5 + WALK.radius - 1e-6);
  });

  it('stands on a floor over the land, and falls off its edge', () => {
    const world = flat(-50, { floors: [{ x: 0, z: 0, r: 10, y: 3 }] });
    expect(groundAt(world, 0, 0, 3)).toBe(3);
    expect(groundAt(world, 0, 20, 3)).toBe(-50);
    // (a floor high over your head isn't under you)
    expect(groundAt(world, 0, 0, -50)).toBe(-50);
    const s = walker(0, 0, 3);
    s.y = 3;
    run(s, { x: 0, y: 1, heading: 0 }, 1, world);
    expect(s.y).toBe(3);
    run(s, { x: 0, y: 1, heading: 0, run: true }, 3, world);
    expect(s.grounded).toBe(false);
    expect(s.y).toBeLessThan(0);
  });

  it('keeps inside the world', () => {
    const s = walker(0, 0);
    run(s, { x: 0, y: 1, heading: 0, run: true }, 100, flat(0, { reach: 50 }));
    expect(Math.hypot(s.x, s.z)).toBeLessThanOrEqual(50 + 1e-6);
  });

  it('wades, slower, and no deeper than its knees', () => {
    const world = flat(-3, { water: 0 });
    const s = walker(0, 0, -3);
    s.y = -3;
    run(s, { x: 0, y: 1, heading: 0 }, 2, world);
    expect(s.y).toBeCloseTo(-WALK.wade, 5);
    expect(s.wading).toBe(1);
    expect(s.z).toBeLessThan(WALK.walk * 2 * 0.6);
  });

  // shallows (ground 0.5, dry) up to x 10, then a lagoon three metres down
  const lagoon = (extra = {}) => ({ water: 0, wadeMax: 1.2, heightAt: (x) => (x < 10 ? 0.5 : -3), normalAt: () => [0, 1, 0], reach: 500, ...extra });

  it('stops you at the deep water where a world says so', () => {
    const world = lagoon();
    expect(tooDeep(world, 5, 0)).toBe(false);
    expect(tooDeep(world, 20, 0)).toBe(true);
    // a world with no wadeMax has no deep water, however far down it goes
    expect(tooDeep({ ...world, wadeMax: undefined }, 20, 0)).toBe(false);
    expect(tooDeep({ ...world, water: undefined }, 20, 0)).toBe(false);
  });

  it('walking into the deep water goes nowhere', () => {
    const s = walker(9, 0, 0.5);
    run(s, { x: 0, y: 1, heading: Math.PI / 2, run: true }, 1.5, lagoon());
    expect(s.x).toBeLessThan(10.2);
    // and a world with no wadeMax lets you wade out as before
    const t = walker(9, 0, 0.5);
    run(t, { x: 0, y: 1, heading: Math.PI / 2, run: true }, 1.5, lagoon({ wadeMax: undefined }));
    expect(t.x).toBeGreaterThan(12);
  });

  it('slides along the shore rather than sticking to it', () => {
    const s = walker(9.9, 0, 0.5);
    run(s, { x: 0, y: 1, heading: Math.PI / 4, run: true }, 1.5, lagoon());
    expect(s.x).toBeLessThan(10.2);
    expect(s.z).toBeGreaterThan(5);
  });

  it('leaves someone already in the deep free to move', () => {
    const world = lagoon();
    expect(shoreStep(world, { x: 20, z: 0 }, 21, 0)).toBeNull();
    expect(shoreStep(world, { x: 9, z: 0 }, 11, 0)).toEqual([9, 0]);
    expect(shoreStep(world, { x: 9, z: 0 }, 11, 3)).toEqual([9, 3]);
  });
});

describe('riding', () => {
  const BIKE = { top: 30, boost: 45, accel: 18, brake: 30, turn: 1.6, hover: 1, bank: 0.5, radius: 0.8, grip: 0.92 };

  it('speeds up to its top speed, faster boosting, and holds its height', () => {
    const s = rider(0, 0, 0);
    run(s, { x: 0, y: 1 }, 4, flat(0), (st, i, dt, w) => ride(st, i, dt, w, BIKE));
    expect(s.speed).toBeCloseTo(30, 0);
    expect(s.y).toBeGreaterThan(0.7);
    expect(s.y).toBeLessThan(1.3);
    run(s, { x: 0, y: 1, run: true }, 3, flat(0), (st, i, dt, w) => ride(st, i, dt, w, BIKE));
    expect(s.speed).toBeGreaterThan(40);
  });

  it('steers, and banks into the turn', () => {
    const s = rider(0, 0, 0);
    run(s, { x: 0, y: 1 }, 1, flat(0), (st, i, dt, w) => ride(st, i, dt, w, BIKE));
    run(s, { x: 1, y: 1 }, 0.5, flat(0), (st, i, dt, w) => ride(st, i, dt, w, BIKE));
    expect(s.yaw).toBeLessThan(-0.3); // (right, from +z, is toward -x)
    expect(s.bank).toBeGreaterThan(0.1);
  });

  it('flies: climbs while jump is held, holds its ceiling, sinks when let go, and never goes under the floor', () => {
    const CAR = { ...BIKE, hover: 0, fly: { alt: 6, climb: 8, floor: 0 } };
    const s = rider(0, 0, 0);
    run(s, { x: 0, y: 1, jump: true }, 2, flat(0), (st, i, dt, w) => ride(st, i, dt, w, CAR));
    expect(s.y).toBeGreaterThan(5.5);
    expect(s.y).toBeLessThanOrEqual(6.05);
    run(s, { x: 0, y: 1 }, 0.5, flat(0), (st, i, dt, w) => ride(st, i, dt, w, CAR));
    expect(s.y).toBeLessThan(5);
    expect(s.y).toBeGreaterThan(3);
    // (over nothing: the ground far below, the floor holds it up)
    const v = rider(0, 0, 0);
    run(v, { x: 0, y: 1 }, 3, flat(-40), (st, i, dt, w) => ride(st, i, dt, w, CAR));
    expect(v.y).toBeGreaterThanOrEqual(0);
  });

  it('flies over deep water, never down to the bed under it (a flyer with no floor of its own)', () => {
    const GLIDER = { ...BIKE, hover: 0, fly: { alt: 14, climb: 7, floor: 0 } };
    const lake = flat(-30, { water: -2 });
    const s = rider(0, 0, 10);
    run(s, { x: 0, y: 1 }, 20, lake, (st, i, dt, w) => ride(st, i, dt, w, { ...GLIDER, fly: { alt: 14, climb: 7 } }));
    expect(s.y).toBeGreaterThanOrEqual(-2 - 1e-6);
    // (and over dry ground, its height and its sink as they were)
    const d = rider(0, 0, 10);
    run(d, { x: 0, y: 1 }, 20, flat(-30), (st, i, dt, w) => ride(st, i, dt, w, { ...GLIDER, fly: { alt: 14, climb: 7 } }));
    expect(d.y).toBeCloseTo(-30, 1);
  });

  it('hits a tree: stopped short, slowed, thrown back', () => {
    const solids = createSolids();
    solids.circle(0, 30, 1.5);
    const s = rider(0, 0, 0);
    const outs = run(s, { x: 0, y: 1, run: true }, 4, flat(0, { solids }), (st, i, dt, w) => ride(st, i, dt, w, BIKE));
    expect(outs.some((o) => o.hit > 5)).toBe(true);
    expect(s.z).toBeLessThan(30);
  });
});

describe('a line of sight', () => {
  it('is clear across open ground and blocked by a wall, and clear with no solids at all', async () => {
    const { createSolids, lineClear } = await import('./walker');
    const solids = createSolids();
    solids.box(10, 0, 0.5, 8);
    expect(lineClear(solids, { x: 0, z: 0 }, { x: 20, z: 0 })).toBe(false);
    expect(lineClear(solids, { x: 0, z: 0 }, { x: 20, z: 6 })).toBe(false);
    expect(lineClear(solids, { x: 0, z: 0 }, { x: 20, z: 20 })).toBe(true); // (past the wall's end)
    expect(lineClear(solids, { x: 0, z: 12 }, { x: 20, z: 12 })).toBe(true);
    expect(lineClear(solids, { x: 0, z: 0 }, { x: 5, z: 0 })).toBe(true);
    expect(lineClear(null, { x: 0, z: 0 }, { x: 20, z: 0 })).toBe(true);
  });
});

describe("a step that isn't yours (a person's, a creature's)", () => {
  it('is blocked by a wall as by a tree, a gate that is up aside', () => {
    const solids = createSolids();
    solids.circle(0, 10, 1);
    const wall = solids.box(10, 0, 0.5, 8);
    expect(blocked(solids, 0, 9.2)).toBe(true);
    expect(blocked(solids, 9.3, 3)).toBe(true); // (the wall's face: the avoider let this through)
    expect(blocked(solids, 8, 3)).toBe(false);
    expect(blocked(solids, 10, 9)).toBe(false); // (round its end)
    wall.off = true;
    expect(blocked(solids, 9.3, 3)).toBe(false);
    expect(blocked(null, 9.3, 3)).toBe(false);
  });

  it('lets one who stands in a building walk out of it, and not back in', () => {
    const solids = createSolids();
    solids.box(0, 0, 4, 4);
    // (stood under its roof: a stall's keeper, a guard in a doorway)
    expect(blocked(solids, 1, 0, { from: { x: 0, z: 0 } })).toBe(false);
    expect(blocked(solids, 4.2, 0, { from: { x: 3.8, z: 0 } })).toBe(false);
    expect(blocked(solids, 4.2, 0, { from: { x: 4.6, z: 0 } })).toBe(true);
  });

  it('passes what it stands on and what is over its head', () => {
    const solids = createSolids();
    solids.box(0, 0, 4, 4, 0, { top: 2 }); // (a deck)
    solids.box(20, 0, 4, 4, 0, { base: 6 }); // (a walkway overhead)
    expect(blocked(solids, 0, 0, { y: 0 })).toBe(true);
    expect(blocked(solids, 0, 0, { y: 2 })).toBe(false);
    expect(blocked(solids, 20, 0, { y: 0 })).toBe(false);
    expect(blocked(solids, 20, 0, { y: 5 })).toBe(true);
  });

  it('does not go off the edge of a deck, on a world of floors', () => {
    // (Coruscant: the land 330 m under a platform)
    const world = flat(-330, { floors: [{ x: 0, z: 0, hw: 10, hd: 10, y: 0 }, { x: 14, z: 0, hw: 4, hd: 2, y: -0.4 }] });
    expect(drops(world, { x: 9.5, z: 5 }, 10.2, 5)).toBe(true); // (off the side)
    expect(drops(world, { x: 9.5, z: 0 }, 10.2, 0)).toBe(false); // (onto the walkway, a step down)
    expect(drops(world, { x: 0, z: 0 }, 1, 0)).toBe(false);
    // (one kept to a level stays on its own floor's reckoning)
    expect(drops(world, { x: 9.5, z: 5 }, 10.2, 5, { level: 0 })).toBe(true);
    // (a world with no floors, or none there, has land to walk down: never)
    expect(drops(flat(0), { x: 0, z: 0 }, 1, 0)).toBe(false);
    expect(drops({ heightAt: (x) => -x * 3, floors: [] }, { x: 0, z: 0 }, 1, 0)).toBe(false);
  });
});

describe('where one who isn’t you stands', () => {
  // (Utapau: a bridge deck 20 m over the sinkhole's floor, 10 m wide, along x)
  const bridge = () => ({ x: 0, z: 0, hw: 30, hd: 5, y: 20 });
  it('is set down at first on the highest floor there, a level it is kept to aside', () => {
    const world = flat(0, { floors: [bridge(), { x: 0, z: 0, hw: 4, hd: 4, y: 8 }] });
    expect(footing(world, 0, 0, {})).toBe(20);
    expect(footing(world, 0, 0, {}, 8)).toBe(8);
    expect(footing(world, 0, 40, {})).toBe(0);
  });
  it('then stands as you would, by the height it is at: under a deck it stays under it', () => {
    const world = flat(0, { floors: [bridge()] });
    const foot = {};
    expect(footing(world, 0, 40, foot)).toBe(0);
    for (let z = 40; z >= -40; z -= 0.5) expect(footing(world, 0, z, foot), `z ${z}`).toBe(0);
    // (and one on the deck walks it, and off its end comes down)
    const up = {};
    expect(footing(world, 0, 0, up)).toBe(20);
    expect(footing(world, 29, 0, up)).toBe(20);
    expect(footing(world, 31, 0, up)).toBe(0);
    expect(footing(world, 29, 0, up)).toBe(0);
  });
  it('climbs what it may step down from (a stair, a low platform’s edge), and no more', () => {
    const world = flat(0, { floors: [{ x: 5, z: 0, hw: 1, hd: 4, y: 0.4 }, { x: 7, z: 0, hw: 1, hd: 4, y: 2.2 }, { x: 12, z: 0, hw: 1, hd: 4, y: 4.6 }] });
    const foot = {};
    expect([0, 5, 7, 12, 0].map((x) => footing(world, x, 0, foot))).toEqual([0, 0.4, 2.2, 0, 0]);
    // (one kept to a level goes no higher than it, as before)
    const kept = {};
    expect([0, 7].map((x) => footing(world, x, 0, kept, 0.4))).toEqual([0, 0]);
  });
  it('is placed afresh when a floor comes where it stands: its deck streamed in after it, or back', () => {
    const world = flat(-300, { floors: [] });
    const foot = {};
    expect(footing(world, 0, 0, foot)).toBe(-300);
    const deck = floorCame(bridge());
    world.floors.push(deck);
    expect(footing(world, 0, 0, foot)).toBe(20);
    // (a floor come somewhere else moves no one: the one under the bridge stays under it)
    const under = {};
    const land = flat(0, { floors: [bridge()] });
    for (let z = 40; z >= 0; z -= 1) expect(footing(land, 0, z, under)).toBe(0);
    land.floors.push(floorCame({ x: 200, z: 0, hw: 5, hd: 5, y: 9 }));
    expect(footing(land, 0, 0, under)).toBe(0);
    // (the cell gone, and back)
    deck.off = true;
    expect(footing(world, 0, 0, foot)).toBe(-300);
    deck.off = false;
    floorCame(deck);
    expect(footing(world, 0, 0, foot)).toBe(20);
  });
  it('crosses a seam between two plates without falling through it', () => {
    // (a level's deck is plates laid edge to edge, a hair apart over the void: one frame's
    // step landing in the gap read the land far below, and from there no climb back)
    const world = flat(-340, { fall: -45, floors: [{ x: 0, z: 0, hw: 5, hd: 5, y: -23 }, { x: 10.03, z: 0, hw: 5, hd: 5, y: -23 }] });
    const foot = {};
    for (let x = 0; x <= 12; x += 0.01) expect(footing(world, x, 0, foot), `x ${x}`).toBe(-23);
    // (off the deck's end it does come down, a step past the edge)
    for (let x = 12; x <= 15.03 + 0.3; x += 0.01) expect(footing(world, x, 0, foot), `x ${x}`).toBe(-23);
    for (let x = 15.7; x <= 17; x += 0.01) expect(footing(world, x, 0, foot), `x ${x}`).toBe(-340);
  });
  it('is placed afresh when it is moved somewhere else at once (a respawn, a quest’s move)', () => {
    const world = flat(0, { floors: [bridge()] });
    const foot = {};
    expect(footing(world, 0, 40, foot)).toBe(0);
    expect(footing(world, 0, 0, foot)).toBe(20);
    expect(footing(world, 0, 3, foot)).toBe(20);
  });
  it('takes no step over the void: on a world with nothing under its floors, one whose floor has not come yet waits for it', () => {
    // (Kamino: the sea bed 340 m down, the fall line at -45, a pad at -31 that streams in with its cell)
    const world = flat(-340, { fall: -45, floors: [] });
    expect(overVoid(world, 160, 300)).toBe(true);
    world.floors.push({ x: 160, z: 300, r: 6, y: -31.2 });
    expect(overVoid(world, 160, 300)).toBe(false);
    expect(overVoid(world, 170, 300)).toBe(true);
    // (kept to a level under the pad, it is over the void all the same)
    expect(overVoid(world, 160, 300, -40)).toBe(true);
    // (Bespin: no ground at all, its land at the fall line itself)
    expect(overVoid(flat(-40, { fall: -40, floors: [{ x: 0, z: 0, r: 5, y: 0.7 }] }), 9, 0)).toBe(true);
    // (a world with ground has none)
    expect(overVoid(flat(-340), 0, 0)).toBe(false);
  });
  it('on a game level over real ground, is first set down from just over the ground, not from the sky', () => {
    // (Naboo: Theed's roofs 14 to 60 m up, a terrace 4 m up; the land at 0)
    const world = flat(0, { levelGround: true, floors: [{ x: 0, z: 0, hw: 8, hd: 8, y: 52.8 }, { x: 20, z: 0, hw: 4, hd: 4, y: 4 }] });
    expect(firstFrom(world, 0, 0)).toBe(6);
    expect(footing(world, 0, 0, {}, Infinity, firstFrom(world, 0, 0))).toBe(0);
    expect(footing(world, 20, 0, {}, Infinity, firstFrom(world, 20, 0))).toBe(4);
    // (a site's own level is its word; a world of decks, or no pack, from the sky as before)
    expect(firstFrom(world, 0, 0, 60)).toBe(60);
    expect(firstFrom(flat(0, { floors: [] }), 0, 0)).toBe(Infinity);
    expect(firstFrom(flat(-340, { fall: -45, floors: [] }), 0, 0)).toBe(Infinity);
  });
  it('stood over the void a little off its pad, is brought onto the nearest floor in reach', () => {
    // (Boba Fett on Kamino: the site's spot 2 m off the pad's footprint, the sea bed 340 m under it)
    const world = flat(-340, { fall: -45, floors: [{ x: 152, z: 300, r: 6, y: -31.2 }, { x: 170, z: 300, hw: 2, hd: 3, yaw: 0, y: -60 }, { x: 160, z: 320, hw: 4, hd: 4, yaw: 0.5, y: -23 }] });
    const p = nearestFloor(world, 160, 300);
    expect(p.y).toBe(-31.2);
    expect(Math.hypot(p.x - 152, p.z - 300)).toBeCloseTo(5.5, 5); // (half a metre in from its edge)
    expect(overVoid(world, p.x, p.z)).toBe(false);
    // (a box's nearest point, turned as the box is; one under the fall line is no floor to stand on)
    const q = nearestFloor(world, 160, 313);
    expect(q.y).toBe(-23);
    expect(overVoid(world, q.x, q.z)).toBe(false);
    // (none in reach, or none under its level: left where it is)
    expect(nearestFloor(world, 200, 200)).toBe(null);
    expect(nearestFloor(world, 160, 300, { level: -40 })).toBe(null);
    expect(nearestFloor(world, 160, 300, { reach: 1 })).toBe(null);
  });
  it('keeps one to its deck by the height it is at: the bridge overhead is no edge', () => {
    const world = flat(0, { floors: [bridge()] });
    // (by the highest floor, a step out from under the bridge read as a 20 m drop)
    expect(drops(world, { x: 0, z: 4.8 }, 0, 5.4)).toBe(true);
    expect(drops(world, { x: 0, z: 4.8 }, 0, 5.4, { level: 0 })).toBe(false);
  });
});

describe('set down somewhere, with no height to go by', () => {
  it('is the highest floor there; with a height, the nearest floor at or under it', () => {
    const world = flat(0, { floors: [{ x: 0, z: 0, hw: 5, hd: 5, y: 4 }, { x: 0, z: 0, hw: 5, hd: 5, y: 19 }] });
    expect(setDown(world, 0, 0)).toBe(19);
    expect(setDown(world, 0, 0, 4)).toBe(4);
    expect(setDown(world, 0, 0, 5.5)).toBe(4);
    expect(setDown(world, 0, 0, 1)).toBe(0);
    expect(setDown(world, 9, 0)).toBe(0);
  });
});

describe('the height to be set down by', () => {
  it('on the way back out of a zone is the one you went in at, if you went in by its door', () => {
    // (Bespin's corridor: its door under a roof 19 m up, where the highest floor stood you)
    const world = flat(-380, { floors: [{ x: 0, z: 0, hw: 20, hd: 20, y: 0 }, { x: 0, z: 0, hw: 8, hd: 8, y: 19 }] });
    const y = leftAt([1, 2, 0, 0], [0, 0]);
    expect(y).toBe(0);
    expect(setDown(world, 0, 0, y)).toBe(0);
    // (taken in from somewhere else, a QA hook's doing: nothing to go by)
    expect(leftAt([300, 2, 0, 0], [0, 0])).toBe(null);
    expect(leftAt(null, [0, 0])).toBe(null);
    expect(leftAt([1, 2, 0], [0, 0])).toBe(null);
  });
  it('in a zone is its own ceiling’s, over its room and nowhere else', () => {
    const zone = { origin: [100, -40, 100], inside: { bounds: [10, 12, 6] } };
    expect(zoneTop(zone, 104, 95)).toBe(-34);
    expect(zoneTop(zone, 140, 95)).toBe(null);
    expect(zoneTop({ origin: [0, 5, 0], inside: {} }, 3, 3)).toBe(35);
    expect(zoneTop(null, 0, 0)).toBe(null);
  });
});

describe('put somewhere on a game level over real ground, with no height to go by', () => {
  it('is set down from just over the ground: a terrace, not the roof', () => {
    const world = flat(0, { levelGround: true, floors: [{ x: 0, z: 0, hw: 8, hd: 8, y: 52.8 }, { x: 0, z: 0, hw: 8, hd: 8, y: 4 }] });
    const st = walker(0, 0, 0);
    putDown(world, st, 0, 0);
    expect(st.y).toBe(4);
    putDown(world, st, 0, 0, 60);
    expect(st.y).toBe(52.8);
  });
});

describe('set down while the level’s floors there are away', () => {
  // (Bespin: in a zone the level's cells go; on the way out the door's floor is not back yet)
  const deck = () => ({ x: -20, z: -106, hw: 8, hd: 8, y: 1.5 });
  const roof = () => ({ x: -20, z: -106, hw: 8, hd: 8, y: 19 });
  it('you stand at the fall line, and are set down again by the same height as its floors come', () => {
    const world = flat(-40, { fall: -40, floors: [] });
    const st = walker(0, 0, 0);
    const put = putDown(world, st, -20, -106, 1.48);
    expect([st.x, st.z, st.y, st.grounded]).toEqual([-20, -106, -40, true]);
    expect(resettle(world, st, put)).toBe(put);
    expect(st.y).toBe(-40);
    world.floors.push(floorCame(roof()));
    expect(resettle(world, st, put)).toBe(put);
    expect(st.y).toBe(-40); // (the roof alone: still nothing at or under the height you left by)
    world.floors.push(floorCame(deck()));
    resettle(world, st, put);
    expect(st.y).toBe(1.5);
    expect(st.vy).toBe(0);
  });
  it('with no height it is the highest that has come; and once you have walked off, nothing moves you', () => {
    const world = flat(-40, { fall: -40, floors: [] });
    const st = walker(0, 0, 0);
    let put = putDown(world, st, -20, -106);
    world.floors.push(floorCame(deck()));
    put = resettle(world, st, put);
    expect(st.y).toBe(1.5);
    st.x += 5;
    world.floors.push(floorCame(roof()));
    expect(resettle(world, st, put)).toBe(null);
    expect(st.y).toBe(1.5);
    expect(resettle(world, st, null)).toBe(null);
  });
  it('a floor come somewhere else changes nothing', () => {
    const world = flat(0, { floors: [deck()] });
    const st = walker(0, 0, 0);
    const put = putDown(world, st, -20, -106, 1.5);
    st.y = 1.9; // (a hop)
    world.floors.push(floorCame({ x: 300, z: 0, hw: 4, hd: 4, y: 9 }));
    resettle(world, st, put);
    expect(st.y).toBe(1.9);
  });
});

describe('lava', () => {
  // (a lake's bed 6 m under the lava, the shore at x ≥ 0)
  const world = flat(0, { heightAt: (x) => (x < 0 ? -6 : 1), crust: 0 });

  it('has a skin: the ground under it is its surface, the glow round the ankles', () => {
    expect(groundAt(world, -10, 0)).toBeCloseTo(-CRUST);
    expect(groundAt(world, 10, 0)).toBe(1);
    expect(groundAt(flat(-6), -10, 0)).toBe(-6); // (a world without lava: the land as it is)
  });

  it('is walked on, not under: out over the lake you stay at its surface', () => {
    const s = walker(2, 0, 1, 0);
    run(s, { x: 0, y: 1, heading: -Math.PI / 2 }, 4, world);
    expect(s.x).toBeLessThan(-4);
    expect(s.y).toBeGreaterThanOrEqual(-CRUST - 1e-6);
    expect(s.y).toBeLessThan(0.2);
  });
});

