import { describe, expect, it } from 'vitest';
import { STORM as THINGS_STORM } from '../things/rules';
import { MAW, pullAt } from '../maw';
import { SHIP, noseOf } from '../ship';
import { noseFrame } from '../lanes';
import { COMETPASS, STORM, SWEEPS, TIDAL, cometPass, dragLanes, holeFor, iceLane, inStorm, stormAt, stormFront, stormPast, tidalPull } from './sweeps';
import { zonesAround } from './zones';
import { METEOR_SIZE } from '../meteors';
import { ROCK_SCALE } from '../scale';

// the furthest a storm's rock's edge goes from the lane it's laid along (meteors.js's METEOR: four across and three
// up, grown by ROCK_SCALE, a rock up to METEOR_SIZE's most wide): a comet's shards and a tide's debris are storms
const EDGE = Math.hypot(4 * ROCK_SCALE, 3 * ROCK_SCALE) + METEOR_SIZE[1];
// how near the segment from a to b comes to c
const nearest = (a, b, c) => {
  const ab = sub(b, a);
  const t = Math.max(0, Math.min(1, dot(sub(c, a), ab) / dot(ab, ab)));
  return len([a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t], c);
};

const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const seeded = (seed = 11) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
// how far p is off the line through `at` along unit `f`
const offLine = (p, at, f) => {
  const d = sub(p, at);
  const a = dot(d, f);
  return Math.hypot(d[0] - f[0] * a, d[1] - f[1] * a, d[2] - f[2] * a);
};
const ships = (n, rand = seeded(3)) =>
  Array.from({ length: n }, (_, i) => ({ x: (rand() - 0.5) * 2e5, y: (rand() - 0.5) * 2e4, z: (rand() - 0.5) * 2e5, heading: rand() * Math.PI * 2, pitch: i % 2 ? (rand() - 0.5) * 2.4 : 0, bank: 0 }));
const posOf = (s) => [s.x, s.y, s.z];

describe('the sweeps', () => {
  it('are three of the director’s kinds', () => {
    expect(SWEEPS).toEqual(['stormfront', 'cometpass', 'tidal']);
  });
});

describe('an ion storm front', () => {
  it('starts 900 ahead along the 3D nose and comes across your path, its way within 30° of the right', () => {
    const rand = seeded(7);
    for (const ship of ships(50)) {
      const front = stormFront(ship, rand);
      const { f, r } = noseFrame(ship);
      const d = sub(front.at, posOf(ship));
      expect(dot(d, f)).toBeCloseTo(STORM.ahead, 6);
      // (its normal across the nose, never along it)
      expect(Math.abs(dot(front.n, f))).toBeLessThan(1e-9);
      expect(Math.abs(dot(front.n, r))).toBeGreaterThanOrEqual(Math.cos(Math.PI / 6) - 1e-9);
      expect(Math.abs(front.side)).toBe(1);
      expect(front.speed).toBeGreaterThanOrEqual(STORM.speed[0]);
      expect(front.speed).toBeLessThanOrEqual(STORM.speed[1]);
      expect(front.width).toBe(STORM.width);
      expect(front.depth).toBe(STORM.depth);
      // (off your path on the side it comes from, coming at it)
      const way = front.n.map((v) => v * front.side);
      expect(dot(d, way)).toBeLessThan(-STORM.depth / 2);
      expect(inStorm(front, 0, posOf(ship))).toBe(false);
    }
  });

  it('has a ship flying on at cruise inside it for its depth over its speed, then gone past', () => {
    const rand = seeded(9);
    for (const ship of ships(20, seeded(12))) {
      const front = stormFront(ship, rand);
      const nose = noseOf(ship);
      const dt = 0.05;
      let inside = 0;
      let past = null;
      let wasIn = false;
      for (let s = 0; s < 120; s += dt) {
        const p = posOf(ship).map((v, k) => v + nose[k] * SHIP.cruise * s);
        const on = inStorm(front, s, p);
        if (on) inside += dt;
        if (stormPast(front, s, p) && past === null) past = s;
        if (past !== null) expect(on).toBe(false);
        if (wasIn && !on) expect(stormPast(front, s + (2 * STORM.depth) / front.speed, p)).toBe(true);
        wasIn = on;
      }
      expect(inside).toBeGreaterThan(front.depth / front.speed - 0.1);
      expect(inside).toBeLessThan(front.depth / front.speed + 0.1);
      expect(past).not.toBeNull();
      // (in it within its lead of seconds, not at once)
      expect(past).toBeGreaterThan(STORM.lead);
    }
  });

  it('moves its middle along its way at its speed', () => {
    const ship = { x: 0, y: 0, z: 0, heading: 0, pitch: 0 };
    const front = stormFront(ship, seeded(4));
    const a = stormAt(front, 0);
    const b = stormAt(front, 2);
    expect(a).toEqual(front.at);
    expect(len(a, b)).toBeCloseTo(2 * front.speed, 6);
    expect(dot(sub(b, a), front.n) * front.side).toBeGreaterThan(0);
  });

  it('is no storm past half its width to the side', () => {
    const ship = { x: 500, y: 40, z: -300, heading: 1.1, pitch: 0.2 };
    const front = stormFront(ship, seeded(6));
    const c = stormAt(front, 3);
    const across = [front.n[1] * front.along[2] - front.n[2] * front.along[1], front.n[2] * front.along[0] - front.n[0] * front.along[2], front.n[0] * front.along[1] - front.n[1] * front.along[0]];
    for (const axis of [front.along, across]) {
      for (const sign of [1, -1]) {
        expect(inStorm(front, 3, c.map((v, k) => v + axis[k] * sign * (STORM.width / 2 - 1)))).toBe(true);
        expect(inStorm(front, 3, c.map((v, k) => v + axis[k] * sign * (STORM.width / 2 + 1)))).toBe(false);
      }
    }
    // (and no deeper than its depth)
    expect(inStorm(front, 3, c.map((v, k) => v + front.n[k] * (STORM.depth / 2 - 1)))).toBe(true);
    expect(inStorm(front, 3, c.map((v, k) => v + front.n[k] * (STORM.depth / 2 + 1)))).toBe(false);
  });

  it('scrambles the HUD as lane 4a’s storms do, and drains by their one rule', () => {
    expect(STORM.static).toBe(1.2);
    expect(STORM).not.toHaveProperty('drain');
    expect(THINGS_STORM.drain).toBe(4);
  });
});

