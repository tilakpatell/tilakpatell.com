import { describe, expect, it } from 'vitest';
import { CASES, FURROW_MAX, MATRIX, SIZES, SPRAY_SEEN, judge, routeOf, runsOf, summary } from './fly-arrival.mjs';

const byId = (all, id) => all.find((x) => x.id === id);
const clean = (over = {}) => ({
  arrival: { kind: 'crash', given: null, T: 13.3, still: 8.8 },
  holes: { max: 0, samples: 120 },
  handover: { phase: 'down', t: 8.9 },
  takeAt: null,
  buttons: { getOut: true, thumbs: false },
  furrow: { over: 8, all: 8400 },
  sights: [{ boom: 22, ndc: [0.02, -0.1, 0.98], clear: true }, { boom: 26, ndc: [0, -0.2, 0.98], clear: true }],
  errors: [],
  ...over,
});
const failed = (gates) => gates.filter((g) => !g.ok).map((g) => g.gate);

describe('the arrivals’ check matrix', () => {
  it('flies every case on the three tablets by touch, the desktop the notched crash alone, never a phone', () => {
    const runs = runsOf();
    expect(runs).toHaveLength(16);
    for (const c of CASES) for (const s of ['tablet', 'tablet-portrait', 'tablet-landscape']) expect(runs.some((r) => r.case.id === c.id && r.size.id === s)).toBe(true);
    expect(runs.filter((r) => r.size.id === 'desktop').map((r) => r.case.id)).toEqual(['crash-slope']);
    expect(byId(SIZES, 'tablet-landscape')).toMatchObject({ width: 1133, height: 744, touch: true });
    expect(SIZES.every((s) => Math.min(s.width, s.height) >= 744)).toBe(true);
    expect(Object.keys(MATRIX).sort()).toEqual(CASES.map((c) => c.id).sort());
  });

  it('narrows to what was asked, and refuses what it does not know', () => {
    expect(runsOf({ cases: ['skim'], sizes: ['tablet', 'desktop'] }).map((r) => `${r.case.id}@${r.size.id}`)).toEqual(['skim@tablet']);
    expect(() => runsOf({ sizes: ['phone'] })).toThrow(/no size 'phone'/);
  });

  it('asks the dev server for the arrival on the address', () => {
    expect(routeOf(byId(CASES, 'skim'))).toBe('#/fly/e:1,0:82:0?at=18,54,90&arrival=crash');
  });
});

