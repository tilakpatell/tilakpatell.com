import { describe, expect, it } from 'vitest';
import { createShip, damage, endShip, order } from './orders';
import { KINDS } from './batteries';
import { ATTACKS } from './attacks';
import { BAY } from './hangar';
import { STATES, read } from './reading';

const ship0 = () => createShip({ length: 1600 });
const pose = { at: [0, 0, 0], yaw: 0, pitch: 0 };
const foe = (over = {}) => ({ id: 'moncal-1', kind: 'moncal', small: false, at: [3000, 0, 0], velocity: [0, 0, 0], metres: 1200, hull: 300, hullMax: 600, shields: 0, shieldsMax: 360, guns: [[0, 0, 0]], gunHealth: [0], ...over });
const base = (over = {}) => ({ ship: ship0(), battle: { foes: [foe()], bolts: [], friends: [], time: 0 }, pose, now: 10, station: 'command', ...over });
const within = (s, list) => list.includes(s);

describe('what the UI reads of the ship', () => {
  it('gives the turn ordered beside the turn she is making, and the engines’ share', () => {
    let ship = order(ship0(), { type: 'course', by: 'officer', yaw: 0.5, pitch: 0, throttle: 1 }, 0).ship;
    ship = damage(ship, 'engines', 50);
    const r = read(base({ ship }));
    expect(r.ship.turn.ordered).toBeCloseTo(0.5 * ship.helm.turnMax);
    expect(r.ship.turn.making).toBe(0);
    expect(r.ship.turn.max).toBe(ship.helm.turnMax);
    expect(r.ship.engines).toBeGreaterThan(0);
    expect(r.ship.engines).toBeLessThan(1);
    expect(r.ship.speed).toEqual({ value: 0, max: ship.helm.speedMax });
  });

  it('gives the hull as one meter of its sections together, apart from the systems', () => {
    const hull = { health: (id) => ({ 'section-fore': 1, 'section-mid': 0.5, 'section-aft': 0 })[id], broken: () => ['section-aft'] };
    const r = read(base({ hull, sections: ['section-aft', 'section-mid', 'section-fore'], ship: damage(ship0(), 'sensors', 50) }));
    expect(r.ship.hull).toEqual({ value: 1.5, max: 3 });
    expect(read(base()).ship.hull).toEqual({ value: 0, max: 0 });
  });

  it('gives the throttle and the pitch ordered beside the turn ordered', () => {
    const ship = order(ship0(), { type: 'course', by: 'officer', yaw: -0.25, pitch: 0.5, throttle: 0.75 }, 0).ship;
    const r = read(base({ ship }));
    expect(r.ship.ordered).toEqual({ turn: -0.25 * ship.helm.turnMax, pitch: 0.5 * ship.helm.turnMax, throttle: 0.75 });
    expect(r.ship.turn.ordered).toBe(r.ship.ordered.turn);
  });

  it('gives the last order given: its type, who gave it and when', () => {
    expect(read(base()).ship.last).toBe(null);
    const ship = order(ship0(), { type: 'course', by: 'officer', yaw: 0, pitch: 0, throttle: 1 }, 7).ship;
    expect(read(base({ ship })).ship.last).toEqual({ type: 'course', by: 'officer', at: 7 });
  });

  it('gives each system as a meter and one state from its list', () => {
    const ship = damage(damage(ship0(), 'sensors', 30), 'hangar', 1000);
    const r = read(base({ ship }));
    const by = Object.fromEntries(r.ship.systems.map((s) => [s.id, s]));
    expect(by.sensors).toMatchObject({ value: 70, max: 100, state: 'hurt' });
    expect(by.hangar.state).toBe('out');
    expect(by.bridge.state).toBe('whole');
    for (const s of r.ship.systems) expect(within(s.state, STATES.system)).toBe(true);
  });

  it('gives each hull section its share and state, broken once broken', () => {
    const hull = { health: (id) => ({ 'section-fore': 1, 'section-mid': 0.4, 'section-aft': 0 })[id], broken: () => ['section-aft'] };
    const r = read(base({ hull, sections: ['section-aft', 'section-mid', 'section-fore'] }));
    expect(r.ship.sections).toEqual([
      { id: 'section-aft', value: 0, max: 1, state: 'broken' },
      { id: 'section-mid', value: 0.4, max: 1, state: 'hurt' },
      { id: 'section-fore', value: 1, max: 1, state: 'whole' },
    ]);
  });

  it('gives the alarm an end leaves, else the systems’ own', () => {
    expect(read(base()).ship.alarm).toBe('none');
    expect(read(base({ ship: damage(ship0(), 'shields', 1000) })).ship.alarm).toBe('red');
    const won = endShip(ship0(), { how: 'won', why: 'struck', t: 0 });
    expect(read(base({ ship: won, now: 1 })).ship.alarm).toBe('alert');
  });
});

