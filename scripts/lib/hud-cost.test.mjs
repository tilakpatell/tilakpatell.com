import { describe, expect, it } from 'vitest';
import {
  spread,
  metricsOf,
  metricsDelta,
  perFrame,
  shareOf,
  frameShare,
  traceTotals,
  writesByTarget,
  rankOffenders,
  overBudget,
  commitsBy,
  layersOf,
  forcedOf,
  recalcElements,
  sourceLine,
  writeSpread,
  hudCommits,
  gapTo,
  renderedNames,
} from './hud-cost.mjs';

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
  const a = [
    { name: 'RecalcStyleCount', value: 10 },
    { name: 'RecalcStyleDuration', value: 0.5 },
    { name: 'LayoutCount', value: 3 },
    { name: 'Nodes', value: 400 },
  ];
  const b = [
    { name: 'RecalcStyleCount', value: 310 },
    { name: 'RecalcStyleDuration', value: 0.8 },
    { name: 'LayoutCount', value: 3 },
    { name: 'Nodes', value: 420 },
  ];
  it('reads them as a record', () => {
    expect(metricsOf(a)).toEqual({
      RecalcStyleCount: 10,
      RecalcStyleDuration: 0.5,
      LayoutCount: 3,
      Nodes: 400,
    });
  });
  it('takes the counters’ growth, durations in ms', () => {
    expect(metricsDelta(a, b, ['RecalcStyleCount', 'RecalcStyleDuration', 'LayoutCount'])).toEqual({
      RecalcStyleCount: 300,
      RecalcStyleDuration: 300,
      LayoutCount: 0,
    });
  });
  it('divides by the frames', () => {
    expect(perFrame({ RecalcStyleCount: 300, LayoutCount: 0 }, 300)).toEqual({
      RecalcStyleCount: 1,
      LayoutCount: 0,
    });
    expect(perFrame({ x: 1 }, 0)).toEqual({ x: 0 });
  });
});

