import { describe, expect, it } from 'vitest';
import { toShip } from '../../cockpit/rig';
import { MOUNTS, dirOf } from '../../../lib/flight/turret';
import { BACK, TURRET_WEAPON, ZOOM, gunnerLine, kitChanged, leadOf, mountAt, pickTarget, pilotLine, roleOf, seatOf, shipFrom, toWorld, zoomed } from './rideRules';
import { pairOf } from './pairs';
import { WEAPONS } from '../../../lib/arms/ship';

const seat = (role, kind = 'cruiser') => ({ role, n: 7, pilot: { id: 'a', name: 'Alpha' }, gunner: { id: 'b', name: 'Bravo' }, kind, jump: false, aim: null, pair: pairOf(kind) });

describe('the seat, from the pack', () => {
  it('reads the crew pack’s seat from the link’s snapshot', () => {
    const s = seat('gunner');
    expect(seatOf([{ id: 'hunt', view: {} }, { id: 'crew', view: { seat: s } }])).toBe(s);
    expect(seatOf([{ id: 'crew', view: { seat: null } }])).toBeNull();
    expect(seatOf(null)).toBeNull();
  });
  it('knows a gunner from a pilot, and nothing else', () => {
    expect(roleOf(seat('gunner'))).toBe('gunner');
    expect(roleOf(seat('pilot'))).toBe('pilot');
    expect(roleOf({ role: 'cook' })).toBeNull();
    expect(roleOf(null)).toBeNull();
  });
  it('says who you are and whose guns', () => {
    expect(gunnerLine(seat('gunner', 'cruiser'))).toBe('You’re Morty, on Rick’s guns');
    expect(gunnerLine(seat('gunner', 'falcon'))).toBe('You’re Chewie, on Han’s guns');
    expect(pilotLine(seat('pilot', 'rv'))).toBe('Gunner: Jesse');
    expect(BACK).toMatch(/own ship/);
  });
});

describe('the ship’s frame', () => {
  it('turns a way in the ship into the map and back again (rig.js’s toShip)', () => {
    for (const ship of [{ heading: 0, pitch: 0, bank: 0 }, { heading: 2.1, pitch: -0.4, bank: 0.9 }, { heading: -1, pitch: 1.2, bank: -2 }]) {
      const v = [0.2, -0.5, 0.8];
      const back = toShip(toWorld(v, ship), ship);
      back.forEach((x, i) => expect(x).toBeCloseTo(v[i], 9));
    }
  });
  it('puts the nose where the ship points', () => {
    const ship = { heading: 0.8, pitch: 0.3, bank: 0.5 };
    const nose = toWorld([0, 0, -1], ship);
    const want = [-Math.sin(0.8) * Math.cos(0.3), Math.sin(0.3), -Math.cos(0.8) * Math.cos(0.3)];
    nose.forEach((x, i) => expect(x).toBeCloseTo(want[i], 9));
  });
  it('puts the muzzle on the mount, out along the aim', () => {
    const ship = { x: 10, y: 2, z: -5, heading: 0, pitch: 0, bank: 0 };
    const m = MOUNTS.falcon;
    const at = mountAt(ship, m, dirOf({ y: 0, p: 0 }), 0.1);
    expect(at[0]).toBeCloseTo(10 + m.at[0], 9);
    expect(at[1]).toBeCloseTo(2 + m.at[1], 9);
    expect(at[2]).toBeCloseTo(-5 + m.at[2] - 0.1, 9);
  });
  it('takes the ship’s place from a ridden pose, and none of its turn', () => {
    const ship = { x: 0, rate: 3, lean: 1, tipRate: 2, hold: 'kept' };
    shipFrom({ x: 1, y: 2, z: 3, heading: 0.5, pitch: 0.1, bank: 0.2, speed: 40, vy: 1 }, ship);
    expect(ship).toMatchObject({ x: 1, y: 2, z: 3, heading: 0.5, speed: 40, vy: 1, rate: 0, lean: 0, tipRate: 0, hold: 'kept' });
  });
});

describe('the guns’ target', () => {
  const t = (id, x, y, z) => ({ id, at: { x, y, z }, vel: { x: 0, y: 0, z: 0 } });
  it('takes the one nearest the sight, within its cone and reach', () => {
    const targets = [t('wide', 20, 0, -20), t('near', 1, 0, -30), t('far', 0, 0, -500), t('behind', 0, 0, 30)];
    expect(pickTarget(targets, [0, 0, 0], [0, 0, -1])?.id).toBe('near');
    expect(pickTarget([t('behind', 0, 0, 30)], [0, 0, 0], [0, 0, -1])).toBeNull();
  });
  it('leads one crossing the sight', () => {
    const target = { at: { x: 0, y: 0, z: -30 }, vel: { x: 10, y: 0, z: 0 } };
    const lead = leadOf([0, 0, 0], 60, target);
    expect(lead.x).toBeGreaterThan(0);
    expect(Math.hypot(lead.x, lead.y, lead.z)).toBeCloseTo(60 * lead.t, 6);
    expect(leadOf([0, 0, 0], 60, null)).toBeNull();
  });
});

describe('the rest', () => {
  it('fires each turret’s weapon from the arsenal, never a new one', () => {
    for (const kind of Object.keys(MOUNTS)) expect(WEAPONS[TURRET_WEAPON[kind]], kind).toBeTruthy();
  });
  it('tells the pack its kit only as it changes', () => {
    const a = { flying: true, kind: 'rv', jump: false };
    expect(kitChanged(null, a)).toBe(true);
    expect(kitChanged(a, { ...a })).toBe(false);
    expect(kitChanged(a, { ...a, jump: true })).toBe(true);
  });
  it('narrows the lens as the sight is held, by ZOOM at most', () => {
    expect(zoomed(90, 0)).toBe(90);
    expect(zoomed(90, 1)).toBeCloseTo(90 / ZOOM, 9);
    expect(zoomed(90, 3)).toBeCloseTo(90 / ZOOM, 9);
  });
});
