import { describe, expect, it } from 'vitest';
import { ATTACKS } from './attacks';
import { KINDS } from './batteries';
import { BAY } from './hangar';
import { helmFor } from './helm';
import { STATION_OF, createShip, damage, order, stepShip } from './orders';

const MOUTH = { at: [0, -40, 0], axis: [0, -1, 0], width: 80, height: 30 };
const IN = { at: [0, -240, 0], velocity: [0, 30, 0] };
const heavyStarboard = (ship) => Object.values(ship.batteries).find((b) => b.kind === 'heavy' && b.at[0] > 0).id;

describe('a ship made flown', () => {
  it('has the flown helm, and a ship not flown has the true one', () => {
    expect(createShip({ length: 1600 }).helm).toEqual(helmFor({ length: 1600 }));
    expect(createShip({ length: 1600, flown: true }).helm).toEqual(helmFor({ length: 1600, flown: true }));
  });
});

describe('orders to a capital ship', () => {
  it('take the same effect whether the player or the officer gives them', () => {
    const ship = createShip({ length: 1600 });
    const byPlayer = order(ship, { type: 'course', by: 'player', station: 'command', yaw: 0.5, pitch: 0, throttle: 1 }, 0);
    const byOfficer = order(ship, { type: 'course', by: 'officer', yaw: 0.5, pitch: 0, throttle: 1 }, 0);
    expect(byPlayer.ok && byOfficer.ok).toBe(true);
    expect(byPlayer.ship.course).toEqual(byOfficer.ship.course);
    expect(byPlayer.ship.last).toEqual({ type: 'course', by: 'player' });
    expect(byOfficer.ship.last).toEqual({ type: 'course', by: 'officer' });
  });

  it('come from the player only at the order’s own station', () => {
    const ship = createShip({ length: 1600 });
    expect(order(ship, { type: 'course', by: 'player', station: 'gunnery', yaw: 1 }, 0)).toMatchObject({ ok: false, why: 'station' });
    expect(order(ship, { type: 'launch', by: 'player', station: 'command' }, 0)).toMatchObject({ ok: false, why: 'station' });
    expect(order(ship, { type: 'launch', by: 'player', station: STATION_OF.launch }, 0).ok).toBe(true);
    expect(order(ship, { type: 'warp', by: 'officer' }, 0)).toMatchObject({ ok: false, why: 'type' });
  });

  it('leave the ship to the officer while the player flies the fighter, and take the player back in', () => {
    let ship = order(createShip({ length: 1600 }), { type: 'launch', by: 'player', station: 'hangar' }, 0).ship;
    expect(order(ship, { type: 'course', by: 'player', station: 'command', yaw: 1 }, 1)).toMatchObject({ ok: false, why: 'away' });
    const officer = order(ship, { type: 'course', by: 'officer', yaw: -1, throttle: 0.5 }, 1);
    expect(officer.ok).toBe(true);
    ship = stepShip(officer.ship, 0.1, BAY.launch);
    expect(ship.bay.phase).toBe('flying');
    const back = order(ship, { type: 'land', by: 'player', mouth: MOUTH, fighter: IN }, 100);
    expect(back.ok).toBe(true);
    ship = stepShip(back.ship, 0.1, 100 + BAY.land);
    expect(ship.bay.phase).toBe('docked');
    expect(order(ship, { type: 'course', by: 'player', station: 'command', yaw: 1 }, 200).ok).toBe(true);
  });

  it('pass the hangar’s and the batteries’ own refusals back', () => {
    const ship = createShip({ length: 1600 });
    expect(order(ship, { type: 'launch', by: 'officer' }, 0, { hangar: false })).toMatchObject({ ok: false, why: 'hangar' });
    const gun = heavyStarboard(ship);
    expect(order(ship, { type: 'fire', by: 'officer', battery: gun, target: { dir: [-1, 0, 0], small: false } }, 0)).toMatchObject({ ok: false, why: 'arc' });
    const shot = order(ship, { type: 'fire', by: 'player', station: 'gunnery', battery: gun, target: { dir: [1, 0, 0], small: false } }, 0);
    expect(shot.ok).toBe(true);
    expect(order(shot.ship, { type: 'fire', by: 'officer', battery: gun, target: { dir: [1, 0, 0], small: false } }, 1)).toMatchObject({ ok: false, why: 'reload' });
    expect(order(ship, { type: 'fire', by: 'officer', battery: 'nowhere' }, 0)).toMatchObject({ ok: false, why: 'battery' });
  });

  it('steer the helm toward the course and cool the guns as the ship is stepped', () => {
    let ship = order(createShip({ length: 1600 }), { type: 'course', by: 'officer', yaw: 1, throttle: 1 }, 0).ship;
    const gun = heavyStarboard(ship);
    ship = order(ship, { type: 'fire', by: 'officer', battery: gun, target: { dir: [1, 0, 0], small: false } }, 0).ship;
    expect(ship.batteries[gun].heat).toBe(KINDS.heavy.heat);
    for (let t = 0; t < 30; t += 0.1) ship = stepShip(ship, 0.1, t);
    expect(ship.motion.yawRate).toBeCloseTo(ship.helm.turnMax, 6);
    expect(ship.motion.speed).toBeGreaterThan(0);
    expect(ship.motion.speed).toBeLessThan(ship.helm.speedMax);
    expect(ship.batteries[gun].heat).toBe(0);
    // clamped to what the helm can take
    expect(order(ship, { type: 'course', by: 'officer', yaw: 9, pitch: -9, throttle: 4, strafe: 3, hover: -5 }, 30).ship.course).toEqual({ yaw: 1, pitch: -1, throttle: 1, strafe: 1, hover: -1 });
    expect(createShip({ length: 1600 }).motion).toEqual({ yawRate: 0, pitchRate: 0, speed: 0, strafeSpeed: 0, hoverSpeed: 0 });
  });

  it('lay every battery and attack on one target, set or cleared by either', () => {
    const ship = order(createShip({ length: 1600 }), { type: 'target', by: 'player', station: 'command', id: 'cruiser-2' }, 0).ship;
    expect(ship.target).toBe('cruiser-2');
    expect(order(ship, { type: 'target', by: 'officer', id: null }, 1).ship.target).toBeNull();
  });

  it('ready a capital attack from command on the ship’s target, its cooldown and its systems the attack’s own', () => {
    let ship = order(createShip({ length: 1600 }), { type: 'target', by: 'officer', id: 'cruiser-3' }, 0).ship;
    const facts = { side: 'starboard', inArc: { starboard: 3, port: 0 } };
    expect(order(ship, { type: 'attack', by: 'player', station: 'gunnery', id: 'broadside', facts }, 0)).toMatchObject({ ok: false, why: 'station' });
    const fired = order(ship, { type: 'attack', by: 'player', station: 'command', id: 'broadside', facts }, 10);
    expect(fired.ok).toBe(true);
    ship = fired.ship;
    expect(ship.active.broadside).toBe(10 + ATTACKS.broadside.lasts);
    expect(order(ship, { type: 'attack', by: 'officer', id: 'broadside', facts }, 20)).toMatchObject({ ok: false, why: 'cooldown' });
    // its time up, it is off the active list; its cooldown still holds
    ship = stepShip(ship, 0.1, 10 + ATTACKS.broadside.lasts);
    expect(ship.active).toEqual({});
    // a system it needs, gone
    const effects = { shields: true, bridge: false, turn: 1, thrust: 1, launches: true, sensors: 1, tractor: false, batteries: [] };
    expect(order(ship, { type: 'attack', by: 'officer', id: 'tractor' }, 30, { effects })).toMatchObject({ ok: false, why: 'tractor' });
    expect(order(ship, { type: 'launch', by: 'officer' }, 30, { effects: { ...effects, launches: false } })).toMatchObject({ ok: false, why: 'hangar' });
    expect(order(ship, { type: 'attack', by: 'officer', id: 'orbitalStrike', facts: { holding: false, ground: 'site-2' } }, 30)).toMatchObject({ ok: false, why: 'hover' });
  });

  it('lose what a knocked-out system gave, and get it back as the crew repair it', () => {
    let ship = createShip({ length: 1600 });
    const gun = heavyStarboard(ship);
    // the hangar out: no launch
    ship = damage(ship, 'hangar', 100);
    expect(order(ship, { type: 'launch', by: 'officer' }, 0)).toMatchObject({ ok: false, why: 'hangar' });
    // the bridge out: no broadside, no tractor
    ship = order(ship, { type: 'target', by: 'officer', id: 'cruiser-4' }, 0).ship;
    const facts = { side: 'starboard', inArc: { starboard: 3, port: 0 } };
    expect(order(damage(ship, 'bridge', 100), { type: 'attack', by: 'officer', id: 'broadside', facts }, 0)).toMatchObject({ ok: false, why: 'bridge' });
    // the battery out: it does not fire
    expect(order(damage(ship, `battery:${gun}`, 999), { type: 'fire', by: 'officer', battery: gun, target: { dir: [1, 0, 0], small: false } }, 0)).toMatchObject({ ok: false, why: 'out' });
    // the engines half gone: the helm turns slower
    const slow = damage(order(ship, { type: 'course', by: 'officer', yaw: 1 }, 0).ship, 'engines', 50);
    let s = slow;
    for (let t = 0; t < 30; t += 0.1) s = stepShip(s, 0.1, t, { crews: 0 });
    expect(s.motion.yawRate).toBeLessThan(slow.helm.turnMax * 0.7);
    // the crews bring the hangar back past its line, and it launches again
    for (let t = 0; t < 60; t += 0.5) ship = stepShip(ship, 0.5, t, { crews: 6 });
    expect(order(ship, { type: 'launch', by: 'officer' }, 60).ok).toBe(true);
  });

  it('lays the batteries on one part of the target when the order names it, and on the whole ship when not', () => {
    let ship = createShip({ length: 1600 });
    expect(ship.targetPart).toBeNull();
    ship = order(ship, { type: 'target', by: 'officer', id: 'cruiser', part: 'engines' }, 0).ship;
    expect([ship.target, ship.targetPart]).toEqual(['cruiser', 'engines']);
    ship = order(ship, { type: 'target', by: 'officer', id: 'cruiser' }, 1).ship;
    expect(ship.targetPart).toBeNull();
    ship = order(order(ship, { type: 'target', by: 'officer', id: 'cruiser', part: 'bridge' }, 2).ship, { type: 'target', by: 'officer', id: null, part: 'bridge' }, 3).ship;
    expect([ship.target, ship.targetPart]).toEqual([null, null]);
  });
});

