// The five counts the game UI lane needs beside the HUD census (scripts/lib/hud-census.mjs), worked out from the
// census’s own rows (scripts/lib/combat-ui/page.mjs’s read()): no second reader, no second count. Pure, tested in
// counts.test.mjs on rows made by hand.
//
//   controls(rows, view)  → { count, under: [{ what, w, h }], floor }: what a player can press (a button, a link, a
//                           field, a tab, a switch, a slider, an option) and those drawn under the hit floor, 36 px
//                           with a mouse and 44 by touch (docs/health/RULES.md, UI rule 2). The rows carry the drawn
//                           box only, so a control padded by `.hit-pad` is counted at its drawing (field lacking:
//                           the hit area), and a control is known by its tag and class (field lacking: `role`)
//   nesting(rows, view)   → the deepest run of framed boxes (a background or a border) one inside another, by
//                           their boxes (field lacking: the parent, so the run is by geometry, not by the tree)
//   frames(rows, view)    → { radii, borders }: distinct corner radii and border styles; null while the rows lack
//                           the fields (`radius`, `borderStyle`), and the names of those fields under `lacking`
//   contrast(rows, view)  → { lowest, under, runs }: each run of text over a panel, its ink against the painted boxes
//                           under it (its own among them, and those before it in the page’s order, which the rows
//                           are in), each laid over the one before, the first over `base`:
//                           the page’s own background (the body’s, read with the rows), black where it is clear (the
//                           picture behind is unknown to the rows; black is the dark of space the game mostly sits
//                           on); the lowest ratio and how many are under 4.5 to 1
//   counts(rows, view, base) → all five
//   sheet(rows, view)     → { share, seeThrough, blurred, pictureShows } for the largest painted box: its share of the
//                           screen, how much of the picture shows through it (1 − its background’s alpha), whether it
//                           blurs what is behind, and the share of the whole screen not under a box at least half
//                           opaque
import { seen } from '../hud-census.mjs';

export const FLOOR = { mouse: 36, touch: 44 };
export const LACKING = { controls: ['role', 'hitArea'], nesting: ['parent'], frames: ['radius', 'borderStyle'] };
const CONTROL_TAGS = new Set(['button', 'a', 'input', 'select', 'textarea', 'summary']);
// (a class that ends in the control’s word: `hud-pause-tab` is a tab, `hud-pause-tab-word` the word inside it)
const CONTROL_CLASS = /(^|\s)([\w-]*[-_])?(btn|button|tab|switch|slider|option|chip|toggle)(\s|$)/;

const rgba = (css) => {
  const m = /rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.]+%?))?\s*\)/.exec(css ?? '');
  if (!m) return null;
  const a = m[4] == null ? 1 : m[4].endsWith('%') ? Number(m[4].slice(0, -1)) / 100 : Number(m[4]);
  return [Number(m[1]), Number(m[2]), Number(m[3]), a];
};
const what = (r) => `${r.tag}${r.cls ? `.${r.cls.trim().split(/\s+/).join('.')}` : ''}`;
const area = (b) => Math.max(0, b.w) * Math.max(0, b.h);
const inside = (a, b, e = 0.5) => a.x >= b.x - e && a.y >= b.y - e && a.x + a.w <= b.x + b.w + e && a.y + a.h <= b.y + b.h + e;
const same = (a, b, e = 0.5) => Math.abs(a.x - b.x) <= e && Math.abs(a.y - b.y) <= e && Math.abs(a.w - b.w) <= e && Math.abs(a.h - b.h) <= e;
const paintedBg = (r) => (rgba(r.bg)?.[3] ?? 0) > 0.05;
const framed = (r) => paintedBg(r) || (r.border?.width > 0 && (rgba(r.border.color)?.[3] ?? 0) > 0.05);

export const isControl = (r) => CONTROL_TAGS.has(r.tag) || CONTROL_CLASS.test(r.cls ?? '');

export function controls(rows, view) {
  const floor = view.touch ? FLOOR.touch : FLOOR.mouse;
  const on = rows.filter((r) => isControl(r) && seen(r, view));
  const under = on.filter((r) => r.box.w < floor || r.box.h < floor).map((r) => ({ what: what(r), w: Math.round(r.box.w), h: Math.round(r.box.h) }));
  return { count: on.length, under, floor };
}

