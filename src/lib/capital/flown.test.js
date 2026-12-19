import { afterEach, describe, expect, it } from 'vitest';
import { flown, release } from './flown';
import { createShip } from './orders';

afterEach(() => release('destroyer'));

describe('the one ship of a flown hull', () => {
  it('is the same holder wherever it is asked for, at the hull’s true length', () => {
    const a = flown('destroyer');
    expect(flown('destroyer')).toBe(a);
    expect(a.ship().helm).toEqual(createShip({ length: 1600 }).helm);
  });

  it('takes the player’s and the officer’s orders through one function, onto one ship', () => {
    const h = flown('destroyer');
    expect(h.give({ type: 'course', by: 'player', station: 'command', yaw: 1, pitch: 0, throttle: 1 }, 0)).toEqual({ ok: true, why: null });
    expect(flown('destroyer').ship().course.yaw).toBe(1);
    expect(h.give({ type: 'course', by: 'officer', yaw: -1, pitch: 0, throttle: 0.5 }, 1).ok).toBe(true);
    expect(h.ship().course).toEqual({ yaw: -1, pitch: 0, throttle: 0.5, strafe: 0, hover: 0 });
    expect(h.ship().last).toEqual({ type: 'course', by: 'officer' });
  });

  it('leaves the ship as it was on a refusal, and says why', () => {
    const h = flown('destroyer');
    const before = h.ship();
    expect(h.give({ type: 'course', by: 'player', station: 'gunnery', yaw: 1 }, 0)).toEqual({ ok: false, why: 'station' });
    expect(h.ship()).toBe(before);
  });

  it('tells its listeners of every order, accepted or not', () => {
    const h = flown('destroyer');
    const heard = [];
    const off = h.subscribe((e) => heard.push([e.order.type, e.ok, e.why]));
    h.give({ type: 'launch', by: 'player', station: 'command' }, 0);
    h.give({ type: 'launch', by: 'player', station: 'hangar' }, 0);
    off();
    h.give({ type: 'target', by: 'officer', id: 'x' }, 0);
    expect(heard).toEqual([['launch', false, 'station'], ['launch', true, null]]);
  });

  it('steps and is hurt as the ship is', () => {
    const h = flown('destroyer');
    h.give({ type: 'course', by: 'officer', yaw: 0, pitch: 0, throttle: 1 }, 0);
    expect(h.step(1, 1).motion.speed).toBeGreaterThan(0);
    expect(h.hurt('engines', 100).systems.engines.out).toBe(true);
  });
});

describe('the end of the one ship’s engagement', () => {
  it('is the ship’s wherever it is read, and refuses through the same give', () => {
    const h = flown('destroyer');
    h.end({ how: 'lost', why: 'sections', t: 3 });
    expect(flown('destroyer').ship().end).toEqual({ how: 'lost', why: 'sections', t: 3 });
    expect(h.give({ type: 'course', by: 'officer', yaw: 1 }, 4)).toEqual({ ok: false, why: 'lost' });
  });
});

describe('a new engagement for the one ship', () => {
  it('takes the end off a ship that won, leaving her damage and section wear as they are', () => {
    const h = flown('destroyer');
    h.hurt('sensors', 30);
    h.sectionHealth.hurt('section-aft', 0.2);
    h.end({ how: 'won', why: 'struck', t: 3 });
    h.begin();
    expect(h.ship().end).toBe(null);
    expect(h.ship().crews).toBeUndefined();
    expect(h.ship().systems.sensors.health).toBe(70);
    expect(h.sectionHealth.health('section-aft')).toBeCloseTo(0.8, 9);
    expect(h.give({ type: 'course', by: 'officer', yaw: 1 }, 4).ok).toBe(true);
  });

  it('gives a fresh ship and fresh hull sections for one that was lost', () => {
    const h = flown('destroyer');
    h.hurt('sensors', 30);
    h.sectionHealth.hurt('section-aft', 1);
    expect(h.sectionHealth.broken()).toEqual(['section-aft']);
    h.end({ how: 'lost', why: 'sections', t: 3 });
    h.begin();
    expect(h.ship().end).toBe(null);
    expect(h.ship().systems.sensors.health).toBe(100);
    expect(h.sectionHealth.health('section-aft')).toBe(1);
    expect(h.sectionHealth.broken()).toEqual([]);
  });
});
