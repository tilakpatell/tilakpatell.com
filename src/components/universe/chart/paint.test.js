import { describe, expect, it } from 'vitest';
import { HAND_MARKS } from './marks';
import { INK_DEFAULT, bodyReach, closeness, inkOf, paintStage, tripletOf } from './paint';
import { placeMarks } from './place';
import { horizonAt, lightAt, northOf, shipRings, stageDust, stageFrame, stageGrid, stageView } from './stage';

// a document of canvases whose 2D context takes every call and counts them (no browser here)
function fakeDocument() {
  const made = [];
  const gradient = { addColorStop() {} };
  const doc = {
    defaultView: { devicePixelRatio: 2, getComputedStyle: () => ({ getPropertyValue: () => ' "JetBrains Mono", monospace ' }) },
    documentElement: {},
    createElement() {
      const calls = {};
      const canvas = { width: 0, height: 0, ownerDocument: doc };
      const g = new Proxy(
        { canvas },
        {
          get(target, key) {
            if (key in target) return target[key];
            if (key === 'measureText') return (t) => ({ width: String(t).length * 6 });
            if (typeof key === 'string' && key.startsWith('create')) return () => gradient;
            return () => {
              calls[key] = (calls[key] ?? 0) + 1;
            };
          },
          set(target, key, value) {
            target[key] = value;
            return true;
          },
        },
      );
      canvas.getContext = () => g;
      made.push({ canvas, g, calls });
      return canvas;
    },
  };
  return { doc, made };
}

