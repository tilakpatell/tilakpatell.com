import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RADAR_BRACKET_DEG, RADAR_FACES, RADAR_TILT, drawRadar, glyphOf } from './radarDraw';

// (Node has no canvas: a stand-in context that counts hostile chevrons, dots, squares, scale calls, text writes and colours)
const canvas = () => {
  const dots = [];
  const squares = [];
  const colours = new Set();
  const scales = [];
  const texts = [];
  let strokeRects = 0;
  let fillStyle = '';
  let lastMove = [0, 0];
  const g = new Proxy(
    {},
    {
      get: (_, k) =>
        k === 'arc'
          ? (x, y, r) => r < 4 && dots.push([x, y])
          : k === 'rect'
            ? (x, y, w) => w < 8 && squares.push([x, y])
            : k === 'moveTo'
              ? (x, y) => (lastMove = [x, y])
              : k === 'fill'
                ? () => (fillStyle === '#ff5a4a' || fillStyle === '#ff3b2f') && dots.push([...lastMove])
                : k === 'fillText'
                  ? (t, x, y) => texts.push([t, x, y])
                  : k === 'scale'
                    ? (sx, sy) => scales.push([sx, sy])
                    : k === 'strokeRect'
                      ? () => strokeRects++
                      : () => {},
      set: (_, k, v) => {
        if (k === 'fillStyle') fillStyle = v;
        if (/Style$/.test(k)) colours.add(v);
        return true;
      },
    },
  );
  return { dots, squares, colours, scales, texts, get strokeRects() { return strokeRects; }, width: 0, height: 0, clientWidth: 100, getContext: () => g };
};
// a canvas's computed style with these tokens on it
const styled = (tokens) => () => ({ fontFamily: 'monospace', getPropertyValue: (name) => tokens[name] ?? '' });
const point = (x, y) => ({ id: 'a', kind: 'hostile', x, y, up: 0, rim: false, lock: false });

describe('drawRadar', () => {
  const was = globalThis.getComputedStyle;
  beforeEach(() => {
    globalThis.getComputedStyle = () => ({ fontFamily: 'monospace' });
  });
  afterEach(() => {
    globalThis.getComputedStyle = was;
  });

  it('draws only the points in use, not the ones left in the list from a busier tick', () => {
    const cv = canvas();
    const points = [point(0.1, 0.1), point(0.2, 0.2), point(0.3, 0.3)];
    points.n = 1;
    drawRadar(cv, points, { range: 40, dpr: 1 });
    expect(cv.dots).toHaveLength(1);
  });
  it('sizes the canvas by its own box and the pixel ratio', () => {
    const cv = canvas();
    drawRadar(cv, [], { range: 160, dpr: 2 });
    expect(cv.width).toBe(200);
  });

  it('draws every face, its contacts dots (squares on a grid)', () => {
    for (const face of RADAR_FACES) {
      globalThis.getComputedStyle = styled({ '--radar-face': face });
      const cv = canvas();
      drawRadar(cv, [point(0.1, 0.1), point(-0.3, 0.2)], { range: 40, dpr: 1 });
      expect([face, face === 'grid' ? cv.squares.length : cv.dots.length]).toEqual([face, 2]);
      expect(cv.strokeRects).toBe(0);
    }
  });
  it('draws a tilted elliptical radar plane with swept 15-degree side brackets, amber lock brackets and separated range label', () => {
    expect(RADAR_TILT).toBe(0.72);
    expect(RADAR_BRACKET_DEG).toBe(15);
    const cv = canvas();
    drawRadar(cv, [{ ...point(0, 1), lock: true, rim: true }], { range: 40, dpr: 1 });
    expect(cv.scales).toContainEqual([1, RADAR_TILT]);
    // Foreshortened Y places a contact at (0, 1) closer to centre than full radius
    expect(cv.dots[0][1]).toBeGreaterThan(15);
    expect(cv.colours.has('#ffb347')).toBe(true);
    // Range label sits cleanly separated below the tilted elliptical rim (c=50, r=40, ry=28.8 -> rim=78.8)
    expect(cv.texts).toHaveLength(1);
    expect(cv.texts[0][2]).toBeGreaterThanOrEqual(50 + 40 * RADAR_TILT + 6);
  });
  it('takes its colours from the tokens, and the face it doesn’t know as rings', () => {
    globalThis.getComputedStyle = styled({ '--radar-face': 'teacup', '--radar-ring': '#123456', '--radar-ship': '#abcdef', '--radar-ink': '#fedcba' });
    const cv = canvas();
    drawRadar(cv, [point(0.1, 0.1)], { range: 40, dpr: 1 });
    expect(cv.dots).toHaveLength(1);
    expect([...cv.colours]).toEqual(expect.arrayContaining(['#123456', '#abcdef', '#fedcba', '#ff5a4a']));
  });
  it('keeps a hostile red in every face', () => {
    for (const face of RADAR_FACES) {
      globalThis.getComputedStyle = styled({ '--radar-face': face, '--radar-mark': '#00ff00' });
      const cv = canvas();
      drawRadar(cv, [point(0.1, 0.1)], { range: 40, dpr: 1 });
      expect(cv.colours.has('#ff5a4a')).toBe(true);
    }
  });
});

