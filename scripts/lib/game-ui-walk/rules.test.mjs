import { describe, expect, it } from 'vitest';
import { backLevel, capFits, contrast, deadEnds, focusVisible, gapBetween, hitFindings, keptState, readingOrder, reachSummary, wordsTable } from './rules.mjs';

const box = (left, top, width = 40, height = 40) => ({ left, top, right: left + width, bottom: top + height, width, height });

describe('reading order', () => {
  it('takes left to right along a row, then the next row down', () => {
    const r = readingOrder([box(0, 0), box(50, 0), box(100, 0), box(0, 60), box(50, 60)]);
    expect(r.inOrder).toBe(true);
    expect(r.breaks).toEqual([]);
  });
  it('calls a step back up, or back left in a row, a break', () => {
    const r = readingOrder([box(0, 0), box(0, 60), box(50, 0), box(100, 60), box(50, 60)]);
    expect(r.inOrder).toBe(false);
    expect(r.breaks.map((b) => b.at)).toEqual([2, 4]);
  });
  it('holds a row a little out of line as one row', () => {
    expect(readingOrder([box(0, 0), box(50, 6), box(100, 2)]).inOrder).toBe(true);
  });
  it('lets a column beside a column read top to bottom first', () => {
    // (a tall control on the left beside two stacked: left, then right top, then right bottom)
    expect(readingOrder([box(0, 0, 40, 100), box(50, 0), box(50, 60)]).inOrder).toBe(true);
  });
  it('has nothing to say of fewer than two', () => {
    expect(readingOrder([]).inOrder).toBe(true);
    expect(readingOrder([box(0, 0)]).inOrder).toBe(true);
  });
});

describe('reach', () => {
  it('names every control never reached, by its words, and counts the moves to each', () => {
    const all = [{ id: 'a', words: 'Ship' }, { id: 'b', words: 'Cargo' }, { id: 'c', words: 'Back to flying' }];
    const s = reachSummary(all, ['a', 'b', 'a']);
    expect(s.reached).toBe(2);
    expect(s.of).toBe(3);
    expect(s.never).toEqual(['Back to flying']);
    expect(s.movesTo).toEqual({ a: 0, b: 1 });
  });
});