describe('the last order’s time', () => {
  it('is kept beside the last order, when it was given', () => {
    const ship = order(createShip({ length: 1600 }), { type: 'course', by: 'officer', yaw: 1 }, 12).ship;
    expect(ship.lastAt).toBe(12);
    expect(createShip({ length: 1600 }).lastAt).toBe(null);
  });
});

describe('a ship whose engagement has ended', () => {
  it('takes no order but a launch once lost, and that only while she can be left', async () => {
    const { ENGAGE } = await import('./outcome');
    const { endShip } = await import('./orders');
    const ship = endShip(createShip({ length: 1600 }), { how: 'lost', why: 'sections', t: 10 });
    expect(ship.end).toEqual({ how: 'lost', why: 'sections', t: 10 });
    expect(order(ship, { type: 'course', by: 'officer', yaw: 1 }, 11)).toMatchObject({ ok: false, why: 'lost' });
    expect(order(ship, { type: 'target', by: 'officer', id: 'a' }, 11)).toMatchObject({ ok: false, why: 'lost' });
    expect(order(ship, { type: 'launch', by: 'player', station: 'hangar' }, 11).ok).toBe(true);
    expect(order(ship, { type: 'launch', by: 'player', station: 'hangar' }, 10 + ENGAGE.abandon)).toMatchObject({ ok: false, why: 'lost' });
  });

  it('drifts once lost: no helm, no repairs', async () => {
    const { endShip } = await import('./orders');
    let ship = order(createShip({ length: 1600 }), { type: 'course', by: 'officer', yaw: 1, pitch: 0, throttle: 1 }, 0).ship;
    for (let i = 0; i < 50; i++) ship = stepShip(ship, 0.1, i * 0.1);
    ship = damage(ship, 'sensors', 40);
    ship = endShip(ship, { how: 'lost', why: 'systems', t: 5 });
    const before = ship.motion;
    const after = stepShip(ship, 1, 6);
    expect(after.motion).toEqual(before);
    expect(after.systems.sensors.health).toBe(60);
  });

  it('holds its fire once won, and repairs with the crews the end gives', async () => {
    const { endShip } = await import('./orders');
    let ship = damage(damage(createShip({ length: 1600 }), 'sensors', 40), 'engines', 40);
    ship = endShip(ship, { how: 'won', why: 'struck', t: 0 });
    expect(ship.crews).toBe(4);
    expect(order(ship, { type: 'fire', by: 'officer', battery: heavyStarboard(ship) }, 1)).toMatchObject({ ok: false, why: 'ended' });
    expect(order(ship, { type: 'course', by: 'officer', yaw: 1 }, 1).ok).toBe(true);
    const r = stepShip(ship, 1, 1, { crews: 1 });
    expect(r.systems.engines.health).toBeGreaterThan(60);
    expect(r.systems.sensors.health).toBeGreaterThan(60);
  });

  it('ends once', async () => {
    const { endShip } = await import('./orders');
    const a = endShip(createShip({ length: 1600 }), { how: 'won', why: 'struck', t: 1 });
    expect(endShip(a, { how: 'lost', why: 'systems', t: 2 }).end).toEqual({ how: 'won', why: 'struck', t: 1 });
  });
});