describe('the nav map’s painter', () => {
  it('draws nothing, and throws nothing, with no canvas or no context', () => {
    expect(() => paintStage(null, {})).not.toThrow();
    const { doc } = fakeDocument();
    expect(() => paintStage({ ownerDocument: doc, getContext: () => null, width: 0, height: 0 }, { frame: stageFrame() })).not.toThrow();
  });
  it('paints the sky, the plane and every kind of place without a slip', () => {
    const { doc, made } = fakeDocument();
    const canvas = doc.createElement('canvas');
    const frame = stageFrame({ w: 900, h: 600 });
    for (const view of [stageView({ range: 2000 }), stageView({ range: 120000 }), stageView({ range: 120000, pitch: 9 }), stageView({ range: 3000000, yaw: 1, pitch: 0 })]) {
      const marks = [...HAND_MARKS, { id: 'g', kind: 'star', name: 'A sun', at: [900, 300, 0], priority: 1, color: '#fc8', levels: ['system', 'neighbourhood', 'universe'], shape: 'star', reach: 400, generated: true, pickable: true }, { id: 'odd', kind: 'thing', name: 'Odd', at: [0, -40, 500], priority: 1, color: 'not a colour', levels: ['system', 'neighbourhood', 'universe'], pickable: true }];
      const placed = placeMarks(view, marks, frame, {});
      const lightOf = (p) => lightAt(Math.hypot(p.mark.at[0], p.mark.at[2]) / view.range);
      expect(() => paintStage(canvas, { frame, view, grid: stageGrid(view, frame), dust: stageDust(view, frame), level: 'neighbourhood', placed, dim: new Set(['g']), clear: [{ x0: 0, y0: 0, x1: 50, y1: 20 }], horizon: horizonAt(view, frame), north: northOf(view), lightOf })).not.toThrow();
    }
    expect([canvas.width, canvas.height]).toEqual([1800, 1200]); // (at the screen's own pixels, two to one at most)
    const stage = made[0].calls;
    expect(stage.fillRect).toBeGreaterThan(0); // (the sky)
    expect(stage.stroke).toBeGreaterThan(0); // (the grid)
    expect(stage.drawImage).toBeGreaterThan(0); // (the stars, and each place's light)
    expect(stage.fillText).toBeGreaterThan(0); // (a sector's name, north's N)
    expect(made[0].g.font).toContain('JetBrains Mono'); // (the page's own mono)
  });
  it('keeps the sky once it’s asked for twice, painted again for a turn, a tilt or the HUD’s colours, and only copied in for the rest', () => {
    const { doc, made } = fakeDocument();
    const canvas = doc.createElement('canvas');
    const frame = stageFrame({ w: 900, h: 600 });
    const paint = (view, ink) => paintStage(canvas, { frame, view, grid: stageGrid(view, frame), placed: [], ink });
    const sheetOf = () => made.find((m) => m.canvas !== canvas && m.canvas.width === 1800 && m.canvas.height === 1200);
    const still = stageView({ range: 120000 });
    paint(still);
    expect(sheetOf()).toBeUndefined(); // (asked for once: painted straight on, nothing kept)
    paint(still);
    // (the sky's own sheet: the stage's size, not the stage)
    const sky = sheetOf();
    expect(sky).toBeTruthy();
    const skies = () => sky.calls.fillRect ?? 0;
    expect(skies()).toBe(1);
    paint(still);
    paint(still);
    expect(skies()).toBe(1); // (a pick, a hover, a name: the same sky)
    for (const yaw of [0.1, 0.2, 0.3]) paint(stageView({ range: 120000, yaw }));
    expect(skies()).toBe(1); // (turning: each painting a new sky, painted straight on)
    paint(stageView({ range: 120000, yaw: 0.3 }));
    expect(skies()).toBe(2); // (turned and still: kept again)
    paint(stageView({ range: 120000, yaw: 0.3 }), { ...INK_DEFAULT, top: '20, 12, 4' });
    paint(stageView({ range: 120000, yaw: 0.3 }), { ...INK_DEFAULT, top: '20, 12, 4' });
    expect(skies()).toBe(3); // (another dress's dark)
    expect(made[0].calls.drawImage).toBeGreaterThanOrEqual(5); // (copied in, every painting)
  });
  // (bigger than life, as the ship is: a station more than a world, since a station is the ship's own kind of size)
  it('draws a hand-made world, moon or station its own size, bigger than life, and nothing else', () => {
    const world = bodyReach({ kind: 'world' }, 100);
    expect(world).toBeGreaterThan(50);
    expect(bodyReach({ kind: 'moon' }, 100)).toBe(world);
    expect(bodyReach({ kind: 'station' }, 100)).toBeGreaterThan(world);
    for (const mark of [{ kind: 'wonder' }, { kind: 'world', generated: true }, { kind: 'region' }, { kind: 'sun' }]) expect(bodyReach(mark, 100)).toBe(0);
  });
  it('shows a place for what it is as the chart comes close: not at a light’s size, all of it at twice where it starts', () => {
    expect(closeness(0)).toBe(0);
    expect(closeness(8)).toBe(0);
    const a = closeness(12);
    expect(a).toBeGreaterThan(0);
    expect(a).toBeLessThan(1);
    expect(closeness(15)).toBeGreaterThan(a);
    expect(closeness(18)).toBe(1);
    expect(closeness(400)).toBe(1);
  });
  it('paints a station as a wheel and a world as a globe close in, and as lights from far', () => {
    const frame = stageFrame({ w: 900, h: 600 });
    const marks = HAND_MARKS.filter((m) => m.kind === 'station' || m.kind === 'world');
    const painted = (range, focus) => {
      const view = stageView({ range, focus });
      const { doc, made } = fakeDocument();
      paintStage(doc.createElement('canvas'), { frame, view, grid: stageGrid(view, frame), dust: [], level: 'system', placed: placeMarks(view, marks, frame, {}), horizon: horizonAt(view, frame), north: northOf(view), lightOf: () => 1 });
      return made[0].calls;
    };
    const home = HAND_MARKS.find((m) => m.id === 'home').at;
    const world = HAND_MARKS.find((m) => m.kind === 'world' && m.reach > 150).at;
    // (4,000 and 210 till the home stations grew to their true size, their system 4.45 times as wide, 2026-12-17)
    const far = painted(17800, home);
    const near = painted(935, home);
    expect(near.ellipse ?? 0).toBeGreaterThan(far.ellipse ?? 0); // (the wheels' rims)
    expect(painted(600, world).clip ?? 0).toBeGreaterThan(painted(40000, world).clip ?? 0); // (the globe, cut to its disc)
  });
  // (lane 6b: a generated place under a hand-made name or dot, or a live mark's name, is hidden till the list
  // lights it, so no light of it is drawn on the words or the dot over it)
  it('paints no light, and no stem, for a place hidden under another', () => {
    const frame = stageFrame({ w: 900, h: 600 });
    const view = stageView({ range: 120000 });
    const mark = { id: 'E:0,0:1:1', kind: 'world', name: 'Ost', at: [3000, 2500, 0], priority: 20, color: '#8a6', levels: ['neighbourhood'], shape: 'dot', pickable: true, generated: true };
    const [p] = placeMarks(view, [mark], frame, {});
    const painted = (placed) => {
      const { doc, made } = fakeDocument();
      paintStage(doc.createElement('canvas'), { frame, view, grid: stageGrid(view, frame), dust: [], level: 'neighbourhood', placed, horizon: horizonAt(view, frame), north: northOf(view), lightOf: () => 1 });
      return made[0].calls;
    };
    const none = painted([]);
    const shown = painted([p]);
    expect(shown.drawImage).toBeGreaterThan(none.drawImage ?? 0); // (its light)
    expect(shown.lineTo).toBeGreaterThan(none.lineTo ?? 0); // (its stem: it stands above the plane)
    const hidden = painted([{ ...p, under: true }]);
    expect(hidden.drawImage ?? 0).toBe(none.drawImage ?? 0);
    expect(hidden.lineTo ?? 0).toBe(none.lineTo ?? 0);
  });
  // (the names by groups: docs/decisions/2026-12-05-the-nav-map-names-by-groups.md)
  it('writes each of the ship’s rings’ distances once, and not over a name or off the clear part', () => {
    const frame = stageFrame({ w: 900, h: 600 });
    const view = stageView({ range: 1200 });
    const rings = shipRings(view, frame, { x: 0, y: 0, z: 0 }).map((r, i) => ({ ...r, text: `${i + 1},000 ship-lengths` }));
    const painted = (more) => {
      const { doc, made } = fakeDocument();
      paintStage(doc.createElement('canvas'), { frame, view, grid: stageGrid(view, frame), dust: [], level: 'system', placed: [], horizon: horizonAt(view, frame), north: northOf(view), lightOf: () => 1, ...more });
      return made[0].calls;
    };
    const none = painted({});
    const both = painted({ rings });
    const onPage = rings.filter((r) => r.at[0] > 60 && r.at[0] < 840 && r.at[1] > 10 && r.at[1] < 590).length;
    expect(onPage).toBeGreaterThan(0);
    expect((both.fillText ?? 0) - (none.fillText ?? 0)).toBe(onPage);
    expect(both.stroke).toBe(none.stroke + rings.length);
    // (a name where the first ring's distance would be written: the ring is drawn, its distance isn't)
    const [x, y] = rings[0].at;
    const under = painted({ rings, clear: [{ x0: x - 20, y0: y - 6, x1: x + 20, y1: y + 6 }] });
    expect(under.fillText).toBe(both.fillText - 1);
    expect(under.stroke).toBe(both.stroke);
    // (a ring with no words is a ring alone; one too dim to see isn't drawn)
    expect(painted({ rings: rings.map((r) => ({ ...r, text: '' })) }).fillText ?? 0).toBe(none.fillText ?? 0);
    expect(painted({ rings: rings.map((r) => ({ ...r, alpha: 0.01 })) }).stroke).toBe(none.stroke);
  });
  it('rings a part of space that’s one name, and ticks no caption', () => {
    const frame = stageFrame({ w: 900, h: 600 });
    const view = stageView({ range: 120000 });
    const region = { id: 'chart:somewhere', kind: 'region', name: 'Somewhere', at: [20000, 0, 0], priority: 80, color: '#9fd8ff', levels: ['neighbourhood'], shape: 'dot', pickable: false };
    const placed = placeMarks(view, [region], frame, {});
    expect(placed[0].side).not.toBeNull();
    const painted = (more) => {
      const { doc, made } = fakeDocument();
      paintStage(doc.createElement('canvas'), { frame, view, grid: stageGrid(view, frame), dust: [], level: 'neighbourhood', placed, horizon: horizonAt(view, frame), north: northOf(view), lightOf: () => 1, ...more });
      return made[0].calls;
    };
    const plain = painted({});
    const circle = Array.from({ length: 25 }, (_, i) => [450 + Math.cos((i / 24) * Math.PI * 2) * 60, 320 + Math.sin((i / 24) * Math.PI * 2) * 30]);
    const ringed = painted({ regions: [{ id: 'group', points: circle }] });
    expect(ringed.stroke).toBe(plain.stroke + 1);
    expect(ringed.fill).toBe(plain.fill + 1);
    expect(painted({ captions: new Set(['chart:somewhere']) }).stroke).toBeLessThan(plain.stroke);
  });
});

