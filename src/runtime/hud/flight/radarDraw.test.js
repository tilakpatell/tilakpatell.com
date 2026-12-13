import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RADAR_FACES, drawRadar, glyphOf } from './radarDraw';

// (Node has no canvas: a stand-in context that counts the dots drawn, each an arc of 2.6 or 3.6 round)
// (and the squares a grid's contacts are, and every colour it was given)
const canvas = () => {
  const dots = [];
  const squares = [];
  const colours = new Set();
  const g = new Proxy({}, { get: (_, k) => (k === 'arc' ? (x, y, r) => r < 4 && dots.push([x, y]) : k === 'rect' ? (x, y, w) => w < 8 && squares.push([x, y]) : () => {}), set: (_, k, v) => (/Style$/.test(k) && colours.add(v), true) });
  return { dots, squares, colours, width: 0, height: 0, clientWidth: 100, getContext: () => g };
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
    }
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

// (lane 2, slice 3: a contact's side by its shape as well as its colour, so it reads without colour)
describe('a contact’s glyph', () => {
  it('is a dot for a foe, a diamond for an ally and a ring for a neutral, each its own', () => {
    expect(['hostile', 'threat', 'ally', 'neutral'].map(glyphOf)).toEqual(['dot', 'dot', 'diamond', 'ring']);
    expect(new Set(['hostile', 'ally', 'neutral'].map(glyphOf)).size).toBe(3);
  });
  it('keeps the way to go and a pickup as they were', () => {
    expect([glyphOf('goal'), glyphOf('pickup'), glyphOf('anything')]).toEqual(['dot', 'dot', 'dot']);
  });
});