describe('a visible focus', () => {
  const px = (rgb, n) => {
    const out = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) out.set([...rgb, 255], i * 4);
    return out;
  };
  const paint = (buf, from, to, rgb) => {
    const out = Uint8Array.from(buf);
    for (let i = from; i < to; i++) out.set([...rgb, 255], i * 4);
    return out;
  };
  it('calls a bright ring on a dark glass visible', () => {
    const off = px([20, 24, 30], 400);
    const on = paint(off, 0, 60, [240, 240, 255]);
    const v = focusVisible({ off, off2: off, on });
    expect(v.verdict).toBe('visible');
    expect(v.contrast).toBeGreaterThan(3);
    expect(v.share).toBeCloseTo(0.15, 2);
  });
  it('calls no change at all no focus', () => {
    const off = px([20, 24, 30], 400);
    expect(focusVisible({ off, off2: off, on: off }).verdict).toBe('none');
  });
  it('calls a change under 3 to 1 faint', () => {
    const off = px([60, 60, 60], 400);
    const on = paint(off, 0, 100, [80, 80, 80]);
    expect(focusVisible({ off, off2: off, on }).verdict).toBe('faint');
  });
  it('calls a change to a sliver of the box small', () => {
    const off = px([0, 0, 0], 1000);
    const on = paint(off, 0, 5, [255, 255, 255]);
    expect(focusVisible({ off, off2: off, on }).verdict).toBe('small');
  });
  it('does not count what moved between two unfocused shots (the picture behind)', () => {
    const off = px([0, 0, 0], 400);
    const off2 = paint(off, 0, 200, [255, 255, 255]);
    const on = paint(off2, 0, 200, [0, 0, 0]);
    expect(focusVisible({ off, off2, on }).verdict).toBe('none');
  });
  it('measures contrast as WCAG does', () => {
    expect(contrast([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 0);
    expect(contrast([255, 255, 255], [255, 255, 255])).toBeCloseTo(1, 5);
  });
});

describe('back one level', () => {
  it('names one level back, everything at once, nothing, and deeper', () => {
    expect(backLevel(2, 1)).toBe('one');
    expect(backLevel(1, 0)).toBe('one');
    expect(backLevel(3, 0)).toBe('all');
    expect(backLevel(2, 2)).toBe('none');
    expect(backLevel(1, 2)).toBe('deeper');
  });
});

describe('dead ends', () => {
  it('names each hand with no way out', () => {
    expect(deadEnds({ keys: true, pad: false, touch: true })).toEqual(['pad']);
    expect(deadEnds({ keys: true, pad: true, touch: true })).toEqual([]);
  });
  it('leaves out a hand not tried', () => {
    expect(deadEnds({ keys: false, pad: null })).toEqual(['keys']);
  });
});

describe('the cap of the hand', () => {
  it('lets a key cap stand with the keys, and a pad cap not', () => {
    expect(capFits('Esc', 'keys').fits).toBe(true);
    expect(capFits('Start', 'keys').fits).toBe(false);
    expect(capFits('RB', 'keys').why).toMatch(/pad/);
  });
  it('lets a pad cap stand with a pad, and a key cap not', () => {
    expect(capFits('Start', 'pad', 'xbox').fits).toBe(true);
    expect(capFits('Esc', 'pad', 'xbox').fits).toBe(false);
    expect(capFits('Esc', 'pad', 'xbox').why).toMatch(/key/);
    expect(capFits('A', 'pad', 'xbox').fits).toBe(true);
  });
  it('calls an Xbox letter on a PlayStation pad a finding', () => {
    expect(capFits('A', 'pad', 'playstation').fits).toBe(false);
    expect(capFits('LB', 'pad', 'playstation').why).toMatch(/Xbox/);
    expect(capFits('✕', 'pad', 'playstation').fits).toBe(true);
    expect(capFits('Options', 'pad', 'playstation').fits).toBe(true);
  });
  it('calls a key or a pad cap on a touch screen a finding', () => {
    expect(capFits('Esc', 'touch').fits).toBe(false);
    expect(capFits('Start', 'touch').fits).toBe(false);
    expect(capFits('Ctrl K', 'touch').fits).toBe(false);
    expect(capFits('O', 'touch').fits).toBe(false);
  });
  it('lets a gesture or an on-screen button named in a cap stand by any hand', () => {
    for (const w of ['Drag', 'Tap', 'Two fingers', 'Boost', 'Big one']) {
      expect(capFits(w, 'touch').fits, w).toBe(true);
      expect(capFits(w, 'keys').fits, w).toBe(true);
      expect(capFits(w, 'pad', 'xbox').fits, w).toBe(true);
    }
  });
  it('reads a pair of keys, and the arrows, as either hand may', () => {
    expect(capFits('Ctrl+K', 'keys').fits).toBe(true);
    expect(capFits('Ctrl+K', 'pad', 'xbox').fits).toBe(false);
    expect(capFits('↑', 'pad', 'xbox').fits).toBe(true);
    expect(capFits('↑', 'keys').fits).toBe(true);
  });
});

describe('by touch', () => {
  it('finds a hit area under the floor and two closer than 8 px', () => {
    const f = hitFindings([{ words: 'Ship', box: box(0, 0, 60, 30) }, { words: 'Cargo', box: box(64, 0, 60, 48) }, { words: 'Map', box: box(200, 0, 60, 48) }], true);
    expect(f.under.map((u) => u.words)).toEqual(['Ship']);
    expect(f.close.map((c) => [c.a, c.b, c.gap])).toEqual([['Ship', 'Cargo', 4]]);
  });
  it('holds a mouse to 36 px', () => {
    expect(hitFindings([{ words: 'x', box: box(0, 0, 40, 40) }], false).under).toEqual([]);
  });
  it('measures the gap between two boxes, 0 when they cross', () => {
    expect(gapBetween(box(0, 0), box(50, 0))).toBe(10);
    expect(gapBetween(box(0, 0), box(20, 20))).toBe(0);
    expect(Math.round(gapBetween(box(0, 0), box(43, 44)))).toBe(5);
  });
});

describe('state kept', () => {
  it('names what came back different', () => {
    expect(keptState({ tab: 'map', page: null, scroll: 120, focus: 'Map' }, { tab: 'map', page: null, scroll: 121, focus: 'Map' })).toEqual([]);
    expect(keptState({ tab: 'ship', page: 'Crew', scroll: 300, focus: 'Crew' }, { tab: 'ship', page: 'Overview', scroll: 0, focus: 'Ship' })).toEqual(['page', 'scroll', 'focus']);
  });
});

describe('words', () => {
  it('gathers every name for one act, each with where it is', () => {
    const t = wordsTable([
      { act: 'out', words: 'Back to flying', where: 'map menu' },
      { act: 'out', words: 'Close', where: 'guide' },
      { act: 'out', words: 'Back to flying', where: 'galaxy menu' },
      { act: 'menu', words: 'Menu', where: 'map chip' },
    ]);
    expect(t).toEqual([
      { act: 'menu', names: [{ words: 'Menu', where: ['map chip'] }] },
      { act: 'out', names: [{ words: 'Back to flying', where: ['galaxy menu', 'map menu'] }, { words: 'Close', where: ['guide'] }] },
    ]);
  });
});