describe('what is coming at her', () => {
  it('gives each heavy bolt laid on her with its seconds to impact, and who fired it', () => {
    const bolts = [{ kind: 'heavy', at: [0, 0, -1200], velocity: [0, 0, 600], by: 'foe', from: [0, 0, -1200], flown: 0 }];
    const r = read(base({ battle: { foes: [foe()], bolts, friends: [], time: 0 } }));
    expect(r.incoming.bolts).toHaveLength(1);
    expect(r.incoming.bolts[0].seconds).toBeCloseTo(2, 5);
    // (ahead of her: the bow is −z)
    expect(r.incoming.bolts[0].bearing).toBeCloseTo(0, 5);
  });

  it('leaves out her own bolts and those that pass her by', () => {
    const bolts = [
      { kind: 'heavy', at: [0, 0, -1200], velocity: [0, 0, 600], by: 'ship', flown: 0 },
      { kind: 'heavy', at: [0, 0, -1200], velocity: [0, 0, -600], by: 'foe', flown: 0 },
    ];
    expect(read(base({ battle: { foes: [], bolts, friends: [], time: 0 } })).incoming.bolts).toEqual([]);
  });
});

describe('what the UI reads of the batteries and the targets', () => {
  it('gives each battery its meters, one state, the target’s angle off its arc and a bolt’s flight time', () => {
    const ship = { ...ship0(), target: 'moncal-1' };
    const r = read(base({ ship }));
    expect(r.batteries.length).toBe(Object.keys(ship.batteries).length);
    for (const b of r.batteries) {
      expect(within(b.state, STATES.battery)).toBe(true);
      expect(b.heat.max).toBe(KINDS[b.kind].heatMax);
    }
    const starboard = r.batteries.find((b) => b.kind === 'heavy' && b.at[0] > 0);
    const port = r.batteries.find((b) => b.kind === 'heavy' && b.at[0] < 0);
    // (the target lies on the starboard beam: inside the starboard guns' arc, outside the port's)
    expect(starboard.offArc).toBeLessThanOrEqual(0);
    expect(port.offArc).toBeGreaterThan(0);
    expect(starboard.flight).toBeCloseTo(Math.hypot(3000 - starboard.at[0], -starboard.at[1], -starboard.at[2]) / KINDS.heavy.speed, 1);
  });

  it('gives each target its true length, range, bearing, meters and its guns’ states', () => {
    const r = read(base());
    expect(r.targets).toHaveLength(1);
    const t = r.targets[0];
    expect(t).toMatchObject({ id: 'moncal-1', kind: 'moncal', metres: 1200, range: 3000, shields: { value: 0, max: 360 }, hull: { value: 300, max: 600 }, inArc: true });
    expect(t.bearing).toBeCloseTo(Math.PI / 2, 5);
    expect(t.guns).toEqual([{ index: 0, state: 'out' }]);
  });
});

