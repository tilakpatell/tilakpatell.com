// The fight's one canvas surface (docs/superpowers/specs/2026-12-17-combat-ux-and-ui-design.md, §4.3, §11): it owns a
// canvas, sizes it only when told of a resize (runtime/hud/canvas.js's fitCanvas, its pixel ratio capped at 2), and
// redraws it only when the strokes it is given have changed, at most twenty times a second. It sets no will-change and
// is hidden from readers of the page (what it shows is told in words elsewhere). The drawing is paint.js's.
import { fitCanvas } from '../canvas.js';
import { paint } from './paint.js';

export const SURFACE = Object.freeze({ hz: 20, ratio: 2 });

export const createSurface = (
  canvas,
  { ratio = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1 } = {},
) => {
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  let box = null;
  let last = null;
  let lastAt = -Infinity;
  return {
    // (the only place the canvas is measured and sized: on a resize, never in a draw)
    resize() {
      box = fitCanvas(canvas, null, Math.min(SURFACE.ratio, ratio));
      last = null;
    },
    // paints the strokes if they changed and a twentieth of a second has passed; true when it painted
    draw(list, look, { at = [0, 0], now = 0 } = {}) {
      if (!box) return false;
      const key = JSON.stringify([list, at, look.u, look.accent, look.ink]);
      if (key === last || now - lastAt < 1 / SURFACE.hz) return false;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(box.s, 0, 0, box.s, 0, 0);
      paint(ctx, list, look, { at });
      last = key;
      lastAt = now;
      return true;
    },
  };
};
