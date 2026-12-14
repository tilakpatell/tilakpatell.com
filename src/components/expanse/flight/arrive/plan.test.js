import { describe, expect, it } from 'vitest';
import { ARRIVE, arrivalShip } from '../../../../lib/land/flight/arrival.js';
import { ARRIVE_IN, CLEARING, HANDS_BY, PLOUGH, arrivalOf, clearingOf, seedOf, smoothPath, strikeSpot } from './plan.js';

// rolling hills, all dry
const hills = (x, z) => 40 * Math.sin(x / 300) * Math.cos(z / 250) + 60;
// a sea with one low island, its middle ISLAND (the water's level 0)
const ISLAND = [0, -2200];
const island = (x, z) => {
  const d = Math.hypot(x - ISLAND[0], z - ISLAND[1]);
  return d < 500 ? 12 - d * 0.01 : -40;
};
// all sea
const sea = () => -40;
const WATER = { level: 0 };

const LANDING = { start: [0, 0], yaw: 0 }; // (nose −z: north)
const SPEC = { id: 'gen:test-1', seed: 1234, palette: { low: '#887766' } };
const SPEC2 = { id: 'gen:test-2', seed: 98765, palette: { low: '#887766' } };
const STEP = 1 / 30;

const along = (a, fn) => {
  const out = [];
  for (let t = 0; t <= a.T + 1e-9; t += STEP) out.push(fn(t));
  return out;
};

describe('a generated planet’s arrival: the dice', () => {
  it('is the same for one planet and spot, and differs between planets and spots', () => {
    const a = seedOf(SPEC, [0, 0]);
    const b = seedOf(SPEC, [0, 0]);
    expect([1, 2, 3, 4, 5, 6].map(a)).toEqual([1, 2, 3, 4, 5, 6].map(b));
    expect(seedOf(SPEC2, [0, 0])(1)).not.toBe(a(1));
    expect(seedOf(SPEC, [4000, 0])(2)).not.toBe(a(2));
    for (let k = 0; k < 50; k++) {
      expect(a(k)).toBeGreaterThanOrEqual(0);
      expect(a(k)).toBeLessThan(1);
    }
  });
});

describe('a generated planet’s arrival: smooth', () => {
  const a = arrivalOf({ outcome: 'smooth', landing: LANDING, spec: SPEC, groundAt: hills });

  it('comes out of the cloud high, steep and fast', () => {
    expect(a.kind).toBe('smooth');
    const s = a.at(0).ship;
    expect(s.y - hills(s.x, s.z)).toBeGreaterThan(600);
    expect(s.pitch).toBeLessThan(-0.6);
    expect(s.speed).toBeGreaterThan(200);
    expect(a.at(0).beat).toBe('out');
    expect(a.at(0).camera).toBeNull(); // (the flight's own chase, all the way)
  });

  it('ends on exactly the flight’s own start, flying, with no turn left in it', () => {
    const end = arrivalShip(LANDING, hills);
    expect(a.end.phase).toBe('fly');
    for (const k of ['x', 'y', 'z', 'pitch', 'yaw', 'roll', 'speed']) expect(a.end.ship[k]).toBeCloseTo(end[k], 6);
    const before = a.at(a.T - 0.02).ship;
    expect(before.speed).toBeCloseTo(ARRIVE.speed, 0);
    expect(Math.abs(before.pitch - ARRIVE.pitch)).toBeLessThan(0.02);
    expect(Math.abs(before.roll)).toBeLessThan(0.03);
    expect(Math.abs(Math.atan2(Math.sin(before.yaw - end.yaw), Math.cos(before.yaw - end.yaw)))).toBeLessThan(0.02);
    expect(Math.hypot(before.x - end.x, before.y - end.y, before.z - end.z)).toBeLessThan(ARRIVE.speed * 0.03);
    expect(a.at(a.T).beat).toBe('flight');
  });

  it('flies a smooth way down: no jump, no spike, never under the ground', () => {
    const ships = along(a, (t) => a.at(t).ship);
    let most = 0;
    for (let i = 1; i < ships.length; i++) {
      const [p, q] = [ships[i - 1], ships[i]];
      most = Math.max(most, Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) / STEP);
      expect(Math.abs(q.speed - p.speed)).toBeLessThan(5);
      expect(q.y - hills(q.x, q.z)).toBeGreaterThanOrEqual(ARRIVE_IN.smooth.clear - 1e-6);
    }
    expect(most).toBeLessThan(ARRIVE_IN.smooth.speed * 1.12);
    expect(ships.every((s) => Math.abs(s.roll) <= 0.9)).toBe(true);
  });

  it('turns onto the track it dove along, one way or the other by the planet', () => {
    const yaws = [SPEC, SPEC2, { seed: 7 }, { seed: 8 }, { seed: 9 }, { seed: 10 }].map((spec) => arrivalOf({ outcome: 'smooth', landing: LANDING, spec, groundAt: hills }).at(0).ship.yaw);
    expect(yaws.some((y) => y > 0.05) && yaws.some((y) => y < -0.05)).toBe(true);
    expect(yaws.every((y) => Math.abs(y) <= ARRIVE_IN.smooth.off[1] + 0.05)).toBe(true);
  });

  it('is the same every time', () => {
    const b = arrivalOf({ outcome: 'smooth', landing: LANDING, spec: SPEC, groundAt: hills });
    expect(along(b, (t) => b.at(t).ship)).toEqual(along(a, (t) => a.at(t).ship));
  });

  it('is none with motion calmed, or with nothing to start from', () => {
    expect(arrivalOf({ outcome: 'smooth', landing: LANDING, spec: SPEC, groundAt: hills, reduced: true })).toBeNull();
    expect(arrivalOf({ outcome: 'smooth', landing: null, spec: SPEC, groundAt: hills })).toBeNull();
    expect(arrivalOf({ outcome: 'film', landing: LANDING, spec: SPEC, groundAt: hills })).toBeNull();
    expect(arrivalOf({ outcome: 'smooth', landing: LANDING, spec: SPEC })).toBeNull();
  });
});

