// How the list is set on its pages, as plain numbers (no three.js, no
// canvas): ./document.js draws what these say. The list hangs three pages
// wide and is read from across the island, so its type is as large as its
// pages allow: it takes the pages it took at Word's own size (49 lines to a
// page, so the tour's camera still frames them all), and on those pages the
// lines are spread to fill the sheet. A short list is set large; a list
// that filled its pages before is a little larger for the narrower margins.
//
// And where the lines are short (a list of things mostly is), a page is set
// in two columns, as Word will, and the type is larger again: half the rows.
//
// PAGE → the sheet, in canvas pixels (A4 at 150 to the inch)
// layout(count, columns = 1) → { pages, columns, rows, perPage, line, size,
//   bullet, indent, column }: how many pages `count` lines take, the columns
//   and rows of a page and so its lines, the pitch of a line, the type's
//   size, the bullet's and the indent's to match, and a column's width
// columnsFor(widths) → 1 or 2: the columns to set lines in, given each
//   line's width at a type size of one pixel (so, in ems): two where nine
//   lines in ten fit a column whole at the larger size two columns give
// pageOf(layout, count, p) → { first, count }: the lines page p holds
// slot(layout, i) → { col, row }: where on its page the page's i-th line goes
//   (down the first column, then the second)

export const PAGE = { w: 1240, h: 1754, marginX: 112, top: 112, foot: 92, gutter: 56, wordPerPage: 49, maxSize: 46 };
const LEADING = 1.28; // a line's pitch over its type's size

export function layout(count, columns = 1) {
  const n = Math.max(0, Math.floor(count) || 0);
  const cols = columns === 2 ? 2 : 1;
  const pages = Math.max(1, Math.ceil(n / PAGE.wordPerPage));
  const rows = Math.max(1, Math.ceil(Math.ceil(n / pages) / cols));
  const room = PAGE.h - PAGE.top - PAGE.foot;
  const line = Math.min(Math.floor(room / rows), Math.round(PAGE.maxSize * LEADING));
  const size = Math.min(PAGE.maxSize, Math.floor(line / LEADING));
  const column = (PAGE.w - PAGE.marginX * 2 - PAGE.gutter * (cols - 1)) / cols;
  return { pages, columns: cols, rows, perPage: rows * cols, line, size, bullet: size * 0.18, indent: size * (cols === 2 ? 1.1 : 2.3), column };
}

const FIT = 0.9; // the share of lines that must fit a column whole before a page is set in two

export function columnsFor(widths) {
  const two = layout(widths.length, 2);
  if (two.size <= layout(widths.length, 1).size) return 1;
  // (a line's own room: its column, less the indent and the bullet before it)
  const room = two.column - two.indent - two.size * 1.25;
  const fit = widths.filter((w) => w * two.size <= room).length;
  return widths.length > 0 && fit >= widths.length * FIT ? 2 : 1;
}

export const slot = (l, i) => ({ col: Math.floor(i / l.rows), row: i % l.rows });

export function pageOf(l, count, p) {
  const first = p * l.perPage;
  return { first, count: Math.max(0, Math.min(l.perPage, count - first)) };
}