describe('a comet’s close pass', () => {
  it('comes within 40 to 90 of a level ship’s path, ahead of it, at its closest', () => {
    const rand = seeded(13);
    for (const ship of ships(50, seeded(21)).map((s) => ({ ...s, pitch: 0 }))) {
      const pass = cometPass(ship, rand, []);
      expect(pass).not.toBeNull();
      const { f } = noseFrame(ship);
      const at = posOf(ship);
      const off = offLine(pass.closest, at, f);
      expect(off).toBeGreaterThanOrEqual(COMETPASS.pass[0] - 1e-6);
      expect(off).toBeLessThanOrEqual(COMETPASS.pass[1] + 1e-6);
      expect(dot(sub(pass.closest, at), f)).toBeGreaterThan(0);
      // (its closest is where its way comes nearest your path: no point along it nearer)
      const speed = Math.hypot(...pass.vel);
      expect(speed).toBeGreaterThanOrEqual(COMETPASS.speed[0]);
      expect(speed).toBeLessThanOrEqual(COMETPASS.speed[1]);
      expect(pass.life).toBe(COMETPASS.life);
      expect(len(pass.from.map((v, k) => v + pass.vel[k] * pass.at), pass.closest)).toBeLessThan(1e-6);
      // (a few seconds on: faded in by then, and gone a while after)
      expect(pass.at).toBe(COMETPASS.at);
      expect(pass.at).toBeGreaterThanOrEqual(COMETPASS.shed);
      expect(pass.at).toBeLessThanOrEqual(10);
      for (let s = 0; s <= pass.life; s += 0.5) expect(offLine(pass.from.map((v, k) => v + pass.vel[k] * s), at, f)).toBeGreaterThanOrEqual(off - 1e-6);
    }
  });

  it('sheds its ice along its own way, through its closest point', () => {
    const rand = seeded(17);
    for (const ship of ships(20, seeded(5))) {
      const pass = cometPass(ship, rand, []);
      const [from, to] = iceLane(pass);
      // (the closest point on the lane's segment)
      const d = sub(to, from);
      const l2 = dot(d, d);
      const t = Math.max(0, Math.min(1, dot(sub(pass.closest, from), d) / l2));
      expect(len(from.map((v, k) => v + d[k] * t), pass.closest)).toBeLessThan(1);
      // (going the comet's way)
      expect(dot(d, pass.vel)).toBeGreaterThan(0);
    }
  });

  it('keeps clear of what’s solid, or comes to nothing', () => {
    const ship = { x: 0, y: 0, z: 0, heading: 0, pitch: 0 };
    const rand = seeded(23);
    const moon = { id: 'moon', at: [60, 0, -50], r: 30 };
    for (let i = 0; i < 20; i++) {
      const pass = cometPass(ship, rand, [moon]);
      if (!pass) continue;
      for (let s = 0; s <= pass.life; s += 0.25) expect(len(pass.from.map((v, k) => v + pass.vel[k] * s), moon.at)).toBeGreaterThan(moon.r);
      // (and its shower, scattered off its way as far as a storm's rocks are, starts clear of it too)
      const [a, b] = iceLane(pass);
      expect(nearest(a, b, moon.at) - moon.r).toBeGreaterThan(EDGE);
    }
    expect(cometPass(ship, rand, [{ id: 'wall', at: [0, 0, 0], r: 5000 }])).toBeNull();
  });
});