describe('a generated planet’s arrival: the crash', () => {
  const a = arrivalOf({ outcome: 'crash', landing: LANDING, spec: SPEC, groundAt: hills });

  it('falls out of the cloud, strikes where it was aimed, ploughs and comes to rest', () => {
    expect(a.kind).toBe('crash');
    const { plan } = a;
    expect(plan.impact).toBeGreaterThan(2);
    const at = plan.ship[Math.round(plan.impact / plan.step)].at;
    expect(Math.hypot(at[0] - a.hit[0], at[2] - a.hit[1])).toBeLessThan(30);
    expect(plan.contacts.length).toBeGreaterThanOrEqual(2);
    expect(plan.still).toBeGreaterThan(plan.impact);
    // (any input hands over once it is still: never long without the stick)
    expect(plan.still).toBeLessThan(9.5);
    expect(['out', 'fall', 'strike', 'plough', 'rest'].map((b) => along(a, (t) => a.at(t).beat).includes(b))).toEqual([true, true, true, true, true]);
  });

  it('carries its climb as it falls, for the HUD: down while it falls, nothing at rest', () => {
    const falling = a.at(a.plan.impact * 0.6).ship;
    expect(falling.vy).toBeLessThan(-5);
    expect(a.at(a.plan.still + 0.5).ship.vy).toBeCloseTo(0, 1);
    const smooth = arrivalOf({ outcome: 'smooth', landing: LANDING, spec: SPEC, groundAt: hills });
    expect(smooth.at(1).ship.vy).toBeLessThan(-50);
  });

  it('never goes under the ground before it strikes', () => {
    const { plan } = a;
    for (let i = 0; i * plan.step < plan.impact; i++) {
      const q = plan.ship[i];
      expect(q.at[1]).toBeGreaterThanOrEqual(hills(q.at[0], q.at[2]) - 0.2);
    }
  });

  it('rests flat on dry ground, parked: the flight goes on from there with the ship down', () => {
    expect(a.end.phase).toBe('down');
    const s = a.end.ship;
    expect(s.speed).toBe(0);
    expect(s.pitch).toBe(0);
    expect(s.roll).toBe(0);
    expect(s.y - hills(s.x, s.z)).toBeGreaterThan(0);
    expect(s.y - hills(s.x, s.z)).toBeLessThan(5);
    expect(Math.abs(a.plan.rest.pitch)).toBeLessThan(0.15);
    expect(Math.abs(a.plan.rest.bank)).toBeLessThan(0.2);
    expect(a.at(a.T + 1).ship).toEqual(s);
  });

  it('ends its camera on the flight’s view of the wreck: behind it and over it', () => {
    const last = a.plan.camera[a.plan.camera.length - 1];
    const r = a.plan.rest;
    const back = [Math.sin(r.heading), Math.cos(r.heading)];
    const off = [last.at[0] - r.at[0], last.at[2] - r.at[2]];
    expect(off[0] * back[0] + off[1] * back[1]).toBeGreaterThan(15);
    expect(last.at[1]).toBeGreaterThan(r.at[1] + 3);
  });

  it('looks for dry ground further off when the aim is in the sea, and finds an island', () => {
    const b = arrivalOf({ outcome: 'crash', landing: LANDING, spec: SPEC, groundAt: island, water: WATER });
    expect(b.kind).toBe('crash');
    expect(island(...b.hit)).toBeGreaterThanOrEqual(2);
    const r = b.plan.rest.at;
    expect(island(r[0], r[2])).toBeGreaterThanOrEqual(2);
  });

  it('skims the surface and pulls up into flight where nothing is dry', () => {
    const b = arrivalOf({ outcome: 'crash', landing: LANDING, spec: SPEC, groundAt: sea, water: WATER });
    expect(b.kind).toBe('skim');
    expect(b.end.phase).toBe('fly');
    const ships = along(b, (t) => b.at(t).ship);
    const low = Math.min(...ships.map((s) => s.y));
    expect(low).toBeGreaterThan(ARRIVE_IN.skim.over - 4);
    expect(low).toBeLessThan(ARRIVE_IN.skim.over + 6);
    for (const k of ['x', 'y', 'z', 'speed']) expect(b.end.ship[k]).toBeCloseTo(arrivalShip(LANDING, sea)[k], 6);
    expect(along(b, (t) => b.at(t).beat)).toContain('skim');
  });

  it('skims low, 5 m over the water, and climbs back onto the flight’s start within the stick’s time', () => {
    const b = arrivalOf({ outcome: 'crash', landing: LANDING, spec: SPEC, groundAt: sea, water: WATER });
    expect(b.over).toBe(ARRIVE_IN.skim.over);
    expect(ARRIVE_IN.skim.over).toBe(5);
    const s = b.at(b.still).ship;
    expect(s.y).toBeGreaterThan(3);
    expect(s.y).toBeLessThan(8);
    // (the pull-up: from 5 m to the flight's start, its nose at most 0.52 rad, as from 14 m it was 0.51)
    const ships = along(b, (t) => b.at(t).ship);
    expect(Math.max(...ships.map((q) => q.pitch))).toBeLessThan(0.55);
    expect(b.still).toBeLessThanOrEqual(HANDS_BY);
  });

  it('never skims through rock: a stack under the low path lifts it to 14 m, a taller one gives the smooth path', () => {
    const low = arrivalOf({ outcome: 'crash', landing: LANDING, spec: SPEC, groundAt: sea, water: WATER });
    const bottom = low.at(low.still - 0.5).ship;
    // (a sea stack 30 m across, standing under the low path half a second before its bottom)
    const stack = (h) => (x, z) => (Math.hypot(x - bottom.x, z - bottom.z) < 30 ? h : -40);
    const lifted = arrivalOf({ outcome: 'crash', landing: LANDING, spec: SPEC, groundAt: stack(8), water: WATER });
    expect(lifted.kind).toBe('skim');
    expect(lifted.over).toBe(ARRIVE_IN.skim.high);
    for (let t = 0; t <= lifted.T; t += 1 / 30) {
      const q = lifted.at(t).ship;
      expect(q.y - stack(8)(q.x, q.z)).toBeGreaterThanOrEqual(ARRIVE_IN.skim.clear - 1e-6);
    }
    const tall = arrivalOf({ outcome: 'crash', landing: LANDING, spec: SPEC, groundAt: stack(40), water: WATER });
    expect(tall.kind).toBe('smooth');
    expect(tall.still).toBeNull();
  });

  it('is the wreck at once with motion calmed: no fall', () => {
    const b = arrivalOf({ outcome: 'crash', landing: LANDING, spec: SPEC, groundAt: hills, reduced: true });
    expect(b.T).toBe(0);
    expect(b.at(0).ship).toEqual(a.end.ship);
    expect(b.end.phase).toBe('down');
  });

  it('holds its strike when made again on finer ground, if that is dry still', () => {
    const again = arrivalOf({ outcome: 'crash', landing: LANDING, spec: SPEC, groundAt: (x, z) => hills(x, z) + 0.4 * Math.sin(x), strike: a.hit });
    expect(again.hit).toEqual(a.hit);
    // (a strike now in the sea: looked for again)
    const wet = arrivalOf({ outcome: 'crash', landing: LANDING, spec: SPEC, groundAt: island, water: WATER, strike: [0, -900] });
    expect(island(...wet.hit)).toBeGreaterThanOrEqual(2);
  });

  it('comes down somewhere else on another planet', () => {
    const b = arrivalOf({ outcome: 'crash', landing: LANDING, spec: SPEC2, groundAt: hills });
    expect(Math.hypot(b.hit[0] - a.hit[0], b.hit[1] - a.hit[1])).toBeGreaterThan(20);
  });
});

