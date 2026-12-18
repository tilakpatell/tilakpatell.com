import { afterEach, describe, expect, it } from 'vitest';
import { DT_MAX, disengage, engagementAt } from './engagement';

afterEach(() => disengage('here'));

describe('one engagement a place', () => {
  it('is the same engagement wherever it is asked for, with one battle', () => {
    const a = engagementAt('here');
    expect(engagementAt('here')).toBe(a);
    expect(a.battle.foes).toEqual([]);
    disengage('here');
    expect(engagementAt('here')).not.toBe(a);
  });
});

describe('the engagement’s clock', () => {
  it('steps once a frame on the frame’s own stamp, whoever calls it and in whatever order', () => {
    const e = engagementAt('here');
    const steps = [];
    e.onStep((dt) => steps.push(dt));
    // the tour and the map, both mounted, on clocks of their own: each hands in the frame's stamp
    e.step(1000);
    e.step(1000);
    e.step(1016);
    e.step(1016);
    expect(steps).toHaveLength(1);
    expect(steps[0]).toBeCloseTo(0.016, 6);
    expect(e.time).toBeCloseTo(0.016, 6);
  });

  it('does nothing for a stale stamp, and clamps a long gap', () => {
    const e = engagementAt('here');
    const steps = [];
    e.onStep((dt) => steps.push(dt));
    e.step(5000);
    e.step(4000);
    e.step(65000);
    expect(steps).toEqual([DT_MAX]);
  });
});

describe('the engagement’s readers', () => {
  it('gives each reader every event once, and keeps none past the last reader', () => {
    const e = engagementAt('here');
    const tour = e.reader();
    const map = e.reader();
    e.emit({ type: 'phase', from: 'quiet', to: 'approach' });
    e.emit({ type: 'phase', from: 'approach', to: 'exchange' });
    expect(tour.drain().map((x) => x.to)).toEqual(['approach', 'exchange']);
    expect(tour.drain()).toEqual([]);
    e.emit({ type: 'phase', from: 'exchange', to: 'decision' });
    expect(map.drain().map((x) => x.to)).toEqual(['approach', 'exchange', 'decision']);
    expect(tour.drain().map((x) => x.to)).toEqual(['decision']);
    expect(e.held()).toBe(0);
  });

  it('keeps at most KEEP for a reader that never drains', async () => {
    const { KEEP } = await import('./engagement');
    const e = engagementAt('here');
    const slow = e.reader();
    for (let i = 0; i < KEEP + 20; i++) e.emit({ type: 'spent', kind: 'heavy', i });
    const got = slow.drain();
    expect(got).toHaveLength(KEEP);
    expect(got.at(-1).i).toBe(KEEP + 19);
  });

  it('shapes every event to the table as it is given', () => {
    const e = engagementAt('here', { seed: 7 });
    const r = e.reader();
    e.step(0);
    e.step(100);
    e.emit({ type: 'struck', at: [0, 0, 0], system: 'engines', local: [0, 0, 0], kind: 'heavy', shield: false });
    e.emit({ type: 'phase', from: 'quiet', to: 'approach' });
    const [struck, phase] = r.drain();
    expect(struck).toMatchObject({ t: e.time, by: 'foe', to: 'flown', weight: 1 });
    expect('seed' in struck).toBe(false);
    expect(Number.isInteger(phase.seed)).toBe(true);
  });
});
