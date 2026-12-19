import { describe, expect, it } from 'vitest';
import { contrast, controls, counts, frames, nesting, ratio, sheet } from './counts.mjs';

const view = { width: 1000, height: 500, touch: false };
const touch = { ...view, touch: true };
const row = (o) => ({ tag: 'div', cls: '', root: '.x', box: { x: 0, y: 0, w: 10, h: 10 }, text: '', font: { family: 'Inter', size: 13, weight: 400 }, color: 'rgb(255, 255, 255)', bg: 'rgba(0, 0, 0, 0)', border: { width: 0, color: 'rgba(0, 0, 0, 0)' }, opacity: 1, visibility: 'visible', display: 'block', glass: false, textShadow: false, filter: false, mask: false, shadow: false, anim: [], kbd: false, icon: false, canvas: false, ...o });

describe('controls', () => {
  const rows = [
    row({ tag: 'button', text: 'Ship', box: { x: 0, y: 0, w: 80, h: 40 } }),
    row({ tag: 'a', text: 'Site', box: { x: 0, y: 50, w: 30, h: 20 } }),
    row({ tag: 'div', cls: 'pause-tab', text: 'Map', box: { x: 0, y: 80, w: 60, h: 48 } }),
    row({ tag: 'span', text: 'just words', box: { x: 0, y: 140, w: 60, h: 10 } }),
    row({ tag: 'span', cls: 'hud-pause-tab-word', text: 'Map', box: { x: 0, y: 90, w: 20, h: 10 } }),
    row({ tag: 'kbd', cls: 'hud-cap hud-pause-chip-key', text: 'Esc', box: { x: 0, y: 160, w: 20, h: 10 } }),
    row({ tag: 'button', text: 'hidden', opacity: 0, box: { x: 0, y: 200, w: 10, h: 10 } }),
  ];
  it('counts what can be pressed, by tag and class, and not what is unseen', () => {
    expect(controls(rows, view).count).toBe(3);
  });
  it('holds them to 36 px with a mouse and 44 by touch', () => {
    expect(controls(rows, view).under.map((u) => u.what)).toEqual(['a']);
    expect(controls(rows, touch).under.map((u) => u.what)).toEqual(['button', 'a']);
    expect(controls(rows, touch).floor).toBe(44);
  });
});

describe('nesting', () => {
  it('finds the deepest run of framed boxes, one inside another', () => {
    const rows = [
      row({ bg: 'rgba(0, 0, 0, 0.8)', box: { x: 0, y: 0, w: 500, h: 400 } }),
      row({ border: { width: 1, color: 'rgb(255, 255, 255)' }, box: { x: 10, y: 10, w: 200, h: 200 } }),
      row({ bg: 'rgb(20, 20, 20)', box: { x: 20, y: 20, w: 50, h: 50 } }),
      row({ bg: 'rgb(20, 20, 20)', box: { x: 600, y: 20, w: 50, h: 50 } }),
      row({ box: { x: 30, y: 30, w: 10, h: 10 }, text: 'unframed' }),
    ];
    expect(nesting(rows, view)).toBe(3);
  });
  it('counts a box drawn twice at one place once', () => {
    const b = { x: 0, y: 0, w: 100, h: 100 };
    expect(nesting([row({ bg: 'rgb(0,0,0)', box: b }), row({ bg: 'rgb(0,0,0)', box: { ...b } })], view)).toBe(1);
  });
  it('is 0 with nothing framed', () => {
    expect(nesting([row({ text: 'a' })], view)).toBe(0);
  });
});

describe('frames', () => {
  it('says which fields the rows lack, and counts nothing it cannot read', () => {
    expect(frames([row({ bg: 'rgb(0,0,0)' })], view)).toEqual({ radii: null, borders: null, lacking: ['radius', 'borderStyle'] });
  });
  it('counts distinct radii and border styles once the rows carry them', () => {
    const rows = [row({ bg: 'rgb(0,0,0)', radius: '4px', borderStyle: 'solid', border: { width: 1, color: 'rgb(9,9,9)' } }), row({ bg: 'rgb(0,0,0)', radius: '8px', borderStyle: 'dashed', border: { width: 1, color: 'rgb(9,9,9)' } }), row({ bg: 'rgb(0,0,0)', radius: '4px' })];
    expect(frames(rows, view)).toEqual({ radii: ['4px', '8px'], borders: ['dashed', 'solid'], lacking: [] });
  });
});