describe('a black hole’s tidal pull', () => {
  const maw = { at: MAW.at, reach: MAW.reach };
  const at = (d, dir = [0.6, 0.0, 0.8]) => MAW.at.map((v, k) => v + dir[k] * d);

  it('points at the hole, between nothing and its whole pull, never over the boost', () => {
    const rand = seeded(31);
    for (let i = 0; i < 400; i++) {
      const dir = [rand() - 0.5, rand() - 0.5, rand() - 0.5];
      const l = Math.hypot(...dir);
      const p = at(MAW.reach * (0.5 + rand() * 6), dir.map((v) => v / l));
      const g = tidalPull(maw, p);
      if (!g) continue;
      expect(g.k).toBeGreaterThanOrEqual(0);
      expect(g.k).toBeLessThanOrEqual(1);
      const speed = Math.hypot(...g.v);
      expect(speed).toBeLessThanOrEqual(TIDAL.pull + 1e-9);
      expect(speed).toBeCloseTo(TIDAL.pull * g.k, 9);
      if (speed > 1e-9) expect(dot(g.v, sub(MAW.at, p)) / (speed * len(MAW.at, p))).toBeGreaterThan(1 - 1e-9);
    }
    expect(TIDAL.pull).toBeLessThan(SHIP.boost);
    expect(TIDAL.pull).toBeGreaterThan(SHIP.cruise);
  });

  it('falls as the square of how far, a quarter at twice the way out', () => {
    const k = (d) => tidalPull(maw, at(d)).k;
    expect(k(3 * MAW.reach)).toBeCloseTo(k(1.5 * MAW.reach) / 4, 9);
    expect(k(1.5 * MAW.reach)).toBeCloseTo(1, 9);
    expect(k(1.01 * MAW.reach)).toBeLessThan(0.01);
    expect(tidalPull(maw, at(0.9 * MAW.reach))).toBeNull();
    expect(tidalPull(maw, at(6.01 * MAW.reach))).toBeNull();
    expect(tidalPull(maw, at(5.99 * MAW.reach)).k).toBeLessThan(0.01); // (eased out at its edge: no jolt)
  });

  it('never adds to the Maw’s own: where the Maw pulls, it doesn’t', () => {
    const rand = seeded(37);
    for (let i = 0; i < 400; i++) {
      const dir = [rand() - 0.5, rand() - 0.5, rand() - 0.5];
      const l = Math.hypot(...dir);
      const p = at(MAW.reach * rand() * 2, dir.map((v) => v / l));
      if (pullAt(...p)) expect(tidalPull(maw, p)).toBeNull();
    }
  });

  it('finds the Maw from 3 of its reaches off, and not from 7', () => {
    const near = at(3 * MAW.reach);
    const hole = holeFor(zonesAround(new Map(), near), near);
    expect(hole?.id).toBe(MAW.id);
    const far = at(7 * MAW.reach);
    expect(holeFor(zonesAround(new Map(), far), far)).toBeNull();
    expect(holeFor([], near)).toBeNull();
  });

  it('drags debris and a ship in toward it, from beside you, clear of what’s solid', () => {
    const rand = seeded(41);
    const hole = holeFor(zonesAround(new Map(), at(3 * MAW.reach)), at(3 * MAW.reach));
    for (let i = 0; i < 20; i++) {
      const p = at(MAW.reach * (1.5 + rand() * 4), [Math.cos(i), 0.1, Math.sin(i)].map((v, _, a) => v / Math.hypot(...a)));
      const ship = { x: p[0], y: p[1], z: p[2], heading: rand() * 6, pitch: 0 };
      const { debris, ship: lane } = dragLanes(hole, ship, rand, []);
      // (the debris's lane ends in it, starting near you)
      expect(debris[1]).toEqual(hole.at);
      expect(len(debris[0], p)).toBeLessThan(120);
      // (the ship's goes toward it, and stops short of its reach)
      expect(len(lane[0], p)).toBeLessThan(120);
      expect(len(lane[2], hole.at)).toBeLessThan(len(lane[0], hole.at) - 1);
      expect(len(lane[2], hole.at)).toBeGreaterThanOrEqual(hole.reach - 1e-6);
      expect(len(lane[0], lane[2])).toBeLessThanOrEqual(TIDAL.lane + 1e-6);
    }
    const ship = { x: at(3 * MAW.reach)[0], y: at(3 * MAW.reach)[1], z: at(3 * MAW.reach)[2], heading: 0, pitch: 0 };
    expect(dragLanes(hole, ship, rand, [{ id: 'wall', at: posOf(ship), r: 5000 }])).toEqual({ debris: null, ship: null });
    // (the debris, a storm of rocks, starts clear of a moon by you by more than they scatter: some tries, none)
    const moon = { id: 'moon', at: [posOf(ship)[0], posOf(ship)[1], posOf(ship)[2] - 45], r: 12 };
    let some = 0;
    let none = 0;
    for (let i = 0; i < 60; i++) {
      const { debris } = dragLanes(hole, ship, rand, [moon]);
      if (!debris) none += 1;
      else {
        some += 1;
        expect(len(debris[0], moon.at) - moon.r).toBeGreaterThan(EDGE);
      }
    }
    expect(some).toBeGreaterThan(0);
    expect(none).toBeGreaterThan(0);
  });
});
