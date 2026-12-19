// The fight's one canvas surface (docs/superpowers/specs/2026-12-17-combat-ux-and-ui-design.md, §4.3, §11): it owns a
// canvas, sizes it only when told of a resize (runtime/hud/canvas.js's fitCanvas, its pixel ratio capped at 2), and
// redraws it only when the strokes it is given have changed, at most twenty times a second. It sets no will-change and
// is hidden from readers of the page (what it shows is told in words elsewhere). The drawing is paint.js's.
import { fitCanvas } from '../canvas.js';
import { paint } from './paint.js';

export const SURFACE = Object.freeze({ hz: 20, ratio: 2 });

// Zero-allocation FNV-1a 32-bit rolling hash over primitive stroke and look fields.
// Avoids JSON.stringify GC pressure on the 20 Hz combat canvas path.
const f64 = new Float64Array(1);
const u32 = new Uint32Array(f64.buffer);
const mixInt = (h, v) => Math.imul(h ^ (v | 0), 16777619) >>> 0;
const mixNum = (h, v) => {
  f64[0] = v || 0; // normalise -0 to +0
  return mixInt(mixInt(h, u32[0]), u32[1]);
};
const mixStr = (h, s) => {
  h = mixInt(h, s.length);
  for (let i = 0; i < s.length; i++) h = mixInt(h, s.charCodeAt(i));
  return h;
};
const mixPts = (h, pts) => {
  h = mixInt(h, pts.length);
  for (let i = 0; i < pts.length; i++) h = mixNum(mixNum(h, pts[i][0]), pts[i][1]);
  return h;
};
const hashDraw = (list, at, look) => {
  let h = 2166136261;
  h = mixNum(mixNum(h, at[0]), at[1]);
  h = mixNum(h, look.u);
  h = mixStr(mixStr(h, look.accent ?? ''), look.ink ?? '');
  h = mixInt(h, list.length);
  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    h = mixInt(h, 1);
    h = mixStr(h, s.role ?? '');
    h = mixNum(h, s.w ?? 0);
    if (s.run) h = mixPts(mixInt(h, 11), s.run);
    if (s.runs) {
      h = mixInt(mixInt(h, 12), s.runs.length);
      for (let j = 0; j < s.runs.length; j++) h = mixPts(h, s.runs[j]);
    }
    if (s.arc) {
      h = mixInt(h, 13);
      for (let j = 0; j < s.arc.length; j++) h = mixNum(h, s.arc[j]);
    }
    if (s.ellipse) {
      h = mixInt(h, 14);
      for (let j = 0; j < s.ellipse.length; j++) h = mixNum(h, s.ellipse[j]);
    }
    if (s.dot) {
      h = mixInt(h, 15);
      for (let j = 0; j < s.dot.length; j++) h = mixNum(h, s.dot[j]);
    }
    if (s.glyph) {
      h = mixStr(mixInt(h, 16), s.glyph);
      h = mixNum(mixNum(h, s.at[0]), s.at[1]);
      h = mixNum(h, s.size);
    }
    if (s.dash) {
      h = mixInt(mixInt(h, 17), s.dash.length);
      for (let j = 0; j < s.dash.length; j++) h = mixNum(h, s.dash[j]);
    }
    if (s.tag) h = mixStr(mixInt(h, 18), s.tag);
    if (s.fill) h = mixStr(mixInt(h, 19), String(s.fill));
  }
  return h;
};

export const createSurface = (
  canvas,
  { ratio = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1 } = {},
) => {
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  let box = null;
  let hasLast = false;
  let lastHash = 0;
  let lastAt = -Infinity;
  return {
    // (the only place the canvas is measured and sized: on a resize, never in a draw)
    resize() {
      box = fitCanvas(canvas, null, Math.min(SURFACE.ratio, ratio));
      hasLast = false;
    },
    // paints the strokes if they changed and a twentieth of a second has passed; true when it painted
    draw(list, look, { at = [0, 0], now = 0 } = {}) {
      if (!box) return false;
      const hash = hashDraw(list, at, look);
      if ((hasLast && hash === lastHash) || now - lastAt < 1 / SURFACE.hz) return false;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(box.s, 0, 0, box.s, 0, 0);
      paint(ctx, list, look, { at });
      lastHash = hash;
      hasLast = true;
      lastAt = now;
      return true;
    },
  };
};
