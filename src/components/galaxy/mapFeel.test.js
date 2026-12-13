import { describe, expect, it } from 'vitest';
import { HITSTOP, KNOCK_MASS, MAP_FEEL, atLeast, knockForce } from './mapFeel';
import { FLIGHT_FEEL } from '../universe/shared/rig';
import { createFeel } from '../../lib/three/feel';
import { createImpacts } from '../../lib/impact';

// (the stick's dead zone is the universe map's now, controls.js's stickInput: tested there)
describe('the shake', () => {
  it('is the universe map’s', () => {
    expect(MAP_FEEL).toBe(FLIGHT_FEEL);
    expect(MAP_FEEL).toMatchObject({ offset: 0.09, decay: 1.4, roll: 0 });
  });
});

describe('a knock’s force', () => {
  const crash = 2.4;
  it('is the speed into it times the mass, so a crash is a full hit', () => {
    expect(knockForce({ type: 'crash', speed: crash }, crash)).toBeCloseTo(crash * KNOCK_MASS, 9);
    expect(createImpacts().hit(knockForce({ type: 'crash', speed: crash }, crash), 'x').gain).toBe(1);
  });
  it('reads a bump’s speed when it carries one, else guesses by how hard', () => {
    expect(knockForce({ type: 'bump', into: 1 }, crash)).toBeCloseTo(KNOCK_MASS, 9);
    const soft = knockForce({ type: 'bump', hard: false }, crash);
    const hard = knockForce({ type: 'bump', hard: true }, crash);
    expect(hard).toBeGreaterThan(soft);
    expect(hard).toBeLessThan(crash * KNOCK_MASS);
  });
  it('makes a hard bump louder than a soft one, and both quieter than a crash', () => {
    const law = createImpacts({ gap: 0 });
    const g = (e) => law.hit(knockForce(e, crash), Math.random())?.gain ?? 0;
    expect(g({ type: 'bump', hard: true })).toBeGreaterThan(g({ type: 'bump', hard: false }));
    expect(g({ type: 'crash', speed: crash })).toBeGreaterThan(g({ type: 'bump', hard: true }));
  });
});

describe('the shake held at least', () => {
  it('raises the trauma to k, never past what it has', () => {
    const feel = createFeel({ calm: true });
    atLeast(feel, 0.4);
    expect(feel.state().trauma).toBeCloseTo(0.4, 9);
    atLeast(feel, 0.2);
    expect(feel.state().trauma).toBeCloseTo(0.4, 9);
    atLeast(feel, 0.9);
    expect(feel.state().trauma).toBeCloseTo(0.9, 9);
  });
  it('holds a held shake steady rather than piling it up', () => {
    const feel = createFeel({ calm: true });
    for (let i = 0; i < 60; i++) atLeast(feel, 0.3);
    expect(feel.state().trauma).toBeCloseTo(0.3, 9);
  });
});

describe('hitstop', () => {
  it('holds a crash longer than a kill, both short', () => {
    expect(HITSTOP.crash).toBeGreaterThan(HITSTOP.kill);
    expect(HITSTOP.kill).toBeGreaterThanOrEqual(60);
    expect(HITSTOP.crash).toBeLessThanOrEqual(90);
  });
});
