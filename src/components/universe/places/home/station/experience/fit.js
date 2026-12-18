// A panel’s words fitted to it, never cut: the owner’s plaques cut a role’s
// summary at 120 characters (his experience_plan.js’s cut()); the site says
// all of it, so the body’s size is stepped down until every line drawn by the
// kit’s drawPanel (lib/three/built/shell.js) stands above its foot. The
// heights here are drawPanel’s own, by its numbers. Pure, but for the
// canvas it is handed to measure with.
//
//   rowsOf(c, text, width) → how many rows wrapText (signs.js) makes of it at the canvas’s font
//   usedBy(c, w, h, p) → how far down the panel drawPanel’s lines reach, its foot’s room kept, in pixels
//   bodyFit(c, w, h, p, least = 0.016) → p.body, or the largest share below it (a thousandth at a time) at which
//     the lines fit; the least where none does
//   fittedPanel(cw, ch, p) → the panel painted at cw by ch (a CanvasTexture), its body fitted

import { canvasTex, FONT_D, FONT_M, S } from '../../../../../../lib/three/built/kit';

export function rowsOf(c, text, width) {
  let line = '';
  let rows = 0;
  for (const w of String(text).split(' ')) {
    if (!w && !line) continue;
    const test = line ? `${line} ${w}` : w;
    if (c.measureText(test).width > width && line) {
      rows += 1;
      line = w;
    } else line = test;
  }
  return rows + (line ? 1 : 0);
}

export function usedBy(c, w, h, p) {
  const m = Math.round(w * 0.055);
  let y = m + 44;
  let size = Math.round(w * (p.big || 0.082));
  c.font = `700 ${size}px ${FONT_D}`;
  while (c.measureText(p.title).width > w - 2 * m && size > 30) {
    size -= 3;
    c.font = `700 ${size}px ${FONT_D}`;
  }
  if (p.kicker) y += Math.round(Math.max(w * 0.085, size * 0.8 + w * 0.022));
  y += Math.round(size * 0.62);
  if (p.sub) {
    c.font = `600 ${Math.round(w * 0.036)}px ${FONT_D}`;
    y = y + 12 + rowsOf(c, p.sub, w - 2 * m) * Math.round(w * 0.046) + 8;
  }
  y += 26;
  const body = p.body || 0.034;
  c.font = `500 ${Math.round(w * body)}px ${FONT_D}`;
  const lh = Math.round(w * body * 1.32);
  for (const l of p.lines || []) y += rowsOf(c, l, w - 2 * m - 30) * lh + Math.round(lh * 0.45);
  // (the foot stands at h − 0.7 m: the lines stop a row of the foot’s above it)
  if (p.foot) {
    c.font = `500 ${Math.round(w * 0.024)}px ${FONT_M}`;
    y += Math.round(m * 0.7) + Math.round(w * 0.024) - lh;
  }
  return y;
}

export function bodyFit(c, w, h, p, least = 0.016) {
  let body = p.body || 0.034;
  while (body > least && usedBy(c, w, h, { ...p, body }) > h) body = Math.round((body - 0.001) * 1000) / 1000;
  return body;
}

export const fittedPanel = (cw, ch, p) => canvasTex(cw, ch, (c) => S.drawPanel(c, cw, ch, { ...p, body: bodyFit(c, cw, ch, p) }));
