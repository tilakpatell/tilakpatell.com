import { describe, expect, it } from 'vitest';
import { filterComments, formatComments, formatPrs, lastPages, parseArgs, truncateLines } from './coord.mjs';

describe('coord helpers', () => {
  it('computes only the tail pages of a large issue', () => {
    expect(lastPages(0, 25, 3)).toEqual([]);
    expect(lastPages(10, 25, 3)).toEqual([1]);
    expect(lastPages(2201, 25, 1)).toEqual([89]);
    expect(lastPages(2201, 25, 3)).toEqual([87, 88, 89]);
  });

  it('truncates long comment bodies with a pointer to fetch one comment', () => {
    const short = truncateLines('a\nb\nc', 5);
    expect(short).toEqual({ text: 'a\nb\nc', hidden: 0 });
    const long = truncateLines('1\n2\n3\n4\n5', 2);
    expect(long).toEqual({ text: '1\n2', hidden: 3 });
  });

  it('filters comments by area, indexOnly, or last N', () => {
    const list = [
      { id: 1, body: 'INDEX · live lanes\n- galaxy', updated_at: '2026-12-20T00:00:00Z' },
      { id: 2, body: 'CLAIM · galaxy · branch', updated_at: '2026-12-21T00:00:00Z' },
      { id: 3, body: 'CLAIM · tatooine · branch', updated_at: '2026-12-22T00:00:00Z' },
    ];
    expect(filterComments(list, { indexOnly: true }).map((c) => c.id)).toEqual([1]);
    expect(filterComments(list, { area: 'tatooine', last: 5 }).map((c) => c.id)).toEqual([1, 3]);
    expect(filterComments(list, { last: 2 }).map((c) => c.id)).toEqual([2, 3]);
  });

  it('formats comments compactly and notes hidden lines', () => {
    const out = formatComments([{ id: 42, updated_at: '2026-12-28T10:00:00Z', body: 'a\nb\nc\nd' }], { maxLines: 2 });
    expect(out).toContain('#42 · 2026-12-28 10:00');
    expect(out).toContain('+2 lines');
    expect(out).toContain('issues/comments/42');
  });

  it('formats open pull requests one line each', () => {
    const out = formatPrs([{ number: 3506, headRefName: 'fix/x', changedFiles: 4, title: 'Fix x' }]);
    expect(out).toBe('#3506 [fix/x] (4 files) Fix x');
  });

  it('parses CLI flags safely', () => {
    expect(parseArgs(['--area', 'galaxy', '--last', '5', '--lines', '8', '--pages', '99'])).toMatchObject({
      area: 'galaxy', last: 5, lines: 8, pages: 10,
    });
    expect(parseArgs(['--prs', '--index', '--body'])).toMatchObject({ prs: true, indexOnly: true, body: true });
  });
});