describe('the arrivals’ gates', () => {
  const crash = byId(CASES, 'crash-slope');
  const tablet = byId(SIZES, 'tablet');

  it('passes a crash readied, whole, handed over at its rest with the wreck’s buttons, its furrow over the ground', () => {
    expect(failed(judge(clean(), crash, tablet))).toEqual([]);
  });

  it('reads the hand-over against the plan’s own moment, not a constant', () => {
    expect(failed(judge(clean({ handover: { phase: 'down', t: 9.9 } }), crash, tablet))).toEqual(['handed over']);
    expect(failed(judge(clean({ arrival: { kind: 'crash', given: null, T: 14, still: 9.5 }, handover: { phase: 'down', t: 9.9 } }), crash, tablet))).toEqual([]);
    expect(failed(judge(clean({ handover: { phase: 'fly', t: 8.9 } }), crash, tablet))).toEqual(['handed over']);
  });

  it('fails a given-up arrival, a hole, a notched furrow and a page error', () => {
    expect(failed(judge(clean({ arrival: { kind: 'crash', given: 'time', T: 13, still: 9 } }), crash, tablet))).toContain('readied');
    expect(failed(judge(clean({ holes: { max: 2, samples: 90 } }), crash, tablet))).toEqual(['no holes']);
    expect(failed(judge(clean({ furrow: { over: 415, all: 954 } }), crash, tablet))).toEqual(['furrow over the ground']);
    expect(failed(judge(clean({ furrow: { over: Math.floor(FURROW_MAX * 8400), all: 8400 } }), crash, tablet))).toEqual([]);
    expect(failed(judge(clean({ errors: ['TypeError: x'] }), crash, tablet))).toEqual(['no page error']);
    // (the wreck at rest: behind a rock, out of the picture, behind the camera, or never read)
    const sight = (over) => ({ boom: 20, ndc: [0, 0, 0.98], clear: true, ...over });
    expect(failed(judge(clean({ sights: [sight(), sight({ clear: false })] }), crash, tablet))).toEqual(['ship in frame at rest']);
    expect(failed(judge(clean({ sights: [sight({ ndc: [0, -0.97, 0.98] })] }), crash, tablet))).toEqual(['ship in frame at rest']);
    expect(failed(judge(clean({ sights: [sight({ ndc: [0, 0, 1.02] })] }), crash, tablet))).toEqual(['ship in frame at rest']);
    expect(failed(judge(clean({ sights: [null] }), crash, tablet))).toEqual(['ship in frame at rest']);
    expect(failed(judge(clean({ sights: [] }), crash, tablet))).toEqual(['ship in frame at rest']);
  });

  it('wants the buttons by touch only', () => {
    const run = clean({ buttons: { getOut: false, thumbs: false } });
    expect(failed(judge(run, crash, tablet))).toEqual(['wreck buttons']);
    expect(failed(judge(run, crash, byId(SIZES, 'desktop')))).toEqual([]);
  });

  it('gates a calm dive set down as a crash is parked: down by its still, Get out by touch, the ship in frame', () => {
    const land = byId(CASES, 'land');
    const sights = clean().sights;
    const l = clean({ arrival: { kind: 'land', given: null, T: 9.4, still: 6.6 }, handover: { phase: 'down', t: 6.7 }, furrow: null, sights });
    expect(failed(judge(l, land, tablet))).toEqual([]);
    expect(failed(judge({ ...l, handover: { phase: 'fly', t: 6.7 } }, land, tablet))).toEqual(['handed over']);
    expect(failed(judge({ ...l, handover: { phase: 'down', t: 7.8 } }, land, tablet))).toEqual(['handed over']);
    expect(failed(judge({ ...l, buttons: { getOut: false } }, land, tablet))).toEqual(['wreck buttons']);
    expect(failed(judge({ ...l, sights: [] }, land, tablet))).toEqual(['ship in frame at rest']);
  });

  it('gates a smooth arrival on its end and a skim on the stick at its bottom', () => {
    const smooth = byId(CASES, 'smooth');
    const s = clean({ arrival: { kind: 'smooth', given: null, T: 6, still: 6 }, handover: { phase: 'fly', t: 6.1 }, buttons: { thumbs: true }, furrow: null });
    expect(failed(judge(s, smooth, tablet))).toEqual([]);
    const skim = byId(CASES, 'skim');
    const k = clean({ arrival: { kind: 'skim', given: null, T: 12.7, still: 5 }, handover: null, takeAt: 5.2, buttons: { thumbs: true }, furrow: null, spray: { seen: 30, live: 60 } });
    expect(failed(judge(k, skim, tablet))).toEqual([]);
    expect(failed(judge({ ...k, takeAt: null }, skim, tablet))).toEqual(['stick back']);
    // (a skim whose spray is out of the chase's view, as at 14 m: thrown, never seen)
    expect(failed(judge({ ...k, spray: { seen: 0, live: 60 } }, skim, tablet))).toEqual(['spray seen']);
    expect(failed(judge({ ...k, spray: { seen: SPRAY_SEEN, live: 60 } }, skim, tablet))).toEqual([]);
    expect(failed(judge({ ...k, spray: null }, skim, tablet))).toEqual(['spray seen']);
  });
});

describe('frame times', () => {
  it('gives the middle, the 95th and the longest', () => {
    expect(summary([10, 20, 30, 40, 1000])).toEqual({ n: 5, p50: 30, p95: 1000, max: 1000 });
    expect(summary([])).toBeNull();
  });
});
