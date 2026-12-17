// The count of a HUD on one picture: how much of the screen it takes and what it is made of, so that “cluttered”
// can be said as a number, before a change and after (the combat UI lane’s audit: scripts/combat-ui-shots.mjs,
// docs/superpowers/evidence/combat-ui/README.md). Pure: it is fed the rows the in-page reader writes
// (scripts/lib/combat-ui/page.mjs’s readHud, one row an element a player could see that is not the canvas) and
// knows nothing of a browser. Tested in hud-census.test.mjs, on rows made by hand.
//
//   seen(row, view)      → whether the row is on screen and draws something: opacity over 0.05 down its tree, not
//                          hidden, some area inside the view, and text, a background, a border, an icon or a canvas
//   quantise(css)        → a colour’s bin (8 steps a channel), or null for one that is clear
//   cellsOf(boxes, view) → the cells of a 3 × 3 grid the boxes reach, by name, top-left first
//   census(rows, view)   → the counts below, of the rows that are seen
//   hitOf(row)           → the box a press reaches: the row’s `hit` (a .hit-pad’s pad reaches past its drawing), else
//                          its box
//   depthOf(rows)        → each row’s nesting, by its `parent` (the index of the nearest row it sits in, or null),
//                          not guessed from geometry
//
// A row’s plain fields beside the counted ones (the game UX and UI lane’s ask, 7801551814): `role` (the element’s
// ARIA role, or null), `hit` (the press’s box, when a pad reaches past the drawing, else null), `parent`,
// `borderRadius` and `borderStyle` (as the page computes them). A row without them is counted as before.
//
// What is counted, for one picture:
//   cover, coverMiddle   the share of the screen the union of the boxes covers, on a GRID px grid; and the share of
//                        the middle (the centred box half the screen’s width and half its height), where the fight is
//   cells                the cells of a 3 × 3 grid that hold HUD
//   panels               boxes with a background or a border
//   textThings, words    the separate things that carry words (an element’s own text), and how many words
//   keyCaps, icons, canvases
//   typeSizes, faces, weights   the distinct type sizes (px), faces (the first family named) and weights on screen
//   colours              distinct colours of ink and borders, quantised
//   smallestPx, underFloor      the smallest type, and every run under the house floor (0.7 rem: FLOOR_PX), by
//                        the element it is in (tag.class), not by its words
//   bareText             the elements whose text is drawn bare over the picture: no glass under it (its own
//                        background or an ancestor’s inside the HUD) and no text shadow
//   animating, filters, masks, shadows   what runs an animation (by name), and how many carry a filter, a mask or a
//                        box shadow
//   hitPads, depth       the rows whose press reaches past their drawing, and the deepest nesting of rows on screen

export const GRID = 4;
export const FLOOR_PX = 0.7 * 16;
const FAINT = 0.05;
const CELLS = ['top-left', 'top', 'top-right', 'left', 'middle', 'right', 'bottom-left', 'bottom', 'bottom-right'];

// a CSS colour as [r, g, b, a] in 0…255 and 0…1, or null if it cannot be read
const parse = (css) => {
  if (!css || css === 'transparent' || css === 'none') return null;
  let m = /rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.]+%?))?\s*\)/.exec(css);
  if (m) {
    const a = m[4] == null ? 1 : m[4].endsWith('%') ? Number(m[4].slice(0, -1)) / 100 : Number(m[4]);
    return [Number(m[1]), Number(m[2]), Number(m[3]), a];
  }
  // (a colour written as color(srgb r g b / a), which getComputedStyle hands back for some colour-mix values)
  m = /color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\)/.exec(css);
  if (m) return [Number(m[1]) * 255, Number(m[2]) * 255, Number(m[3]) * 255, m[4] == null ? 1 : Number(m[4])];
  return null;
};

export function quantise(css) {
  const c = parse(css);
  if (!c || c[3] <= FAINT) return null;
  return c
    .slice(0, 3)
    .map((v) => Math.min(7, Math.round(v / 36.43)))
    .join('');
}

const painted = (css) => quantise(css) != null;
const hasBorder = (b) => Boolean(b && b.width > 0 && painted(b.color));
const ownText = (r) => (r.text ?? '').replace(/\s+/g, ' ').trim();

const clip = (b, view) => {
  const x0 = Math.max(0, b.x);
  const y0 = Math.max(0, b.y);
  const x1 = Math.min(view.width, b.x + b.w);
  const y1 = Math.min(view.height, b.y + b.h);
  return x1 > x0 && y1 > y0 ? { x0, y0, x1, y1 } : null;
};

export function seen(r, view) {
  if (!(r.opacity > FAINT) || r.visibility === 'hidden' || r.display === 'none') return false;
  if (!clip(r.box, view)) return false;
  return Boolean(ownText(r) || painted(r.bg) || hasBorder(r.border) || r.icon || r.canvas || r.kbd);
}

export function cellsOf(boxes, view) {
  const on = new Set();
  for (const b of boxes) {
    const c = clip(b, view);
    if (!c) continue;
    const cx0 = Math.floor((c.x0 / view.width) * 3);
    const cx1 = Math.min(2, Math.ceil((c.x1 / view.width) * 3) - 1);
    const cy0 = Math.floor((c.y0 / view.height) * 3);
    const cy1 = Math.min(2, Math.ceil((c.y1 / view.height) * 3) - 1);
    for (let y = cy0; y <= cy1; y++) for (let x = cx0; x <= cx1; x++) on.add(y * 3 + x);
  }
  return [...on].sort((a, b) => a - b).map((i) => CELLS[i]);
}

