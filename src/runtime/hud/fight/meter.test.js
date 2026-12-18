// The ring of a hit and the meters as plain strokes (the design, §4.2, §4.8, §6.2, §7; ruled 17 December).
import { describe, expect, it } from 'vitest';
import { hitRingOf, meterOf, arcMeterOf, helmOf, throttleOf, leadRingOf } from './meter.js';

describe('the ring of a hit', () => {
  it('draws the arc toward the hit at 66 units, doubled when it reached the hull', () => {
    const shield = hitRingOf({ bearing: 90, share: 0.8, hull: false, since: 0 });
    expect(shield[0]).toEqual({ role: 'warn', w: 3, arc: [0, 0, 66, 65, 115], tag: 'hit' });
    expect(hitRingOf({ bearing: 90, share: 0.8, hull: true, since: 0 })[0].arc).toEqual([0, 0, 66, 40, 140]);
  });

  it('draws the rest faint to the shields’ share for 1.5 s, then only the arc', () => {
    const now = hitRingOf({ bearing: 0, share: 0.5, hull: false, since: 1 });
    expect(now[1]).toEqual({ role: 'faint', w: 1.5, arc: [0, 0, 66, 29, 29 + 302 * 0.5], tag: 'share' });
    expect(hitRingOf({ bearing: 0, share: 0.5, hull: false, since: 1.5 }).length).toBe(1);
  });

  it('holds the share in the warning’s colour under 0.35, and breaks it into dashes at nought', () => {
    const low = hitRingOf({ bearing: 0, share: 0.2, hull: false, since: 9 });
    expect(low[1].role).toBe('warn');
    const none = hitRingOf({ bearing: 0, share: 0, hull: true, since: 9 });
    expect(none[1]).toEqual({ role: 'warn', w: 1.5, arc: [0, 0, 66, 0, 360], dash: [3, 3], tag: 'share' });
  });
});

describe('a meter', () => {
  it('fills from its start on a track of its length and weight', () => {
    expect(meterOf({ share: 0.5, length: 120, weight: 4 })).toEqual([
      {
        role: 'track',
        w: 4,
        run: [
          [0, 0],
          [120, 0],
        ],
        tag: 'track',
      },
      {
        role: 'ink',
        w: 4,
        run: [
          [0, 0],
          [60, 0],
        ],
        tag: 'fill',
      },
    ]);
  });

  it('shortens toward its middle when it is a guard, and parts into two dashes when broken', () => {
    const g = meterOf({ share: 0.5, length: 64, weight: 3, from: 'middle' });
    expect(g[1].run).toEqual([
      [16, 0],
      [48, 0],
    ]);
    const broken = meterOf({ share: 0, length: 64, weight: 3, from: 'middle', broken: true });
    expect(broken).toEqual([
      {
        role: 'warn',
        w: 3,
        runs: [
          [
            [0, 0],
            [11, 0],
          ],
          [
            [53, 0],
            [64, 0],
          ],
        ],
        tag: 'broken',
      },
    ]);
  });

  it('ticks at a push’s cost, and takes the warning’s colour when asked', () => {
    const f = meterOf({ share: 1, length: 120, weight: 3, ticks: 4, role: 'accent' });
    expect(f.filter((s) => s.tag === 'tick').map((s) => s.run[0][0])).toEqual([30, 60, 90]);
    expect(f.find((s) => s.tag === 'fill').role).toBe('accent');
  });

  it('keeps its share between nought and whole', () => {
    expect(meterOf({ share: 3, length: 10, weight: 2 })[1].run[1][0]).toBe(10);
    expect(meterOf({ share: -1, length: 10, weight: 2 }).filter((s) => s.tag === 'fill')).toEqual([]);
  });
});

describe('an arc meter, the helm and the throttle', () => {
  it('draws heat or reload as a share of an arc', () => {
    expect(arcMeterOf({ r: 9.5, from: -60, to: 60, share: 0.5 })).toEqual([
      { role: 'ink', w: 1.5, arc: [0, 0, 9.5, -60, 0], tag: 'fill' },
    ]);
    expect(arcMeterOf({ r: 9.5, from: -60, to: 60, share: 0.9 })[0].role).toBe('amber');
  });

  it('draws the helm’s arc on a chord of 160 units, the turn ordered and the turn she makes, a telegraph of five', () => {
    const h = helmOf({ ordered: 0.5, making: 0.2, telegraph: 3 });
    const arc = h.find((s) => s.tag === 'arc').arc;
    expect(2 * arc[2] * Math.sin((50 * Math.PI) / 180)).toBeCloseTo(160, 6);
    expect(h.filter((s) => s.tag === 'ordered')[0].role).toBe('accent');
    expect(h.filter((s) => s.tag === 'making')[0].role).toBe('ink');
    const tel = h.filter((s) => s.tag === 'telegraph');
    expect(tel.length).toBe(5);
    expect(tel[3].role).toBe('accent');
  });

  it('draws the throttle’s arc with its notch at the best turn and its set mark, the boost in the accent', () => {
    const t = throttleOf({ now: 0.2, set: 0.35, boost: true });
    expect(t.find((s) => s.tag === 'now').role).toBe('accent');
    expect(t.filter((s) => s.tag === 'notch').length).toBe(1);
    expect(t.filter((s) => s.tag === 'set')[0].role).toBe('accent');
  });
});

describe('a battery’s lead ring', () => {
  it('closes from 22 units to the pick’s ring, in ink while it closes, in the accent only once closed', () => {
    const open = leadRingOf({ side: 24, closing: 0.3 });
    expect(open).toEqual([{ role: 'ink', w: 1.5, arc: [0, 0, 12 + 6 + 16 * 0.7, 0, 360], tag: 'lead' }]);
    expect(leadRingOf({ side: 24, closing: 0.99 })[0].role).toBe('ink');
    expect(leadRingOf({ side: 24, closing: 1 })).toEqual([{ role: 'accent', w: 1.5, arc: [0, 0, 18, 0, 360], tag: 'lead' }]);
  });
});