describe('contrast', () => {
  it('is 21 for white on black', () => {
    expect(ratio([255, 255, 255], [0, 0, 0])).toBeCloseTo(21, 5);
  });
  it('lays a see-through box over the boxes under it, not over black', () => {
    const rows = [row({ bg: 'rgb(255, 255, 255)', box: { x: 0, y: 0, w: 500, h: 400 } }), row({ tag: 'kbd', bg: 'rgba(0, 0, 0, 0.1)', text: 'Esc', color: 'rgb(0, 0, 0)', box: { x: 10, y: 10, w: 30, h: 20 } })];
    expect(contrast(rows, view).lowest).toBeGreaterThan(15);
  });
  it('reads a run against the smallest panel under it, laid over black', () => {
    const rows = [
      row({ bg: 'rgb(255, 255, 255)', box: { x: 0, y: 0, w: 500, h: 400 } }),
      row({ bg: 'rgb(0, 0, 0)', box: { x: 10, y: 10, w: 100, h: 100 } }),
      row({ text: 'dim', color: 'rgba(255, 255, 255, 0.3)', box: { x: 20, y: 20, w: 30, h: 12 } }),
      row({ text: 'grey on white', color: 'rgb(170, 170, 170)', box: { x: 200, y: 200, w: 30, h: 12 } }),
      row({ text: 'bare', box: { x: 800, y: 20, w: 30, h: 12 } }),
    ];
    const c = contrast(rows, view);
    expect(c.runs).toHaveLength(2);
    expect(c.under).toBe(2);
    expect(c.lowest).toBeLessThan(3);
    expect(c.runs[0].text).toBe('grey on white');
  });
  it('takes no box that comes after the run in the page for its ground, though it overlaps it', () => {
    const rows = [row({ bg: 'rgb(7, 26, 46)', box: { x: 0, y: 0, w: 500, h: 400 } }), row({ tag: 'button', bg: 'rgb(92, 184, 255)', box: { x: 10, y: 10, w: 170, h: 40 } }), row({ tag: 'kbd', text: 'Esc', color: 'rgb(2, 18, 31)', box: { x: 20, y: 20, w: 33, h: 19 } }), row({ tag: 'button', bg: 'rgb(22, 29, 38)', box: { x: 10, y: 5, w: 77, h: 40 } })];
    expect(contrast(rows, view).lowest).toBeGreaterThan(7);
  });
  it('lays the boxes over the page’s own background where it is given: a light page is not black', () => {
    const rows = [row({ bg: 'rgba(255, 255, 255, 0.5)', box: { x: 0, y: 0, w: 500, h: 400 } }), row({ text: 'Projects', color: 'rgb(20, 20, 20)', box: { x: 10, y: 10, w: 60, h: 14 } })];
    expect(contrast(rows, view).lowest).toBeLessThan(5);
    expect(contrast(rows, view, 'rgb(250, 250, 248)').lowest).toBeGreaterThan(15);
  });
  it('is null with no text over a panel', () => {
    expect(contrast([row({ text: 'bare' })], view)).toEqual({ lowest: null, under: 0, runs: [] });
  });
});

describe('sheet', () => {
  it('takes the largest painted box, its share, what shows through it and what of the screen is uncovered', () => {
    const rows = [row({ cls: 'pause', bg: 'rgba(10, 10, 10, 0.84)', filter: true, box: { x: 0, y: 0, w: 500, h: 500 } }), row({ bg: 'rgba(0,0,0,0.2)', box: { x: 600, y: 0, w: 400, h: 500 } })];
    const s = sheet(rows, view);
    expect(s.what).toBe('div.pause');
    expect(s.share).toBe(0.5);
    expect(s.seeThrough).toBe(0.16);
    expect(s.blurred).toBe(true);
    expect(s.pictureShows).toBe(0.5);
  });
  it('is null with nothing painted', () => {
    expect(sheet([row({ text: 'a' })], view)).toBe(null);
  });
});

describe('counts', () => {
  it('gives all five for one picture', () => {
    expect(Object.keys(counts([row({ tag: 'button', text: 'a', bg: 'rgb(0,0,0)', box: { x: 0, y: 0, w: 50, h: 50 } })], view))).toEqual(['controls', 'nesting', 'frames', 'contrast', 'sheet']);
  });
});