describe('what the UI reads of the bay, the attacks, the engagement and the orders', () => {
  it('gives the bay’s counts and its fighter as a row, and the landing’s three tests as numbers', () => {
    const mouth = { at: [0, -40, 0], axis: [0, -1, 0], width: 80, height: 30 };
    const r = read(base({ mouth, fighter: { at: [0, -240, 0], velocity: [0, 30, 0] } }));
    expect(r.bay).toMatchObject({ complement: 1, ready: 1, out: 0 });
    expect(r.bay.rows).toEqual([{ id: 'own', state: 'docked', seconds: 0 }]);
    expect(r.bay.landing.speed).toEqual({ value: 30, max: BAY.slow });
    expect(r.bay.landing.angle.value).toBeCloseTo(0, 5);
    expect(r.bay.landing.angle.max).toBe(BAY.cone);
    expect(r.bay.landing.off.value).toBeCloseTo(0, 5);
  });

  it('gives each heavy attack ready or its seconds to wait, and its refusal’s code', () => {
    const r = read(base());
    expect(Object.keys(r.attacks).sort()).toEqual(Object.keys(ATTACKS).sort());
    expect(r.attacks.broadside).toMatchObject({ ready: false, wait: { value: 0, max: ATTACKS.broadside.cooldown }, why: 'target' });
    expect(r.attacks.squadrons).toMatchObject({ ready: true, why: null });
    const ship = order(ship0(), { type: 'attack', by: 'officer', id: 'squadrons' }, 10).ship;
    expect(read(base({ ship, now: 20 })).attacks.squadrons).toMatchObject({ ready: false, wait: { value: ATTACKS.squadrons.cooldown - 10, max: ATTACKS.squadrons.cooldown }, why: 'cooldown' });
  });

  it('gives the phase, the objective with the id it points at, and the end with its cause', () => {
    const quiet = read(base({ outcome: { phase: 'exchange', end: null } }));
    expect(quiet.engagement).toMatchObject({ phase: 'exchange', end: null, objective: { code: 'target', id: null } });
    const aimed = read(base({ ship: { ...ship0(), target: 'moncal-1' }, outcome: { phase: 'exchange', end: null } }));
    expect(aimed.engagement.objective).toEqual({ code: 'target', id: 'moncal-1' });
    const lost = endShip(ship0(), { how: 'lost', why: 'sections', t: 5 });
    const r = read(base({ ship: lost, now: 6, outcome: { phase: 'ended', end: lost.end } }));
    expect(r.engagement.end).toEqual({ how: 'lost', why: 'sections', t: 5 });
    expect(r.engagement.objective).toEqual({ code: 'abandon', id: 'hangar' });
  });

  it('gives the orders the held station may give now, each with its refusal’s code', () => {
    const r = read(base({ station: 'command' }));
    const by = Object.fromEntries(r.orders.map((o) => [o.type, o.why]));
    expect(by.course).toBe(null);
    expect(by.target).toBe(null);
    expect(Object.keys(by).sort()).toEqual(['attack', 'course', 'target']);
    const lost = endShip(ship0(), { how: 'lost', why: 'sections', t: 5 });
    expect(read(base({ ship: lost, station: 'command', now: 6 })).orders.every((o) => o.why === 'lost')).toBe(true);
    expect(read(base({ station: 'hangar' })).orders.map((o) => o.type).sort()).toEqual(['land', 'launch']);
  });

  it('excludes friendly by: fighter bolts from incoming threats', () => {
    const b = base();
    b.battle.bolts.push(
      { kind: 'fighter', by: 'fighter', at: [0, 0, -500], velocity: [0, 0, 300] },
      { kind: 'heavy', by: 'foe', at: [0, 0, -500], velocity: [0, 0, 300] },
    );
    const r = read(b);
    expect(r.incoming.bolts).toHaveLength(1);
    expect(r.incoming.bolts[0].by).toBe('foe');
  });

  it('changes nothing it reads', () => {
    const b = base({ ship: { ...ship0(), target: 'moncal-1' } });
    const before = JSON.stringify(b);
    read(b);
    read(b);
    expect(JSON.stringify(b)).toBe(before);
  });
});