// (the HUD's cost, combat UI: a canvas's font set in a frame makes the browser work out the page's style there and
// then, and a size read in a frame lays it out; so neither is done in a draw, only when the look or the size changes)
describe('what a draw asks of the page', () => {
  const was = { cs: globalThis.getComputedStyle, ro: globalThis.ResizeObserver };
  let told = [];
  beforeEach(() => {
    globalThis.getComputedStyle = () => ({ fontFamily: 'monospace' });
    told = [];
    globalThis.ResizeObserver = class {
      constructor(f) {
        this.f = f;
      }
      observe(el) {
        told.push(() => this.f([{ target: el }]));
      }
    };
  });
  afterEach(() => {
    globalThis.getComputedStyle = was.cs;
    globalThis.ResizeObserver = was.ro;
  });
  // a canvas that counts its size read and its font set
  const counted = (width = 100) => {
    const n = { reads: 0, fonts: 0 };
    const g = new Proxy({}, { get: () => () => {}, set: (_, k) => (k === 'font' && n.fonts++, true) });
    const cv = {
      n,
      w: width,
      _width: 0,
      get width() {
        return this._width;
      },
      set width(v) {
        this._width = v;
      },
      height: 0,
      get clientWidth() {
        n.reads++;
        return this.w;
      },
      getContext: () => g,
    };
    return cv;
  };
  it('sets the font once, not at every draw', () => {
    const cv = counted();
    for (let i = 0; i < 5; i++) drawRadar(cv, [point(0.1, 0.1)], { range: 40, dpr: 1 });
    expect(cv.n.fonts).toBe(1);
  });
  it('reads its size where it is told of a resize, never in a draw after the first', () => {
    const cv = counted();
    drawRadar(cv, [], { range: 40, dpr: 1 });
    const first = cv.n.reads;
    for (let i = 0; i < 5; i++) drawRadar(cv, [], { range: 40, dpr: 1 });
    expect(cv.n.reads).toBe(first);
    cv.w = 120;
    told.at(-1)();
    const atResize = cv.n.reads;
    drawRadar(cv, [], { range: 40, dpr: 2 });
    expect(cv.n.reads).toBe(atResize);
    expect(cv.width).toBe(240);
  });
  it('sets the font again after the canvas is resized, which clears it', () => {
    const cv = counted();
    drawRadar(cv, [], { range: 40, dpr: 1 });
    cv.w = 120;
    told.at(-1)();
    drawRadar(cv, [], { range: 40, dpr: 1 });
    drawRadar(cv, [], { range: 40, dpr: 1 });
    expect(cv.n.fonts).toBe(2);
  });
});

// (lane 2, slice 3: a contact's side by its shape as well as its colour, so it reads without colour)
describe('a contact’s glyph', () => {
  it('is an inward chevron for a foe, a diamond for an ally, a ring for a neutral and a goal diamond for waypoints', () => {
    expect(['hostile', 'threat', 'ally', 'neutral'].map(glyphOf)).toEqual(['chevron', 'chevron', 'diamond', 'ring']);
    expect(new Set(['hostile', 'ally', 'neutral'].map(glyphOf)).size).toBe(3);
  });
  it('keeps waypoints as goal diamonds and pickups as dots', () => {
    expect([glyphOf('goal'), glyphOf('pickup'), glyphOf('anything')]).toEqual(['goal', 'dot', 'dot']);
  });
});