describe('the stick, never kept long', () => {
  it('is handed over within HANDS_BY seconds in every kind: a smooth one’s whole, a crash’s rest, a skim’s bottom', () => {
    for (const spec of [SPEC, SPEC2, { seed: 1 }, { seed: 2 }, { seed: 3 }]) {
      const smooth = arrivalOf({ outcome: 'smooth', landing: LANDING, spec, groundAt: hills });
      expect(smooth.T).toBeLessThanOrEqual(HANDS_BY);
      const crash = arrivalOf({ outcome: 'crash', landing: LANDING, spec, groundAt: hills });
      expect(crash.still).toBeLessThanOrEqual(HANDS_BY);
      const skim = arrivalOf({ outcome: 'crash', landing: LANDING, spec, groundAt: sea, water: WATER });
      expect(skim.kind).toBe('skim');
      expect(skim.still).toBeLessThanOrEqual(HANDS_BY);
      // (at its bottom it is level, low over the surface, flying)
      const s = skim.at(skim.still).ship;
      expect(Math.abs(s.pitch)).toBeLessThan(0.05);
      expect(s.y).toBeLessThan(ARRIVE_IN.skim.over + 6);
      expect(s.speed).toBeGreaterThan(100);
    }
  });
});

describe('the strike’s spot', () => {
  it('is the aim itself where that is dry, not too steep, and its plough is dry', () => {
    expect(strikeSpot(hills, [0, -1000], 0)).toEqual({ x: 0, z: -1000 });
  });

  it('is never in the water, on a cliff, or where the plough runs into the sea', () => {
    const shore = (x, z) => (z < -1000 ? -40 : 10); // (dry south of z −1000, the sea north of it)
    const s = strikeSpot(shore, [0, -1000], 0, { water: WATER });
    expect(shore(s.x, s.z)).toBe(10);
    expect(s.z - PLOUGH).toBeGreaterThanOrEqual(-1000);
    const cliff = (x) => x * 2; // (too steep everywhere)
    expect(strikeSpot(cliff, [0, 0], 0)).toBeNull();
  });
});

