import { describe, expect, it } from 'vitest';
import { census, seen, quantise, cellsOf, hitOf, depthOf, FLOOR_PX, GRID } from './hud-census.mjs';

const VIEW = { width: 400, height: 400 };
// a row as the in-page reader writes it (scripts/lib/combat-ui/page.mjs's readHud)
const row = (o = {}) => ({
  tag: 'div',
  cls: '',
  box: { x: 0, y: 0, w: 40, h: 40 },
  text: '',
  font: { family: 'Inter, sans-serif', size: 13, weight: 400 },
  color: 'rgb(255, 255, 255)',
  bg: 'rgba(0, 0, 0, 0)',
  border: { width: 0, color: 'rgba(0, 0, 0, 0)' },
  opacity: 1,
  visibility: 'visible',
  display: 'block',
  glass: false,
  textShadow: false,
  filter: false,
  mask: false,
  shadow: false,
  anim: [],
  kbd: false,
  icon: false,
  canvas: false,
  ...o,
});

describe('seen', () => {
  it('keeps a row that draws something, and drops the faint, the hidden and the empty', () => {
    expect(seen(row({ text: 'Shields' }), VIEW)).toBe(true);
    expect(seen(row({ text: 'Shields', opacity: 0.05 }), VIEW)).toBe(false);
    expect(seen(row({ text: 'Shields', visibility: 'hidden' }), VIEW)).toBe(false);
    expect(seen(row({ text: 'Shields', display: 'none' }), VIEW)).toBe(false);
    expect(seen(row({ text: 'Shields', box: { x: 500, y: 0, w: 40, h: 40 } }), VIEW)).toBe(false);
    expect(seen(row({ text: 'Shields', box: { x: 0, y: 0, w: 0, h: 40 } }), VIEW)).toBe(false);
    // an empty wrapper with nothing of its own draws nothing
    expect(seen(row(), VIEW)).toBe(false);
    expect(seen(row({ bg: 'rgba(10, 10, 10, 0.8)' }), VIEW)).toBe(true);
    expect(seen(row({ border: { width: 1, color: 'rgb(255, 255, 255)' } }), VIEW)).toBe(true);
    expect(seen(row({ icon: true }), VIEW)).toBe(true);
    expect(seen(row({ canvas: true }), VIEW)).toBe(true);
  });
});

describe('quantise', () => {
  it('puts near colours in one bin and drops the clear', () => {
    expect(quantise('rgb(255, 255, 255)')).toBe(quantise('rgb(250, 252, 249)'));
    expect(quantise('rgb(255, 0, 0)')).not.toBe(quantise('rgb(0, 255, 0)'));
    expect(quantise('rgba(255, 255, 255, 0.02)')).toBe(null);
    expect(quantise('transparent')).toBe(null);
    expect(quantise('color(srgb 1 0.6 0)')).toBe(quantise('rgb(255, 153, 0)'));
  });
});

describe('cellsOf', () => {
  it('names the cells of a 3 × 3 grid a box reaches', () => {
    expect(cellsOf([{ x: 0, y: 0, w: 10, h: 10 }], VIEW)).toEqual(['top-left']);
    expect(cellsOf([{ x: 190, y: 190, w: 20, h: 20 }], VIEW)).toEqual(['middle']);
    expect(cellsOf([{ x: 0, y: 390, w: 400, h: 10 }], VIEW)).toEqual(['bottom-left', 'bottom', 'bottom-right']);
  });
});

