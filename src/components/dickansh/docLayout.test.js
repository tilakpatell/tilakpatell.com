import { describe, expect, it } from 'vitest';
import { PAGE, columnsFor, layout, pageOf, slot } from './docLayout';

describe('the list’s pages', () => {
  it('gives a short list one page and the largest type', () => {
    const l = layout(8);
    expect(l.pages).toBe(1);
    expect(l.size).toBe(PAGE.maxSize);
    expect(l.perPage).toBeGreaterThanOrEqual(8);
  });

  it('never takes more pages than the list did at Word’s own size', () => {
    for (const n of [1, 49, 50, 93, 98, 99, 120, 147, 148, 300]) expect(layout(n).pages).toBe(Math.max(1, Math.ceil(n / 49)));
  });

  it('never sets the type smaller than it was', () => {
    for (let n = 0; n <= 400; n++) expect(layout(n).size).toBeGreaterThanOrEqual(24);
  });

  it('sets the type as large as the fullest page allows', () => {
    // 93 lines on two pages: 47 to a page, where 49 fitted before
    const l = layout(93);
    expect(l.pages).toBe(2);
    expect(l.perPage).toBe(47);
    expect(l.line * l.perPage).toBeLessThanOrEqual(PAGE.h - PAGE.top - PAGE.foot);
    // (the largest whole pitch that fits: one pixel more to a line and they wouldn't)
    expect((l.line + 1) * l.perPage).toBeGreaterThan(PAGE.h - PAGE.top - PAGE.foot);
    // and 110 on three: 37 to a page, a good deal larger
    expect(layout(110).size).toBeGreaterThan(layout(147).size * 1.25);
  });

  it('fits every line on a page', () => {
    for (let n = 1; n <= 400; n++) {
      const l = layout(n);
      expect(l.perPage * l.pages).toBeGreaterThanOrEqual(n);
      expect(l.line * l.perPage).toBeLessThanOrEqual(PAGE.h - PAGE.top - PAGE.foot);
    }
  });

  it('says which lines a page holds', () => {
    const l = layout(93);
    expect(pageOf(l, 93, 0)).toEqual({ first: 0, count: 47 });
    expect(pageOf(l, 93, 1)).toEqual({ first: 47, count: 46 });
    expect(pageOf(layout(0), 0, 0)).toEqual({ first: 0, count: 0 });
  });

  it('sets short lines in two columns, and so larger', () => {
    const one = layout(147);
    const two = layout(147, 2);
    expect(two.pages).toBe(one.pages);
    expect(two.rows).toBe(25);
    expect(two.perPage).toBe(50);
    expect(two.size).toBeGreaterThan(one.size * 1.8);
    expect(two.column * 2 + PAGE.gutter).toBe(PAGE.w - PAGE.marginX * 2);
    // a list of things: a dozen letters a line (about half an em a letter)
    expect(columnsFor(Array(147).fill(6))).toBe(2);
    // sentences: sixty letters a line
    expect(columnsFor(Array(147).fill(30))).toBe(1);
    // a few long lines among short ones are cut short as they always were; many are not
    expect(columnsFor([...Array(140).fill(6), ...Array(7).fill(30)])).toBe(2);
    expect(columnsFor([...Array(100).fill(6), ...Array(47).fill(30)])).toBe(1);
    // nothing to gain where the type is already as large as it goes
    expect(columnsFor(Array(8).fill(6))).toBe(1);
    expect(columnsFor([])).toBe(1);
  });

  it('runs down the first column, then the second', () => {
    const l = layout(147, 2);
    expect(slot(l, 0)).toEqual({ col: 0, row: 0 });
    expect(slot(l, 24)).toEqual({ col: 0, row: 24 });
    expect(slot(l, 25)).toEqual({ col: 1, row: 0 });
    expect(slot(layout(93), 46)).toEqual({ col: 0, row: 46 });
  });
});