// the share of the view, and of its middle, that the union of the boxes covers, on the grid
const coverOf = (boxes, view) => {
  const gw = Math.ceil(view.width / GRID);
  const gh = Math.ceil(view.height / GRID);
  const grid = new Uint8Array(gw * gh);
  for (const b of boxes) {
    const c = clip(b, view);
    if (!c) continue;
    const x0 = Math.floor(c.x0 / GRID);
    const y0 = Math.floor(c.y0 / GRID);
    const x1 = Math.ceil(c.x1 / GRID);
    const y1 = Math.ceil(c.y1 / GRID);
    for (let y = y0; y < y1; y++) grid.fill(1, y * gw + x0, y * gw + x1);
  }
  const mx0 = Math.floor(gw / 4);
  const mx1 = Math.ceil((gw * 3) / 4);
  const my0 = Math.floor(gh / 4);
  const my1 = Math.ceil((gh * 3) / 4);
  let all = 0;
  let mid = 0;
  for (let y = 0; y < gh; y++)
    for (let x = 0; x < gw; x++) {
      if (!grid[y * gw + x]) continue;
      all++;
      if (x >= mx0 && x < mx1 && y >= my0 && y < my1) mid++;
    }
  return { cover: all / (gw * gh), coverMiddle: mid / ((mx1 - mx0) * (my1 - my0)) };
};

const face = (family) =>
  (family ?? '')
    .split(',')[0]
    .trim()
    .replace(/^["']|["']$/g, '')
    .toLowerCase();
const what = (r) => `${r.tag}${r.cls ? `.${r.cls.trim().split(/\s+/).join('.')}` : ''}`;
const sorted = (set) => [...set].sort((a, b) => (typeof a === 'number' ? a - b : a < b ? -1 : a > b ? 1 : 0));
const round = (n) => Math.round(n * 1e4) / 1e4;

export function hitOf(r) {
  return r.hit ?? r.box;
}

export function depthOf(rows) {
  const depth = new Array(rows.length).fill(null);
  const of = (i, seenAt = new Set()) => {
    if (depth[i] != null) return depth[i];
    const p = rows[i].parent;
    // (no parent, one out of range or a loop: the row is a root)
    depth[i] = p == null || p === i || !rows[p] || seenAt.has(p) ? 0 : of(p, seenAt.add(i)) + 1;
    return depth[i];
  };
  return rows.map((_, i) => of(i));
}

const reaches = (r) => Boolean(r.hit) && (r.hit.x < r.box.x - 0.5 || r.hit.y < r.box.y - 0.5 || r.hit.x + r.hit.w > r.box.x + r.box.w + 0.5 || r.hit.y + r.hit.h > r.box.y + r.box.h + 0.5);

export function census(rows, view) {
  const on = rows.filter((r) => seen(r, view));
  const boxes = on.map((r) => r.box);
  const texts = on.filter((r) => ownText(r));
  const { cover, coverMiddle } = coverOf(boxes, view);
  const colours = new Set();
  for (const r of on) {
    if (ownText(r) || r.icon) colours.add(quantise(r.color));
    if (hasBorder(r.border)) colours.add(quantise(r.border.color));
  }
  colours.delete(null);
  const sizes = texts.map((r) => r.font.size);
  return {
    rows: on.length,
    cover: round(cover),
    coverMiddle: round(coverMiddle),
    cells: cellsOf(boxes, view),
    panels: on.filter((r) => painted(r.bg) || hasBorder(r.border)).length,
    textThings: texts.length,
    words: texts.reduce((n, r) => n + ownText(r).split(' ').filter((w) => /[\p{L}\p{N}]/u.test(w)).length, 0),
    keyCaps: on.filter((r) => r.kbd).length,
    icons: on.filter((r) => r.icon).length,
    canvases: on.filter((r) => r.canvas).length,
    typeSizes: sorted(new Set(sizes.map((s) => Math.round(s * 10) / 10))),
    faces: sorted(new Set(texts.map((r) => face(r.font.family)))),
    weights: sorted(new Set(texts.map((r) => Number(r.font.weight)))),
    colours: colours.size,
    smallestPx: sizes.length ? Math.min(...sizes) : null,
    underFloor: texts.filter((r) => r.font.size < FLOOR_PX - 1e-6).map((r) => ({ what: what(r), px: r.font.size })),
    bareText: texts.filter((r) => !r.glass && !r.textShadow && !painted(r.bg)).map(what),
    animating: on.filter((r) => r.anim?.length).map((r) => ({ what: what(r), names: r.anim })),
    filters: on.filter((r) => r.filter).length,
    masks: on.filter((r) => r.mask).length,
    shadows: on.filter((r) => r.shadow).length,
    hitPads: on.filter(reaches).length,
    depth: (() => {
      const d = depthOf(rows);
      return on.length ? Math.max(...rows.map((r, i) => (on.includes(r) ? d[i] : 0))) : 0;
    })(),
  };
}
