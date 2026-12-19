// The surface: one canvas, sized only when told of a resize, its ratio capped at 2, redrawn only when its strokes
// changed and at most twenty times a second, hidden from readers of the page.
import { describe, expect, it } from 'vitest';
import { createSurface, SURFACE } from './surface.js';
import { lookOf } from './look.js';

const fake = (w = 200, h = 100) => {
  const calls = [];
  const ctx = new Proxy(
    {},
    {
      get: (_, k) => (k === 'calls' ? calls : (...a) => calls.push([k, ...a])),
      set: (_, k, v) => (calls.push([`=${String(k)}`, v]), true),
    },
  );
  const attrs = {};
  const canvas = {
    clientWidth: w,
    clientHeight: h,
    width: 0,
    height: 0,
    getContext: () => ctx,
    setAttribute: (k, v) => (attrs[k] = v),
  };
  return { canvas, calls, attrs };
};
const list = [
  {
    role: 'ink',
    w: 1.5,
    run: [
      [0, 0],
      [10, 0],
    ],
  },
];
const look = lookOf({});

describe('the surface', () => {
  it('draws at most twenty times a second', () => {
    expect(SURFACE.hz).toBe(20);
  });

  it('is hidden from readers of the page and sized only on a resize, its ratio capped at 2', () => {
    const { canvas, attrs } = fake();
    const s = createSurface(canvas, { ratio: 3 });
    expect(attrs['aria-hidden']).toBe('true');
    expect(canvas.width).toBe(0);
    s.resize();
    expect([canvas.width, canvas.height]).toEqual([400, 200]);
  });

  it('draws a list once, and not again while it is the same', () => {
    const { canvas, calls } = fake();
    const s = createSurface(canvas, { ratio: 1 });
    s.resize();
    expect(s.draw(list, look, { at: [100, 50], now: 0 })).toBe(true);
    const n = calls.length;
    expect(
      s.draw(
        list.map((x) => ({ ...x })),
        look,
        { at: [100, 50], now: 1 },
      ),
    ).toBe(false);
    expect(calls.length).toBe(n);
  });

  it('waits a twentieth of a second between draws, and draws what changed once the time has come', () => {
    const { canvas } = fake();
    const s = createSurface(canvas, { ratio: 1 });
    s.resize();
    s.draw(list, look, { at: [0, 0], now: 0 });
    const moved = [
      {
        ...list[0],
        run: [
          [0, 0],
          [12, 0],
        ],
      },
    ];
    expect(s.draw(moved, look, { at: [0, 0], now: 0.02 })).toBe(false);
    expect(s.draw(moved, look, { at: [0, 0], now: 0.05 })).toBe(true);
  });

  it('clears its canvas and scales to its ratio before it paints', () => {
    const { canvas, calls } = fake();
    const s = createSurface(canvas, { ratio: 2 });
    s.resize();
    s.draw(list, look, { at: [0, 0], now: 0 });
    expect(calls[0]).toEqual(['setTransform', 1, 0, 0, 1, 0, 0]);
    expect(calls[1]).toEqual(['clearRect', 0, 0, 400, 200]);
    expect(calls[2]).toEqual(['setTransform', 2, 0, 0, 2, 0, 0]);
  });

  it('draws again after a resize, whatever the list', () => {
    const { canvas } = fake();
    const s = createSurface(canvas, { ratio: 1 });
    s.resize();
    s.draw(list, look, { at: [0, 0], now: 0 });
    s.resize();
    expect(s.draw(list, look, { at: [0, 0], now: 1 })).toBe(true);
  });

  it('draws nothing while it is not shown', () => {
    const { canvas, calls } = fake(0, 0);
    const s = createSurface(canvas, { ratio: 1 });
    s.resize();
    expect(s.draw(list, look, { at: [0, 0], now: 0 })).toBe(false);
    expect(calls).toEqual([]);
  });

  it('detects nested dash, tag, -0 normalisation and look changes without JSON.stringify', () => {
    const { canvas } = fake();
    const s = createSurface(canvas, { ratio: 1 });
    s.resize();
    expect(s.draw(list, look, { at: [0, 0], now: 0 })).toBe(true);
    expect(s.draw(list, look, { at: [-0, 0], now: 1 })).toBe(false);
    expect(s.draw([{ ...list[0], dash: [4, 2] }], look, { at: [0, 0], now: 2 })).toBe(true);
    expect(s.draw([{ ...list[0], dash: [4, 2], tag: 'contact' }], look, { at: [0, 0], now: 3 })).toBe(true);
    expect(s.draw([{ ...list[0], dash: [4, 2], tag: 'contact' }], { ...look, accent: '#ff0000' }, { at: [0, 0], now: 4 })).toBe(true);
  });
});