describe('census', () => {
  it('counts nothing on an empty screen', () => {
    const c = census([], VIEW);
    expect(c.rows).toBe(0);
    expect(c.cover).toBe(0);
    expect(c.coverMiddle).toBe(0);
    expect(c.cells).toEqual([]);
    expect(c.smallestPx).toBe(null);
  });

  it('measures the union of the boxes, not their sum, on the grid', () => {
    // two 40 × 40 boxes overlapping by half: 40 × 60 = 2400 of 160000
    const c = census([row({ text: 'a', box: { x: 0, y: 0, w: 40, h: 40 } }), row({ text: 'b', box: { x: 0, y: 20, w: 40, h: 40 } })], VIEW);
    expect(c.cover).toBeCloseTo(2400 / 160000, 4);
    expect(GRID).toBe(4);
  });

  it('measures the middle half: the centred box half as wide and half as tall', () => {
    // a 100 × 100 box on the grid at the middle covers the middle (200 × 200) by a quarter
    const c = census([row({ bg: 'rgba(0,0,0,0.8)', box: { x: 152, y: 152, w: 100, h: 100 } })], VIEW);
    expect(c.coverMiddle).toBeCloseTo(0.25, 4);
    expect(c.cells).toEqual(['middle']);
  });

  it('clips a box to the view', () => {
    const c = census([row({ text: 'x', box: { x: -20, y: -20, w: 40, h: 40 } })], VIEW);
    expect(c.cover).toBeCloseTo(400 / 160000, 4);
  });

  it('counts panels, words, key caps, icons and canvases', () => {
    const rows = [
      row({ bg: 'rgba(12, 14, 18, 0.84)' }),
      row({ border: { width: 1, color: 'rgba(255,255,255,0.1)' } }),
      row({ text: 'Shields 60%', glass: true }),
      row({ tag: 'kbd', text: 'E', kbd: true, glass: true }),
      row({ tag: 'svg', icon: true }),
      row({ tag: 'canvas', canvas: true }),
    ];
    const c = census(rows, VIEW);
    expect(c.panels).toBe(2);
    expect(c.textThings).toBe(2);
    expect(c.words).toBe(3);
    expect(c.keyCaps).toBe(1);
    expect(c.icons).toBe(1);
    expect(c.canvases).toBe(1);
  });

  it('counts the type sizes, faces, weights and colours on screen at once', () => {
    const rows = [
      row({ text: 'A', font: { family: '"Inter", sans-serif', size: 12, weight: 400 }, color: 'rgb(255,255,255)' }),
      row({ text: 'B', font: { family: 'Inter, sans-serif', size: 13, weight: 600 }, color: 'rgb(254,254,254)' }),
      row({ text: '12', font: { family: 'JetBrains Mono, monospace', size: 13, weight: 400 }, color: 'rgb(255,80,60)' }),
      row({ bg: 'rgba(0,0,0,0.8)', border: { width: 1, color: 'rgb(0,200,255)' } }),
    ];
    const c = census(rows, VIEW);
    expect(c.typeSizes).toEqual([12, 13]);
    expect(c.faces).toEqual(['inter', 'jetbrains mono']);
    expect(c.weights).toEqual([400, 600]);
    // ink white, ink red, the border's blue: three
    expect(c.colours).toBe(3);
  });

  it('finds the smallest type and every run under the house floor', () => {
    expect(FLOOR_PX).toBeCloseTo(11.2, 5);
    const rows = [row({ text: 'tiny', cls: 'fc-unit', font: { family: 'Inter', size: 9, weight: 400 } }), row({ text: 'fine', font: { family: 'Inter', size: 12, weight: 400 } }), row({ text: 'edge', font: { family: 'Inter', size: 11.2, weight: 400 } })];
    const c = census(rows, VIEW);
    expect(c.smallestPx).toBe(9);
    // (named by where it is, not by its words)
    expect(c.underFloor).toEqual([{ what: 'div.fc-unit', px: 9 }]);
  });

  it('finds text bare over the picture: no glass under it and no shadow', () => {
    const rows = [row({ text: 'bare', tag: 'span', cls: 'universe-lock-tag' }), row({ text: 'on glass', glass: true }), row({ text: 'shadowed', textShadow: true }), row({ text: 'own glass', bg: 'rgba(0,0,0,0.8)' })];
    const c = census(rows, VIEW);
    expect(c.bareText).toEqual(['span.universe-lock-tag']);
  });

  it('lists what carries a filter, a mask, a shadow or a running animation', () => {
    const rows = [row({ text: 'a', cls: 'universe-warn', anim: ['pulse'] }), row({ bg: 'rgba(0,0,0,0.8)', cls: 'panel', filter: true, shadow: true }), row({ icon: true, cls: 'ring', mask: true })];
    const c = census(rows, VIEW);
    expect(c.animating).toEqual([{ what: 'div.universe-warn', names: ['pulse'] }]);
    expect(c.filters).toBe(1);
    expect(c.masks).toBe(1);
    expect(c.shadows).toBe(1);
  });

  it('drops rows that are not seen before counting', () => {
    const c = census([row({ text: 'gone', opacity: 0 }), row({ text: 'here' })], VIEW);
    expect(c.rows).toBe(1);
    expect(c.words).toBe(1);
  });
});

describe('the five plain fields', () => {
  it('reads the press from a pad that reaches past the drawing, else the box', () => {
    const box = { x: 10, y: 10, w: 20, h: 20 };
    expect(hitOf(row({ box }))).toEqual(box);
    expect(hitOf(row({ box, hit: { x: 6, y: 2, w: 28, h: 36 } }))).toEqual({ x: 6, y: 2, w: 28, h: 36 });
  });
  it('nests by parent, not by geometry, and takes a loop or a stray index as a root', () => {
    expect(depthOf([row(), row({ parent: 0 }), row({ parent: 1 }), row({ parent: 0 })])).toEqual([0, 1, 2, 1]);
    expect(depthOf([row({ parent: 9 }), row({ parent: 1 })])).toEqual([0, 0]);
    // (a loop ends: one of the two is taken as the root)
    expect(depthOf([row({ parent: 1 }), row({ parent: 0 })]).sort()).toEqual([0, 1]);
  });
  it('counts the pads that reach past their drawing and the deepest nesting, and rows without the fields as before', () => {
    const plain = census([row({ text: 'go' })], VIEW);
    expect(plain.hitPads).toBe(0);
    expect(plain.depth).toBe(0);
    const c = census(
      [
        row({ bg: 'rgb(0, 0, 0)', role: 'group', borderRadius: '8px', borderStyle: 'solid' }),
        row({ parent: 0, text: 'close', role: 'button', box: { x: 10, y: 10, w: 12, h: 12 }, hit: { x: 6, y: 2, w: 20, h: 28 } }),
        row({ parent: 0, text: 'ok', box: { x: 30, y: 10, w: 12, h: 12 }, hit: { x: 30, y: 10, w: 12, h: 12 } }),
      ],
      VIEW,
    );
    expect(c.hitPads).toBe(1);
    expect(c.depth).toBe(1);
    expect(c.rows).toBe(3);
  });
});
