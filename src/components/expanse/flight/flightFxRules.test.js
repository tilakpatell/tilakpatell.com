import { describe, expect, it } from 'vitest';
import { BURST, DUST, VAPOUR, burstOf, vapourRate, dustColourOf, dustRate, lensKick, puffAlpha, shakeOf, streakLook } from './flightFxRules';
import { SHIP } from './flightRules';

describe('the air’s streaks', () => {
  it('are not there slow, show at cruise and are brightest and longest on the burn', () => {
    expect(streakLook(0).opacity).toBe(0);
    expect(streakLook(140).opacity).toBe(0);
    const cruise = streakLook(SHIP.speedMax);
    const burn = streakLook(SHIP.burn);
    expect(cruise.opacity).toBeGreaterThan(0);
    expect(burn.opacity).toBeGreaterThan(cruise.opacity);
    expect(burn.length).toBeGreaterThan(cruise.length);
    expect(burn.opacity).toBeLessThanOrEqual(1);
  });
});

describe('the wash’s dust', () => {
  it('rises only within reach of the ground, more the lower', () => {
    expect(dustRate({ alt: DUST.reach + 1, speed: 0, phase: 'fly' })).toBe(0);
    expect(dustRate({ alt: NaN, speed: 0, phase: 'fly' })).toBe(0);
    expect(dustRate({ alt: 5, speed: 0, phase: 'fly' })).toBeGreaterThan(dustRate({ alt: 30, speed: 0, phase: 'fly' }));
  });

  it('is thickest under hovering jets, and none from a parked ship or one walked from', () => {
    expect(dustRate({ alt: 5, speed: 0, phase: 'fly' })).toBeGreaterThan(dustRate({ alt: 5, speed: 300, phase: 'fly' }));
    expect(dustRate({ alt: 5, speed: 300, phase: 'fly' })).toBeGreaterThan(0);
    expect(dustRate({ alt: 3, speed: 0, phase: 'land' })).toBeGreaterThan(0);
    expect(dustRate({ alt: 2.5, speed: 0, phase: 'down' })).toBe(0);
    expect(dustRate({ alt: 2.5, speed: 0, phase: 'walk' })).toBe(0);
  });

  it('is the ground’s colour, lighter; spray over water', () => {
    expect(dustColourOf({ ground: { palette: { low: '#000000' } } }, false)).toBe('#74716b');
    expect(dustColourOf({ palette: { low: '#000000' } }, false)).toBe('#74716b');
    expect(dustColourOf({}, false)).toMatch(/^#[0-9a-f]{6}$/);
    expect(dustColourOf({ palette: { low: '#000000' } }, true)).toBe('#e6f1fb');
  });
});

describe('the lens and the tremble', () => {
  it('widen with the speed, most on the burn, and never shake short of it', () => {
    expect(lensKick(0)).toBe(0);
    expect(lensKick(SHIP.speedMax)).toBeCloseTo(4, 9);
    expect(lensKick(SHIP.burn)).toBeCloseTo(13, 9);
    expect(shakeOf(SHIP.speedMax)).toBe(0);
    expect(shakeOf(SHIP.burn)).toBeGreaterThan(0);
  });
});

describe('a mote’s shape', () => {
  it('is round and soft: full in the middle, nothing at or past its edge', () => {
    expect(puffAlpha(0.5, 0.5)).toBe(1);
    expect(puffAlpha(0, 0.5)).toBe(0);
    expect(puffAlpha(0, 0)).toBe(0);
    expect(puffAlpha(0.5, 0.75)).toBeCloseTo(0.25, 9);
  });
});

describe('setting down and coming down', () => {
  it('throws its ring of dust once, the frame the ship is down', () => {
    expect(burstOf('land', 'down')).toBe(BURST.count);
    expect(burstOf('down', 'down')).toBe(0);
    expect(burstOf('fly', 'land')).toBe(0);
    expect(burstOf('arrive', 'down')).toBe(0);
  });

  it('tears cloud off the hull only arriving, by the planet’s deck and the speed', () => {
    expect(vapourRate({ phase: 'arrive', speed: SHIP.speedMax, deck: 1 })).toBe(VAPOUR.rate);
    expect(vapourRate({ phase: 'arrive', speed: SHIP.speedMax, deck: 0.5 })).toBeCloseTo(VAPOUR.rate / 2);
    expect(vapourRate({ phase: 'arrive', speed: SHIP.speedMax, deck: 0 })).toBe(0);
    expect(vapourRate({ phase: 'arrive', speed: 0, deck: 1 })).toBe(0);
    expect(vapourRate({ phase: 'fly', speed: SHIP.speedMax, deck: 1 })).toBe(0);
    expect(vapourRate({ phase: 'arrive', speed: SHIP.speedMax })).toBe(0);
  });
});
