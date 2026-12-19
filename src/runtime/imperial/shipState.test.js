import { afterEach, describe, expect, it } from 'vitest';
import { createShip, damage } from '../../lib/capital/orders';
import { ALERT_AT, RED_AT, alarmOf, lampOf, readout, setShip, shipNow } from './shipState';

afterEach(() => setShip(null));

describe('the ship the decks read', () => {
  it('is a whole Destroyer of the decks’ own until the capital lane hands its ship in', () => {
    const own = shipNow();
    expect(own.helm).toBeTruthy();
    expect(alarmOf(own)).toBe('none');
    const theirs = createShip({ length: 1600 });
    setShip(theirs);
    expect(shipNow()).toBe(theirs);
    setShip(null);
    expect(shipNow()).toBe(own);
  });

  it('reads as the one reading: every system with its health and state, the batteries by their own kind’s heat', () => {
    const ship = damage(createShip({ length: 1600 }), 'engines', 50);
    const r = readout(ship);
    expect(r.ship.systems.find((s) => s.id === 'engines')).toMatchObject({ value: 50, max: 100, state: 'hurt' });
    expect(r.ship.shields).toEqual({ value: 100, max: 100 });
    expect(r.ship.hull.value).toBe(r.ship.hull.max);
    expect(r.ship.hull.max).toBeGreaterThan(0);
    expect(r.batteries.length).toBe(Object.keys(ship.batteries).length);
    expect(r.batteries.every((b) => b.heat.value === 0 && b.state === 'ready')).toBe(true);
    expect(r.bay).toMatchObject({ complement: 1, ready: 1, out: 0 });
    expect(r.bay.rows[0].state).toBe('docked');
  });

  it('reads nothing as a dark board, never a throw', () => {
    expect(readout(null).ship.systems.every((s) => s.value === 0 && s.state === 'out')).toBe(true);
    expect(alarmOf(null)).toBe('none');
  });
});

describe('the alarm', () => {
  const hurt = (id, amount) => damage(createShip({ length: 1600 }), id, amount);
  it('stands at none on a whole ship and at alert once a system is under its share', () => {
    expect(alarmOf(hurt('sensors', 100 * (1 - ALERT_AT) - 1))).toBe('none');
    expect(alarmOf(hurt('sensors', 100 * (1 - ALERT_AT) + 1))).toBe('alert');
  });
  it('goes red when the shields or the bridge are low, or any system is knocked out', () => {
    expect(alarmOf(hurt('shields', 100 * (1 - RED_AT) + 1))).toBe('red');
    expect(alarmOf(hurt('bridge', 100 * (1 - RED_AT) + 1))).toBe('red');
    expect(alarmOf(hurt('tractor', 100 * (1 - RED_AT) + 1))).toBe('alert');
    expect(alarmOf(hurt('tractor', 100))).toBe('red');
  });
});

describe('the lamps on an alarm', () => {
  it('are all white with no alarm, dimmer with red lamps lit on alert', () => {
    expect(lampOf('none')).toEqual({ white: 1, red: 0 });
    const alert = lampOf('alert');
    expect(alert.white).toBeLessThan(1);
    expect(alert.red).toBeGreaterThan(0);
  });
  it('drop the white and pulse the red once a second on red, never to dark', () => {
    const at = [0, 0.25, 0.5, 0.75, 1].map((t) => lampOf('red', t));
    expect(at.every((l) => l.white < lampOf('alert').white && l.white > 0.2)).toBe(true);
    expect(at[0].red).toBeCloseTo(1);
    expect(at[2].red).toBeCloseTo(0.55);
    expect(at[4].red).toBeCloseTo(at[0].red);
  });
});
