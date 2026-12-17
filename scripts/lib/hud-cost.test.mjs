import { describe, expect, it } from 'vitest';
import { spread, metricsOf, metricsDelta, perFrame, shareOf, frameShare, traceTotals, writesByTarget, rankOffenders, overBudget, commitsBy, layersOf } from './hud-cost.mjs';

describe('a spread of samples', () => {
  it('gives the count, mean, middle, 95th and worst', () => {
    const s = spread([5, 1, 4, 2, 3, 6, 7, 8, 9, 10]);
    expect(s).toEqual({ n: 10, mean: 5.5, p50: 6, p95: 10, max: 10 });
  });
  it('is empty-safe', () => {
    expect(spread([])).toEqual({ n: 0, mean: 0, p50: 0, p95: 0, max: 0 });
  });
});

describe('the page’s metrics', () => {
  const a = [{ name: 'RecalcStyleCount', value: 10 }, { name: 'RecalcStyleDuration', value: 0.5 }, { name: 'LayoutCount', value: 3 }, { name: 'Nodes', value: 400 }];
  const b = [{ name: 'RecalcStyleCount', value: 310 }, { name: 'RecalcStyleDuration', value: 0.8 }, { name: 'LayoutCount', value: 3 }, { name: 'Nodes', value: 420 }];
  it('reads them as a record', () => {
    expect(metricsOf(a)).toEqual({ RecalcStyleCount: 10, RecalcStyleDuration: 0.5, LayoutCount: 3, Nodes: 400 });
  });
  it('takes the counters’ growth, durations in ms', () => {
    expect(metricsDelta(a, b, ['RecalcStyleCount', 'RecalcStyleDuration', 'LayoutCount'])).toEqual({ RecalcStyleCount: 300, RecalcStyleDuration: 300, LayoutCount: 0 });
  });
  it('divides by the frames', () => {
    expect(perFrame({ RecalcStyleCount: 300, LayoutCount: 0 }, 300)).toEqual({ RecalcStyleCount: 1, LayoutCount: 0 });
    expect(perFrame({ x: 1 }, 0)).toEqual({ x: 0 });
  });
});

describe('the HUD’s share', () => {
  it('is what it adds over the same scene without it', () => {
    expect(shareOf(10, 7)).toEqual({ with: 10, without: 7, delta: 3, share: 0.3 });
    expect(shareOf(0, 0)).toEqual({ with: 0, without: 0, delta: 0, share: 0 });
  });
  it('never claims a negative cost', () => {
    expect(shareOf(7, 10).delta).toBe(0);
  });
  it('is said against a 60 and a 120 frame budget', () => {
    expect(frameShare(1.67)).toEqual({ ms: 1.67, of60: 0.1, of120: 0.2 });
  });
});

describe('a trace', () => {
  const ev = (name, dur, tid = 1, ph = 'X') => ({ name, dur: dur * 1000, tid, pid: 9, ph });
  it('sums the main thread’s rendering steps, in ms', () => {
    const events = [ev('UpdateLayoutTree', 1), ev('Layout', 2), ev('Layout', 1), ev('Paint', 0.5), ev('Layout', 9, 2), ev('Commit', 0.25), ev('FunctionCall', 3)];
    expect(traceTotals(events, { pid: 9, tid: 1 })).toEqual({ UpdateLayoutTree: 1, Layout: 3, PrePaint: 0, Paint: 0.5, Layerize: 0, Commit: 0.25 });
  });
});

describe('DOM writes', () => {
  const recs = [
    { target: 'span.lead', type: 'attributes', name: 'style', old: 'transform: x', now: 'transform: y' },
    { target: 'span.lead', type: 'attributes', name: 'style', old: 'transform: y', now: 'transform: y' },
    { target: 'b.speed', type: 'characterData', old: '12', now: '12' },
    { target: 'b.speed', type: 'characterData', old: '12', now: '13' },
    { target: 'div.strip', type: 'attributes', name: 'data-low', old: null, now: '' },
  ];
  it('counts them by element, and those that change nothing', () => {
    const w = writesByTarget(recs, 2);
    expect(w.perFrame).toBe(2.5);
    expect(w.idlePerFrame).toBe(1);
    expect(w.rows[0]).toEqual({ target: 'span.lead', writes: 2, idle: 1, perFrame: 1, kinds: { style: 2 } });
    expect(w.rows.map((r) => r.target)).toEqual(['span.lead', 'b.speed', 'div.strip']);
  });
});

describe('React commits', () => {
  it('counts the commits a second and the components that rendered', () => {
    const c = commitsBy([{ t: 0, names: ['FlightHud', 'Vitals'] }, { t: 400, names: ['Vitals'] }, { t: 900, names: [] }], 2000);
    expect(c).toEqual({ commits: 3, perSecond: 1.5, top: [['Vitals', 2], ['FlightHud', 1]] });
  });
});

describe('layers', () => {
  it('sums the HUD’s layers and their memory, the reasons counted', () => {
    const layers = [
      { layerId: '1', width: 100, height: 10, drawsContent: true, hud: true, reasons: ['willChangeTransform'] },
      { layerId: '2', width: 1920, height: 1080, drawsContent: true, hud: false, reasons: ['root'] },
      { layerId: '3', width: 50, height: 50, drawsContent: false, hud: true, reasons: ['willChangeTransform', 'overlap'] },
    ];
    expect(layersOf(layers)).toEqual({ all: 3, hud: 2, hudBytes: 100 * 10 * 4, reasons: { willChangeTransform: 2, overlap: 1 } });
  });
});

describe('the offenders, ranked', () => {
  it('orders the HUD’s parts by what each takes off, the largest first', () => {
    const r = rankOffenders([
      { what: 'marks', ms: 0.4, where: 'flight.css:60' },
      { what: 'radar', ms: 1.2, where: 'radarDraw.js:10' },
      { what: 'sight layer', ms: 0, where: 'sightLayer.js:1' },
    ]);
    expect(r.map((x) => x.what)).toEqual(['radar', 'marks']);
    expect(r[0].rank).toBe(1);
  });
});

describe('the budget', () => {
  const budget = { commitsPerFrame: 0, layoutsPerFrame: 1, forcedLayouts: 0, writesPerFrame: 40, recalcElementsPerFrame: 200, ms: { hudOf60: 0.1 } };
  it('names each scene over its table, counts alone where software GL can say nothing of time', () => {
    const scene = { name: 'dogfight-4', commitsPerFrame: 0.2, layoutsPerFrame: 1, forcedLayouts: 3, writesPerFrame: 41, recalcElementsPerFrame: 10, ms: { hudOf60: 0.5 } };
    expect(overBudget(scene, budget, { timing: false })).toEqual([
      { scene: 'dogfight-4', what: 'commitsPerFrame', is: 0.2, max: 0 },
      { scene: 'dogfight-4', what: 'forcedLayouts', is: 3, max: 0 },
      { scene: 'dogfight-4', what: 'writesPerFrame', is: 41, max: 40 },
    ]);
    expect(overBudget(scene, budget, { timing: true }).map((b) => b.what)).toContain('ms.hudOf60');
  });
  it('lets a scene carry its own row over the default', () => {
    const table = { default: budget, scenes: { gunner: { writesPerFrame: 60 } } };
    const scene = { name: 'gunner', commitsPerFrame: 0, layoutsPerFrame: 0, forcedLayouts: 0, writesPerFrame: 50, recalcElementsPerFrame: 0 };
    expect(overBudget(scene, table, { timing: false })).toEqual([]);
  });
});
