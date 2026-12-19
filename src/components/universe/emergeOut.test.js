import { describe, expect, it } from 'vitest';
import { EMERGE_LENGTH, EMERGE_SHOT, emergeAt, shipOut } from '../../lib/emergeShot';
import { EMERGE_AT, EMERGE_OUT, createEmergeOut, emergeStart, gateFlash, shipAlong } from './emergeOut';
import { PLANETS, SHIP, goalAt, noseOf, orbiting, parkAt, spawn, step } from './ship';
import { freshPull, pullStep } from './pull';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (v) => Math.hypot(v[0], v[1], v[2]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (v) => v.map((x) => x / len(v));
const at = (s) => [s.x, s.y, s.z];

describe('where a crossing home comes out', () => {
  it('comes out of the gate home at the gate, and of Rick’s portal at the Rick and Morty planet', () => {
    expect(EMERGE_AT).toEqual({ gatehome: 'starwars', rifthome: 'rickmorty' });
    expect(emergeStart('gate')).toBeNull(); // (going in: the galaxy’s to come out of)
    expect(emergeStart('rift')).toBeNull();
    expect(emergeStart('nowhere')).toBeNull();
  });

  it('puts the ship just outside the gate’s solid, on its front, level with its eye, nose out', () => {
    const g = goalAt('starwars');
    const { place, ship, portal } = emergeStart('gatehome');
    expect(place).toBe('starwars');
    expect(portal).toBeNull(); // (the gate is its own portal)
    expect(len(sub(at(ship), g.at))).toBeCloseTo(g.r + SHIP.radius + EMERGE_OUT.clear, 6);
    expect(ship.y).toBe(g.at[1]);
    // (its front faces home, the map’s middle, where its visitors come from: gateway.js’s `face`)
    const front = unit([-g.at[0], 0, -g.at[2]]);
    expect(dot(unit(sub(at(ship), g.at)), front)).toBeCloseTo(1, 9);
    expect(dot(noseOf({ ...ship, pitch: 0, bank: 0 }), front)).toBeCloseTo(1, 9);
    // (out of its mouth, not parked off it facing it as before)
    const old = parkAt('starwars');
    expect(dot(noseOf({ ...old, pitch: 0, bank: 0 }), front)).toBeLessThan(0);
  });

  it('is safe there: no bump, no crash (the gate’s way back in), and the beam leaves it be', () => {
    const ship = spawn(null, emergeStart('gatehome').ship);
    // held still, then flown on out at its cruise
    for (const throttle of [0, 1]) {
      let s = ship;
      for (let i = 0; i < 60; i++) {
        const r = step(s, { throttle, turn: 0, climb: 0, roll: 0, boost: false }, 1 / 60);
        expect(r.events.filter((e) => e.type === 'crash' || e.type === 'bump')).toEqual([]);
        s = r.ship;
      }
      expect(len(sub(at(s), goalAt('starwars').at))).toBeGreaterThanOrEqual(len(sub(at(ship), goalAt('starwars').at)) - 1e-6);
    }
    // (put down in the beam’s reach without flying in: spared, pull.js)
    const r = pullStep(freshPull(), { ...ship, speed: SHIP.cruise }, { dt: 1 / 60, now: 0 });
    expect(r.events).toEqual([]);
    expect(r.st.spared).toContain('starwars');
    // (and at the gate: its card, as parked there was)
    expect(orbiting(ship, null)).toBe('starwars');
  });

  it('stands Rick’s portal where a ship parks at the planet, the ship just behind its goo, nose on the planet', () => {
    const park = parkAt('rickmorty');
    const p = PLANETS.find((o) => o.id === 'rickmorty');
    const { place, ship, portal } = emergeStart('rifthome');
    expect(place).toBe('rickmorty');
    expect(portal.at).toEqual([park.x, park.y, park.z]);
    const nose = noseOf({ ...ship, pitch: 0, bank: 0 });
    // (the planet straight ahead, once the camera is behind)
    expect(dot(nose, unit(sub(p.at, at(ship))))).toBeGreaterThan(0.999);
    // (`normal` is the way into it: against the way out)
    expect(dot(portal.normal, nose)).toBeCloseTo(-1, 9);
    // (its middle behind the goo by `inside`, its nose too: it’s 0.26 long)
    const behind = dot(sub(at(ship), portal.at), nose);
    expect(behind).toBeCloseTo(-EMERGE_OUT.inside, 9);
    expect(behind + 0.13).toBeLessThan(0);
    expect(orbiting(ship, null)).toBe('rickmorty');
    // (the Rift by the planet leaves it be: put down there, not flown in)
    const r = pullStep(freshPull(), { ...ship, speed: SHIP.cruise }, { dt: 1 / 60, now: 0 });
    expect(r.events).toEqual([]);
  });
});

describe('the gate’s flare as the ship comes out', () => {
  it('is at its height as it comes out, dies down smoothly and is gone by EMERGE_OUT.flare', () => {
    expect(gateFlash(0)).toBe(1);
    let last = 1;
    for (let s = 0.05; s <= EMERGE_OUT.flare; s += 0.05) {
      const k = gateFlash(s);
      expect(k).toBeLessThanOrEqual(last);
      expect(last - k).toBeLessThan(0.07); // (no step)
      last = k;
    }
    expect(gateFlash(EMERGE_OUT.flare)).toBe(0);
    expect(gateFlash(9)).toBe(0);
  });
});

describe('the ship coming out', () => {
  it('flies straight on along its nose at a rush, easing to its cruise', () => {
    const start = spawn(null, emergeStart('gatehome').ship);
    const n = noseOf(start);
    let s = start;
    let t = 0;
    const dt = 1 / 60;
    for (; t < EMERGE_LENGTH - 1e-9; t += dt) {
      const was = s;
      s = shipAlong(s, t + dt, dt);
      expect(s.speed).toBeCloseTo(shipOut(t + dt) * SHIP.cruise, 9);
      expect(dot(unit(sub(at(s), at(was))), n)).toBeCloseTo(1, 9);
      expect(s.heading).toBe(start.heading);
    }
    expect(s.speed).toBeCloseTo(SHIP.cruise, 9);
    // (out past its rush, about ten of its own lengths a second at the start: some ten units out by the end of the swing)
    const out = len(sub(at(s), at(start)));
    expect(out).toBeGreaterThan(SHIP.cruise * EMERGE_LENGTH);
    expect(out).toBeLessThan(EMERGE_SHOT.rush * SHIP.cruise * EMERGE_LENGTH);
  });

  it('is flown at its own cruise', () => {
    const s = shipAlong(spawn(null, emergeStart('gatehome').ship), 9, 1, 5);
    expect(s.speed).toBe(5);
  });
});

describe('the shot’s plan', () => {
  it('holds the ship in the mouth, the camera waiting ahead of it, till the way out begins', () => {
    const plan = createEmergeOut();
    expect(plan.begin('gatehome')).toBe(true);
    expect(plan.phase).toBe('held');
    expect(plan.on).toBe(true);
    plan.step(5);
    expect(plan.s).toBe(0);
    expect(plan.at).toEqual(emergeAt(0, { side: EMERGE_OUT.side.gatehome }));
    expect(plan.input.throttle).toBe(0);
    // (a key or the stick before the way out takes nothing: it can’t be seen yet)
    expect(plan.take()).toBe(false);
    expect(plan.on).toBe(true);
  });

  it('runs once out, the engines lit, and coasts cleanly after the chase view ends', () => {
    const plan = createEmergeOut();
    plan.begin('rifthome');
    plan.out();
    expect(plan.phase).toBe('out');
    expect(plan.coast).toBe(0);
    expect(plan.input.throttle).toBe(1);
    expect(plan.side).toBe(EMERGE_OUT.side.rifthome);
    // (fly() writes into what it’s given: a new one each time)
    expect(plan.input).not.toBe(plan.input);
    let last = null;
    for (let i = 0; i < 200 && plan.on; i++) {
      last = plan.at;
      plan.step(1 / 60);
    }
    expect(plan.on).toBe(false);
    expect(plan.phase).toBeNull();
    expect(plan.coast).toBeGreaterThan(0.9);
    for (let i = 0; i < 180; i++) plan.step(1 / 60);
    expect(plan.coast).toBe(0);
    expect(last.yaw).toBeCloseTo(0, 4);
    expect(last.dist).toBeCloseTo(1, 4);
    expect(last.look).toBeCloseTo(1, 4);
  });

  it('is cut short by the pilot in the swing', () => {
    const plan = createEmergeOut();
    plan.begin('gatehome');
    plan.out();
    plan.step(0.8);
    expect(plan.take()).toBe(true);
    expect(plan.on).toBe(false);
    expect(plan.take()).toBe(false);
  });

  it('takes nothing that isn’t a crossing home', () => {
    const plan = createEmergeOut();
    expect(plan.begin('gate')).toBe(false);
    expect(plan.on).toBe(false);
    plan.out();
    expect(plan.phase).toBeNull();
  });
});