describe('the smooth path on its own', () => {
  it('can be flown down to skim and up again', () => {
    const p = smoothPath(LANDING, sea, seedOf(SPEC, [0, 0]), { water: WATER, low: true });
    expect(p.T).toBeGreaterThan(ARRIVE_IN.skim.T1);
  });
});

describe('what a crash clears of clutter', () => {
  // (a point's distance to a capsule)
  const inside = (x, z, { a, b = a, r }) => {
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const l = dx * dx + dz * dz;
    const k = l ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l)) : 0;
    return Math.hypot(x - a[0] - dx * k, z - a[1] - dz * k) <= r;
  };
  const crash = arrivalOf({ outcome: 'crash', landing: LANDING, spec: SPEC, groundAt: hills });

  it('covers the hull’s width along the plough, strike to rest, and round the wreck', () => {
    const shapes = clearingOf(crash);
    expect(shapes.length).toBeGreaterThan(2);
    const covered = (x, z) => shapes.some((s) => inside(x, z, s));
    expect(covered(crash.hit[0], crash.hit[1])).toBe(true);
    for (const p of crash.landing.scarOf(crash.plan)) expect(covered(p.at[0], p.at[2])).toBe(true);
    const rest = crash.plan.rest.at;
    // (the hull's own reach round its rest, every way)
    for (let k = 0; k < 16; k++) {
      const w = (k / 16) * Math.PI * 2;
      expect(covered(rest[0] + Math.cos(w) * crash.landing.LONG, rest[2] + Math.sin(w) * crash.landing.LONG)).toBe(true);
    }
    // (and no more than that: a capsule no wider than the hull's half-width and a margin)
    for (const s of shapes.slice(0, -1)) expect(s.r).toBe(crash.landing.SPAN + CLEARING.plough);
    expect(shapes.at(-1).r).toBe(crash.landing.LONG + CLEARING.rest);
    expect(covered(rest[0] + crash.landing.LONG + CLEARING.rest + 30, rest[2])).toBe(false);
  });

  it('clears nothing for a smooth arrival or a skim, and is the same for the same crash', () => {
    expect(clearingOf(arrivalOf({ outcome: 'smooth', landing: LANDING, spec: SPEC, groundAt: hills }))).toEqual([]);
    expect(clearingOf(arrivalOf({ outcome: 'crash', landing: LANDING, spec: SPEC, groundAt: sea, water: WATER }))).toEqual([]);
    expect(clearingOf(null)).toEqual([]);
    expect(clearingOf(crash)).toEqual(clearingOf(arrivalOf({ outcome: 'crash', landing: LANDING, spec: SPEC, groundAt: hills })));
  });
});