export function nesting(rows, view) {
  const boxes = [];
  for (const r of rows) if (seen(r, view) && framed(r) && !boxes.some((b) => same(b, r.box))) boxes.push(r.box);
  boxes.sort((a, b) => area(b) - area(a));
  const depth = boxes.map(() => 1);
  for (let i = 0; i < boxes.length; i++) for (let j = 0; j < i; j++) if (area(boxes[j]) > area(boxes[i]) && inside(boxes[i], boxes[j])) depth[i] = Math.max(depth[i], depth[j] + 1);
  return boxes.length ? Math.max(...depth) : 0;
}

export function frames(rows, view) {
  const on = rows.filter((r) => seen(r, view) && framed(r));
  if (!on.some((r) => r.radius !== undefined || r.borderStyle !== undefined)) return { radii: null, borders: null, lacking: LACKING.frames };
  const radii = [...new Set(on.map((r) => r.radius).filter((v) => v != null))].sort();
  const borders = [...new Set(on.filter((r) => r.border?.width > 0).map((r) => r.borderStyle).filter(Boolean))].sort();
  return { radii, borders, lacking: [] };
}

// colour laid over colour: [r, g, b] in 0…255
const over = (top, under) => top.slice(0, 3).map((v, i) => v * top[3] + under[i] * (1 - top[3]));
const lum = (c) => {
  const [r, g, b] = c.map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const ratio = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

export function contrast(rows, view, base = 'rgb(0, 0, 0)') {
  const on = rows.filter((r) => seen(r, view));
  const panels = on.filter(paintedBg);
  const runs = [];
  const order = new Map(rows.map((r, i) => [r, i]));
  for (const t of on) {
    if (!(t.text ?? '').trim()) continue;
    // (every painted box under the run, its own among them, in the page’s order: a box is under the run only if it
    // comes before it, an ancestor or an earlier sibling, and each is laid over the one before it. The rows carry no
    // parent and no stacking, so a box later in the page that only overlaps the run is not taken for its ground)
    const unders = panels.filter((p) => p === t || (order.get(p) < order.get(t) && inside(t.box, p.box))).sort((a, b) => order.get(a) - order.get(b));
    if (!unders.length) continue;
    const ink = rgba(t.color);
    if (!ink) continue;
    const ground = unders.reduce((g, p) => over(rgba(p.bg), g), over(rgba(base) ?? [0, 0, 0, 1], [0, 0, 0]));
    const seenInk = over([ink[0], ink[1], ink[2], ink[3] * (t.opacity ?? 1)], ground);
    runs.push({ what: what(t), text: t.text.trim().slice(0, 40), ratio: Math.round(ratio(seenInk, ground) * 100) / 100 });
  }
  runs.sort((a, b) => a.ratio - b.ratio);
  return { lowest: runs[0]?.ratio ?? null, under: runs.filter((r) => r.ratio < 4.5).length, runs };
}

export function sheet(rows, view) {
  const on = rows.filter((r) => seen(r, view) && paintedBg(r));
  if (!on.length) return null;
  const clipA = (b) => Math.max(0, Math.min(view.width, b.x + b.w) - Math.max(0, b.x)) * Math.max(0, Math.min(view.height, b.y + b.h) - Math.max(0, b.y));
  const big = on.reduce((a, b) => (clipA(b.box) > clipA(a.box) ? b : a));
  // the share of the screen under no box at least half opaque, on a 4 px grid (the census’s)
  const G = 4;
  const gw = Math.ceil(view.width / G);
  const gh = Math.ceil(view.height / G);
  const grid = new Uint8Array(gw * gh);
  for (const r of on) {
    if (rgba(r.bg)[3] * (r.opacity ?? 1) < 0.5) continue;
    const x0 = Math.max(0, Math.floor(r.box.x / G));
    const y0 = Math.max(0, Math.floor(r.box.y / G));
    const x1 = Math.min(gw, Math.ceil((r.box.x + r.box.w) / G));
    const y1 = Math.min(gh, Math.ceil((r.box.y + r.box.h) / G));
    for (let y = y0; y < y1; y++) grid.fill(1, y * gw + x0, y * gw + Math.max(x0, x1));
  }
  const covered = grid.reduce((n, v) => n + v, 0);
  const round = (v) => Math.round(v * 1000) / 1000;
  return { what: what(big), share: round(clipA(big.box) / (view.width * view.height)), seeThrough: round(1 - rgba(big.bg)[3] * (big.opacity ?? 1)), blurred: Boolean(big.filter), pictureShows: round(1 - covered / (gw * gh)) };
}

// the five, for one picture
export function counts(rows, view, base) {
  return { controls: controls(rows, view), nesting: nesting(rows, view), frames: frames(rows, view), contrast: contrast(rows, view, base), sheet: sheet(rows, view) };
}
