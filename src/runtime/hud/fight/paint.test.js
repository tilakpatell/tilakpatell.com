// The painter, against a context that records its calls: casings under, lines over, one stroke a colour and weight,
// never a font, a filter or a shadow, never the page.
import { describe, expect, it } from 'vitest';
import { paint, expand } from './paint.js';
import { lookOf } from './look.js';
import { plotOf } from './plot.js';

const recorder = () => {
  const calls = [];
  const set = new Set();
  const ctx = new Proxy(
    {},
    {
      get: (_, k) => (k === 'calls' ? calls : (...a) => calls.push([k, ...a])),
      set: (_, k, v) => (set.add(k), calls.push([`=${String(k)}`, v]), true),
    },
  );
  return { ctx, calls, set };
};
const look = lookOf({ scale: 2 });

describe('the painter', () => {
  it('draws the casing under and the line over, round-ended, at the HUD’s scale', () => {
    const { ctx, calls } = recorder();
    paint(
      ctx,
      [
        {
          role: 'ink',
          w: 1.5,
          run: [
            [0, 0],
            [10, 0],
          ],
        },
      ],
      look,
      { at: [100, 50] },
    );
    const strokes = calls.filter((c) => c[0] === 'stroke');
    expect(strokes.length).toBe(2);
    const widths = calls.filter((c) => c[0] === '=lineWidth').map((c) => c[1]);
    expect(widths).toEqual([(1.5 + 2) * 2, 1.5 * 2]);
    const styles = calls.filter((c) => c[0] === '=strokeStyle').map((c) => c[1]);
    expect(styles).toEqual([look.casing, look.ink]);
    expect(calls).toContainEqual(['=lineCap', 'round']);
    expect(calls).toContainEqual(['moveTo', 100, 50]);
    expect(calls).toContainEqual(['lineTo', 120, 50]);
  });

  it('batches: one stroke a colour and weight, every casing before any line', () => {
    const { ctx, calls } = recorder();
    const list = plotOf({
      hull: 'xwing',
      damage: { engines: 0.1, wings: 0.4, guns: 1, shields: 1 },
      shields: 0.2,
      contacts: [
        { b: 10, r: 0.5, side: 'foe' },
        { b: 200, r: 0.3, side: 'friend' },
      ],
      state: 'critical',
    });
    paint(ctx, list, look, { at: [0, 0] });
    const strokes = calls.filter((c) => c[0] === 'stroke').length;
    expect(strokes).toBeLessThanOrEqual(10);
    const order = calls.filter((c) => c[0] === '=strokeStyle').map((c) => c[1]);
    const firstLine = order.findIndex((s) => s !== look.casing);
    expect(order.slice(firstLine).includes(look.casing)).toBe(false);
  });

  it('turns a bearing into the canvas’s angle: 0 up, clockwise', () => {
    const { ctx, calls } = recorder();
    paint(ctx, [{ role: 'ink', w: 1.5, arc: [0, 0, 10, 0, 90] }], lookOf({}), { at: [0, 0] });
    const arc = calls.find((c) => c[0] === 'arc');
    expect(arc[4]).toBeCloseTo(-Math.PI / 2, 6);
    expect(arc[5]).toBeCloseTo(0, 6);
  });

  it('dashes what is dashed, at the scale, and clears the dash after', () => {
    const { ctx, calls } = recorder();
    paint(ctx, [{ role: 'warn', w: 1.5, arc: [0, 0, 20, 0, 360], dash: [3, 3] }], look, { at: [0, 0] });
    expect(calls).toContainEqual(['setLineDash', [6, 6]]);
    expect(calls.at(-1)).toEqual(['setLineDash', []]);
  });

  it('fills a dot over its casing', () => {
    const { ctx, calls } = recorder();
    paint(ctx, [{ role: 'ink', dot: [0, 0, 1] }], lookOf({}), { at: [0, 0] });
    expect(calls.filter((c) => c[0] === 'fill').length).toBe(1);
    expect(calls).toContainEqual(['=fillStyle', lookOf({}).ink]);
  });

  it('paints an optional underlay fill before every casing and stroke', () => {
    const { ctx, calls } = recorder();
    paint(
      ctx,
      [{ role: 'faint', w: 1.5, ellipse: [0, 0, 56, 39], fill: 'rgb(5 9 16 / 0.54)' }],
      lookOf({}),
      { at: [0, 0] },
    );
    const fillIdx = calls.findIndex((c) => c[0] === 'fill');
    const firstStrokeIdx = calls.findIndex((c) => c[0] === 'stroke');
    expect(fillIdx).toBeGreaterThan(-1);
    expect(fillIdx).toBeLessThan(firstStrokeIdx);
    expect(calls).toContainEqual(['=fillStyle', 'rgb(5 9 16 / 0.54)']);
  });

  it('never sets a font, a filter or a shadow, and never reads the page', () => {
    const { ctx, set } = recorder();
    const list = [
      ...plotOf({ hull: 'falcon', damage: {}, shields: 0.6, contacts: [], state: 'fight' }),
      { role: 'accent', w: 1.5, glyph: 'p-salvo', at: [0, 0], size: 20 },
    ];
    paint(ctx, list, look, { at: [10, 10] });
    for (const k of set)
      expect([
        'font',
        'filter',
        'shadowBlur',
        'shadowColor',
        'shadowOffsetX',
        'shadowOffsetY',
        'globalCompositeOperation',
      ]).not.toContain(k);
  });

  it('refuses a colour the look does not have', () => {
    const { ctx } = recorder();
    expect(() =>
      paint(
        ctx,
        [
          {
            role: 'magenta',
            w: 1.5,
            run: [
              [0, 0],
              [1, 1],
            ],
          },
        ],
        look,
        { at: [0, 0] },
      ),
    ).toThrow();
  });
});

describe('a glyph expanded', () => {
  it('becomes runs and arcs at its place and size, in its role and weight', () => {
    const out = expand({ role: 'accent', w: 1.5, glyph: 'c-missile', at: [10, 0], size: 12 });
    expect(out.every((s) => s.role === 'accent' || s.dot)).toBe(true);
    const run = out.find((s) => s.runs).runs[0];
    expect(run[0]).toEqual([10, -4]); // (its diamond's top: −8 of 24, at half size, moved 10 right)
    expect(out.find((s) => s.dot).dot).toEqual([10, 0, 0.6]);
  });

  it('refuses a glyph it does not have', () => {
    expect(() => expand({ role: 'ink', w: 1.5, glyph: 'nothing', at: [0, 0], size: 12 })).toThrow();
  });
});