describe('the chart’s ink', () => {
  it('reads a CSS colour as the canvas’s r, g, b, and nothing it can’t take', () => {
    expect(tripletOf('#ffb347')).toBe('255, 179, 71');
    expect(tripletOf(' #7FB2FF ')).toBe('127, 178, 255');
    expect(tripletOf('#abc')).toBe('170, 187, 204');
    expect(tripletOf('rgb(33 36 40 / 0.86)')).toBe('33, 36, 40');
    expect(tripletOf('rgba(3, 13, 28, 0.84)')).toBe('3, 13, 28');
    for (const bad of ['', '  ', 'var(--skin-accent)', 'red', '#12345', 'rgb(300 0 0)', null, undefined]) expect(tripletOf(bad), String(bad)).toBeNull();
  });
  it('is navigation’s blue with no skin, and the skin’s colours where the stylesheet sets them', () => {
    expect(inkOf(() => '')).toEqual(INK_DEFAULT);
    expect(inkOf(null)).toEqual(INK_DEFAULT);
    const falcon = { '--nm-chart-top': '#16181b', '--nm-chart-foot': '#060708', '--nm-chart-line': '#ffb347', '--nm-chart-major': '#ffb347', '--nm-chart-text': '#efe6d4', '--nm-chart-glow': '#ffb347', '--nm-chart-haze': ' 0.35 ' };
    const ink = inkOf((name) => falcon[name] ?? '');
    expect(ink).toEqual({ top: '22, 24, 27', foot: '6, 7, 8', line: '255, 179, 71', major: '255, 179, 71', text: '239, 230, 212', glow: '255, 179, 71', haze: 0.35 });
    // (one token unreadable keeps the default's; a haze past its ends is held to them)
    expect(inkOf((name) => (name === '--nm-chart-line' ? 'var(--nope)' : name === '--nm-chart-haze' ? '4' : '')).line).toBe(INK_DEFAULT.line);
    expect(inkOf((name) => (name === '--nm-chart-haze' ? '4' : '')).haze).toBe(1);
    expect(inkOf((name) => (name === '--nm-chart-haze' ? '-1' : '')).haze).toBe(0);
  });
  it('paints the stage in the ink it’s given, and in the default’s again after', () => {
    const frame = stageFrame({ w: 600, h: 400 });
    const view = stageView({ range: 120000 });
    const colours = (ink) => {
      const { doc } = fakeDocument();
      const seen = new Set();
      const canvas = doc.createElement('canvas');
      const g = canvas.getContext('2d');
      const real = canvas.getContext;
      canvas.getContext = () =>
        new Proxy(g, {
          set(target, key, value) {
            if (key === 'fillStyle' || key === 'strokeStyle') seen.add(String(value));
            target[key] = value;
            return true;
          },
        });
      paintStage(canvas, { frame, view, grid: stageGrid(view, frame), dust: [], placed: [], horizon: horizonAt(view, frame), north: northOf(view), ink });
      canvas.getContext = real;
      return [...seen].join(' ');
    };
    const amber = inkOf((name) => ({ '--nm-chart-line': '#ffb347', '--nm-chart-major': '#ffb347', '--nm-chart-text': '#efe6d4', '--nm-chart-glow': '#ffb347' })[name] ?? '');
    expect(colours(amber)).toContain('255, 179, 71');
    expect(colours(amber)).not.toContain(INK_DEFAULT.major);
    expect(colours(undefined)).toContain(INK_DEFAULT.major);
    expect(colours(undefined)).not.toContain('255, 179, 71');
  });
});
