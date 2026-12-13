import { describe, expect, it } from 'vitest';
import { SEEDS } from './plan';
import { RUSH, WORDS, nearestSeed, newRush, rushReadout, seedsLeft, stepRush, timeLeft } from './seeds';

const at = (s, dx = 0) => ({ x: s.x + dx, z: s.z });

describe('the Mega Seed rush', () => {
  it('waits for the Meeseeks to be asked, then starts the clock with every seed out', () => {
    let r = newRush();
    expect(stepRush(r, { at: at(SEEDS[0]) }, 1)).toMatchObject({ phase: 'idle', got: 0, events: [] });
    r = stepRush(r, { start: true }, 1 / 60);
    expect(r).toMatchObject({ phase: 'run', t: 0, got: 0, tries: 1 });
    expect(r.events).toEqual([{ type: 'start', again: false }]);
    expect(seedsLeft(r)).toEqual(SEEDS);
    // (asked again while it runs: nothing changes)
    const on = stepRush({ ...r, t: 5 }, { start: true }, 0.5);
    expect(on.t).toBe(5.5);
    expect(on.events).toEqual([]);
  });

  it('picks a seed up when Morty walks over it, and only near enough', () => {
    let r = stepRush(newRush(), { start: true });
    r = stepRush(r, { at: at(SEEDS[3], RUSH.pick + 0.05) }, 0.1);
    expect(r.got).toBe(0);
    r = stepRush(r, { at: at(SEEDS[3], RUSH.pick - 0.05) }, 0.1);
    expect(r.got).toBe(1);
    expect(r.events).toEqual([{ type: 'got', id: SEEDS[3].id, n: 1, of: SEEDS.length }]);
    expect(seedsLeft(r).map((s) => s.id)).not.toContain(SEEDS[3].id);
    // (not twice)
    expect(stepRush(r, { at: at(SEEDS[3]) }, 0.1).got).toBe(1);
    // (and nothing while he's not on foot in the street)
    expect(stepRush(r, { at: null }, 0.1).got).toBe(1);
  });

  it('is won with every seed before the clock runs out, and says how much was left', () => {
    let r = stepRush(newRush(), { start: true });
    for (const s of SEEDS) r = stepRush(r, { at: at(s) }, 5);
    expect(r.phase).toBe('won');
    expect(r.events.at(-1)).toEqual({ type: 'won', spare: Math.floor(RUSH.time - 5 * SEEDS.length) });
    expect(WORDS.won(12)).toMatch(/12 seconds/);
    expect(rushReadout(r).on).toBe(false);
  });

  it('is lost when the clock runs out, the seeds put back, and can be asked again', () => {
    let r = stepRush(newRush(), { start: true });
    r = stepRush(r, { at: at(SEEDS[0]) }, 1);
    r = stepRush(r, {}, RUSH.time);
    expect(r.phase).toBe('lost');
    expect(r.events).toEqual([{ type: 'lost', got: 1 }]);
    expect(seedsLeft(r)).toEqual([]);
    expect(WORDS.lost(1)).toMatch(/1 of 10/);
    r = stepRush(r, { start: true });
    expect(r).toMatchObject({ phase: 'run', got: 0, tries: 2, t: 0 });
    expect(r.events).toEqual([{ type: 'start', again: true }]);
    expect(seedsLeft(r)).toHaveLength(SEEDS.length);
  });

  it('reads out the clock and the count for the HUD, warning near the end', () => {
    expect(rushReadout(newRush())).toEqual({ on: false, kind: null, vitals: null, line: '' });
    let r = stepRush(newRush(), { start: true });
    r = stepRush(r, { at: at(SEEDS[1]) }, 10);
    const out = rushReadout(r);
    expect(out).toMatchObject({ on: true, kind: 'seeds', vitals: { max: 100, low: false } });
    expect(out.vitals.value).toBe(Math.round(((RUSH.time - 10) / RUSH.time) * 100));
    expect(out.line).toBe(`1 of ${SEEDS.length} Mega Seeds · 1:40`);
    expect(timeLeft(r)).toBe(RUSH.time - 10);
    expect(rushReadout({ ...r, t: RUSH.time * 0.9 }).vitals.low).toBe(true);
  });

  it('points the map at the nearest seed still lying round', () => {
    const r = stepRush(newRush(), { start: true });
    expect(nearestSeed(r, null)).toBeNull();
    expect(nearestSeed(newRush(), { x: 0, z: 0 })).toBeNull();
    for (const s of SEEDS) expect(nearestSeed(r, at(s, 0.3))).toBe(s);
  });
});