describe('the HUD’s share', () => {
  it('is what it adds over the same scene without it', () => {
    expect(shareOf(10, 7)).toEqual({
      with: 10,
      without: 7,
      delta: 3,
      share: 0.3,
    });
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
  const ev = (name, dur, tid = 1, ph = 'X') => ({
    name,
    dur: dur * 1000,
    tid,
    pid: 9,
    ph,
  });
  it('sums the main thread’s rendering steps, in ms', () => {
    const events = [ev('UpdateLayoutTree', 1), ev('Layout', 2), ev('Layout', 1), ev('Paint', 0.5), ev('Layout', 9, 2), ev('Commit', 0.25), ev('FunctionCall', 3)];
    expect(traceTotals(events, { pid: 9, tid: 1 })).toEqual({
      UpdateLayoutTree: 1,
      Layout: 3,
      PrePaint: 0,
      Paint: 0.5,
      Layerize: 0,
      Commit: 0.25,
    });
  });
});

describe('DOM writes', () => {
  const recs = [
    {
      target: 'span.lead',
      type: 'attributes',
      name: 'style',
      old: 'transform: x',
      now: 'transform: y',
    },
    {
      target: 'span.lead',
      type: 'attributes',
      name: 'style',
      old: 'transform: y',
      now: 'transform: y',
    },
    { target: 'b.speed', type: 'characterData', old: '12', now: '12' },
    { target: 'b.speed', type: 'characterData', old: '12', now: '13' },
    {
      target: 'div.strip',
      type: 'attributes',
      name: 'data-low',
      old: null,
      now: '',
    },
    { target: 'b.speed', type: 'childList', old: '13', now: '13' },
  ];
  it('counts them by element, and those that change nothing', () => {
    const w = writesByTarget(recs, 2);
    expect(w.perFrame).toBe(3);
    expect(w.idlePerFrame).toBe(1.5);
    expect(w.rows[1]).toEqual({
      target: 'span.lead',
      writes: 2,
      idle: 1,
      perFrame: 1,
      kinds: { style: 2 },
    });
    expect(w.rows.map((r) => r.target)).toEqual(['b.speed', 'span.lead', 'div.strip']);
    expect(w.rows[0].kinds).toEqual({ text: 2, childList: 1 });
  });
});

describe('React commits', () => {
  it('counts the commits a second and the components that rendered', () => {
    const c = commitsBy(
      [
        { t: 0, names: ['FlightHud', 'Vitals'] },
        { t: 400, names: ['Vitals'] },
        { t: 900, names: [] },
      ],
      2000,
    );
    expect(c).toEqual({
      commits: 3,
      perSecond: 1.5,
      top: [
        ['Vitals', 2],
        ['FlightHud', 1],
      ],
      roots: [
        ['FlightHud', 1],
        ['Vitals', 1],
      ],
    });
  });
});

describe('layers', () => {
  it('sums the HUD’s layers and their memory, the reasons counted', () => {
    const layers = [
      {
        layerId: '1',
        label: 'span.a',
        width: 100,
        height: 10,
        drawsContent: true,
        hud: true,
        reasons: ['willChangeTransform'],
      },
      {
        layerId: '2',
        width: 1920,
        height: 1080,
        drawsContent: true,
        hud: false,
        reasons: ['root'],
      },
      {
        layerId: '3',
        width: 50,
        height: 50,
        drawsContent: false,
        hud: true,
        reasons: ['willChangeTransform', 'overlap'],
      },
    ];
    expect(layersOf(layers)).toEqual({
      all: 3,
      hud: 2,
      hudBytes: 100 * 10 * 4,
      reasons: { willChangeTransform: 2, overlap: 1 },
      top: [{ label: 'span.a', width: 100, height: 10, bytes: 4000, reasons: ['willChangeTransform'] }],
    });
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
  const budget = {
    commitsPerFrame: 0,
    layoutsPerFrame: 1,
    forcedLayouts: 0,
    writesPerFrame: 40,
    recalcElementsPerFrame: 200,
    ms: { hudOf60: 0.1 },
  };
  it('names each scene over its table, counts alone where software GL can say nothing of time', () => {
    const scene = {
      name: 'dogfight-4',
      commitsPerFrame: 0.2,
      layoutsPerFrame: 1,
      forcedLayouts: 3,
      writesPerFrame: 41,
      recalcElementsPerFrame: 10,
      ms: { hudOf60: 0.5 },
    };
    expect(overBudget(scene, budget, { timing: false })).toEqual([
      { scene: 'dogfight-4', what: 'commitsPerFrame', is: 0.2, max: 0 },
      { scene: 'dogfight-4', what: 'forcedLayouts', is: 3, max: 0 },
      { scene: 'dogfight-4', what: 'writesPerFrame', is: 41, max: 40 },
    ]);
    expect(overBudget(scene, budget, { timing: true }).map((b) => b.what)).toContain('ms.hudOf60');
  });
  it('lets a scene carry its own row over the default', () => {
    const table = {
      default: budget,
      scenes: { gunner: { writesPerFrame: 60 } },
    };
    const scene = {
      name: 'gunner',
      commitsPerFrame: 0,
      layoutsPerFrame: 0,
      forcedLayouts: 0,
      writesPerFrame: 50,
      recalcElementsPerFrame: 0,
    };
    expect(overBudget(scene, table, { timing: false })).toEqual([]);
  });
});

describe('forced layouts', () => {
  const at = (name, ts, dur, extra = {}) => ({
    name,
    ts: ts * 1000,
    dur: dur * 1000,
    pid: 9,
    tid: 1,
    ph: 'X',
    ...extra,
  });
  it('are the layouts and style passes run inside a script, with where they were asked for', () => {
    const stack = [
      {
        functionName: 'place',
        url: 'http://x/src/runtime/hud/flight/flightHud.js?t=1',
        lineNumber: 211,
        columnNumber: 4,
      },
    ];
    const events = [
      at('FireAnimationFrame', 0, 10),
      at('Layout', 2, 1, { args: { beginData: { stackTrace: stack } } }),
      at('UpdateLayoutTree', 4, 0.5, {
        args: { elementCount: 30, beginData: { stackTrace: stack } },
      }),
      at('Layout', 12, 2),
      at('UpdateLayoutTree', 15, 1, { args: { elementCount: 120 } }),
      at('Layout', 3, 1, { tid: 2 }),
    ];
    const f = forcedOf(events, { pid: 9, tid: 1 });
    expect(f.count).toBe(2);
    expect(f.ms).toBe(1.5);
    expect(f.where).toEqual([{ at: 'src/runtime/hud/flight/flightHud.js:211 place', count: 2 }]);
    expect(recalcElements(events, { pid: 9, tid: 1 })).toBe(150);
  });
});

describe('a served line, back to its source', () => {
  const source = 'import { a } from "./a.js";\nconst x = 1;\n\nfunction f() {\n  g.font = look.font;\n}\n  g.font = look.font;\n';
  const served = 'import { a } from "/src/a.js?t=1";\nimport.meta.hot;\nconst x = 1;\n\nfunction f() {\n\tg.font = look.font;\n}\n\tg.font = look.font;\n';
  it('finds the same words, the nearest of them', () => {
    expect(sourceLine(served, source, 6)).toBe(5);
    expect(sourceLine(served, source, 8)).toBe(7);
  });
  it('reads a string’s quotes either way', () => {
    expect(sourceLine('a;\n\tg.textAlign = "center";\n', "  g.textAlign = 'center';\n", 2)).toBe(1);
  });
  it('keeps the line when the words are nowhere', () => {
    expect(sourceLine(served, source, 2)).toBe(2);
  });
});

describe('DOM writes, frame by frame', () => {
  it('counts every frame, those with no write too, the idle ones apart', () => {
    const recs = [
      { frame: 1, old: 'a', now: 'b' },
      { frame: 1, old: 'b', now: 'c' },
      { frame: 3, old: 'x', now: 'x' },
      { frame: 3, old: 'y', now: 'z' },
      { frame: 3, old: 'y', now: 'q' },
      { frame: 9, old: 'q', now: 'r' },
    ];
    expect(writeSpread(recs, [1, 2, 3, 4])).toEqual({ p50: 2, max: 3, idlePerFrame: 0.25 });
  });
});

describe('commits that render the HUD', () => {
  it('are those that render one of its components, counted a frame', () => {
    const commits = [{ names: ['UniverseMap', 'GunnerHud', 'Face'] }, { names: ['Comms'] }, { names: ['Vitals'] }, { names: [] }];
    expect(hudCommits(commits, 100)).toEqual({ commits: 2, perFrame: 0.02, by: [['Face', 1], ['GunnerHud', 1], ['Vitals', 1]] });
  });
});

describe('the gap to the target', () => {
  it('says each measure beside its target, and how far over', () => {
    expect(gapTo({ name: 'x', writesP50: 6, hudLayers: 1, ms: { hudOf60: 0.2 } }, { writesP50: 4, hudLayers: 2, missing: 1 })).toEqual([
      { what: 'writesP50', is: 6, target: 4, gap: 2 },
      { what: 'hudLayers', is: 1, target: 2, gap: 0 },
    ]);
  });
});

describe('the budget reads whatever measures its table names', () => {
  it('holds any number in the row', () => {
    const table = { default: { hudLayers: 2, radarFontSets: 0 } };
    expect(overBudget({ name: 'a', hudLayers: 3, radarFontSets: 0 }, table, { timing: false })).toEqual([{ scene: 'a', what: 'hudLayers', is: 3, max: 2 }]);
  });
});

describe('the components a commit rendered', () => {
  // a small fiber tree: Page renders; its memoised child Hud bails out (its subtree reused, so its child is its
  // alternate's child) though old flags still say it did work once; Comms renders beside it
  const fiber = (name, flags = 0) => ({ type: Object.assign(() => null, { displayName: name }), flags, child: null, sibling: null, alternate: null });
  const tree = () => {
    const root = fiber('Root', 1);
    const page = fiber('Page', 1);
    const hud = fiber('Hud', 0);
    const face = fiber('Face', 1); // (stale: done in an earlier commit)
    const comms = fiber('Comms', 1);
    root.child = page;
    page.child = hud;
    hud.sibling = comms;
    hud.child = face;
    hud.alternate = { child: face }; // (bailed out: the same child as before)
    comms.alternate = { child: null };
    page.alternate = { child: null };
    return root;
  };
  it('does not descend below a fiber whose child is its alternate’s', () => {
    expect(renderedNames(tree())).toEqual(['Root', 'Page', 'Comms']);
  });
  it('names a memo or forwardRef by its inner function', () => {
    const f = { type: { render: Object.assign(() => null, { displayName: 'Inner' }) }, flags: 1, child: null, sibling: null, alternate: null };
    expect(renderedNames(f)).toEqual(['Inner']);
  });
});

describe('a forced layout’s place', () => {
  it('is the first frame of the site’s own code, past the bench’s own wrappers', () => {
    const ev = { name: 'UpdateLayoutTree', ts: 1000, dur: 1000, pid: 9, tid: 1, ph: 'X', args: { beginData: { stackTrace: [{ url: '', functionName: 'set', lineNumber: 107 }, { url: 'http://x/src/a/b.js?t=2', functionName: 'draw', lineNumber: 5 }] } } };
    const run = { name: 'FireAnimationFrame', ts: 0, dur: 5000, pid: 9, tid: 1, ph: 'X' };
    expect(forcedOf([run, ev], { pid: 9, tid: 1 }).where).toEqual([{ at: 'src/a/b.js:5 draw', count: 1 }]);
  });
});
