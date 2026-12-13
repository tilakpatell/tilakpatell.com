import { useEffect, useRef } from 'react';
import { shownLoop } from '../../../lib/shownLoop';
import { skyPlan, stars } from './skyPlan';

// The night behind the page's title, on a 2D canvas: stars, and two Earths
// as far apart as the clock says (./skyPlan.js's plan from ../clock/rules.js's
// separation). Where the dark between them is thin the boundary wears: a
// seam of light, and motes drawn into it. All of it is drawn here in code,
// two plain discs and no one's likeness.
//
// sep: 0 … 1. A change is eased to, not jumped to. It runs only while it is
// on screen and the tab is showing; with less motion it is drawn once, still.

const STARS = 140;
const MOTES = 36;
const THIS = { lit: '#9fd4ff', body: '#2f6fd0', deep: '#0a1c4a', air: '127, 190, 255', cloud: '235, 245, 255' };
const OTHER = { lit: '#d8f5b0', body: '#3f9a5a', deep: '#0b2a1c', air: '150, 235, 170', cloud: '240, 250, 215' };

function disc(ctx, { x, y, r }, look, t, turn) {
  // its air: a glow past the limb
  const air = ctx.createRadialGradient(x, y, r * 0.9, x, y, r * 1.45);
  air.addColorStop(0, `rgba(${look.air}, 0.34)`);
  air.addColorStop(1, `rgba(${look.air}, 0)`);
  ctx.fillStyle = air;
  ctx.beginPath();
  ctx.arc(x, y, r * 1.45, 0, Math.PI * 2);
  ctx.fill();
  // the body, lit from above and to the left
  const body = ctx.createRadialGradient(x - r * 0.38, y - r * 0.42, r * 0.05, x, y, r);
  body.addColorStop(0, look.lit);
  body.addColorStop(0.45, look.body);
  body.addColorStop(1, look.deep);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  // weather, going round: bands clipped to the disc
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  for (let i = 0; i < 6; i += 1) {
    const u = (((i * 0.37 + turn + t * 0.012 * (1 + (i % 3) * 0.3)) % 1) + 1) % 1;
    const bx = x - r * 1.4 + u * r * 2.8;
    const by = y - r * 0.75 + ((i * 53) % 100) / 100 * r * 1.5;
    ctx.fillStyle = `rgba(${look.cloud}, ${0.1 + (i % 3) * 0.04})`;
    ctx.beginPath();
    ctx.ellipse(bx, by, r * (0.5 + (i % 4) * 0.12), r * (0.05 + (i % 2) * 0.03), -0.18, 0, Math.PI * 2);
    ctx.fill();
  }
  // the night side
  const night = ctx.createRadialGradient(x - r * 0.5, y - r * 0.55, r * 0.6, x - r * 0.2, y - r * 0.2, r * 1.5);
  night.addColorStop(0, 'rgba(2, 4, 10, 0)');
  night.addColorStop(1, 'rgba(2, 4, 10, 0.86)');
  ctx.fillStyle = night;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
}

export default function Sky({ sep = 0, reduced = false }) {
  const canvas = useRef(null);
  const state = useRef(null);
  const target = useRef(sep);
  const redraw = useRef(() => {});

  if (!state.current) state.current = { w: 0, h: 0, dpr: 1, t: 0, sep, stars: stars(STARS) };

  useEffect(() => {
    target.current = sep;
    redraw.current();
  }, [sep]);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!ctx) return undefined;
    const s = state.current;

    const draw = () => {
      ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
      ctx.clearRect(0, 0, s.w, s.h);
      for (const st of s.stars) {
        const a = reduced ? 0.55 : 0.3 + 0.35 * Math.sin(s.t * 1.6 + st.tw * 6.28);
        ctx.fillStyle = `rgba(232, 238, 255, ${a})`;
        ctx.fillRect(st.x * s.w, st.y * s.h, st.r * 1.5, st.r * 1.5);
      }
      const plan = skyPlan(s.w, s.h, s.sep);
      // (each breathes a little on its own beat, never into the other nor off the canvas)
      const drift = reduced ? 0 : Math.sin(s.t * 0.35) * Math.min(plan.gap * 0.12, 6);
      const a = { ...plan.a, x: plan.a.x - Math.max(0, drift), y: plan.a.y + (reduced ? 0 : Math.sin(s.t * 0.27) * 3) };
      const b = { ...plan.b, x: plan.b.x + Math.max(0, -drift), y: plan.b.y + (reduced ? 0 : Math.cos(s.t * 0.23) * 3) };
      disc(ctx, a, THIS, s.t, 0);
      disc(ctx, b, OTHER, s.t, 0.5);
      if (plan.seam > 0.02) {
        // the boundary, wearing through: a seam of light between them
        const { x, y } = plan.mid;
        const reach = Math.max(a.r, b.r) * (0.5 + plan.seam * 1.3);
        const beat = reduced ? 1 : 0.82 + 0.18 * Math.sin(s.t * 2.3);
        const glow = ctx.createRadialGradient(x, y, 0, x, y, reach);
        glow.addColorStop(0, `rgba(255, 244, 214, ${0.5 * plan.seam * beat})`);
        glow.addColorStop(0.35, `rgba(217, 169, 58, ${0.22 * plan.seam * beat})`);
        glow.addColorStop(1, 'rgba(217, 169, 58, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(x - reach, y - reach, reach * 2, reach * 2);
        const line = ctx.createLinearGradient(x, y - reach, x, y + reach);
        line.addColorStop(0, 'rgba(255, 250, 235, 0)');
        line.addColorStop(0.5, `rgba(255, 250, 235, ${0.9 * plan.seam * beat})`);
        line.addColorStop(1, 'rgba(255, 250, 235, 0)');
        ctx.strokeStyle = line;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x, y - reach);
        ctx.lineTo(x, y + reach);
        ctx.stroke();
        if (!reduced) {
          // motes, off each world and into the seam
          for (let i = 0; i < MOTES; i += 1) {
            const from = i % 2 ? a : b;
            const u = (((s.t * (0.1 + (i % 5) * 0.03) + i * 0.173) % 1) + 1) % 1;
            const ang = (i * 2.399) % (Math.PI * 2);
            const sx = from.x + Math.cos(ang) * from.r * 0.9;
            const sy = from.y + Math.sin(ang) * from.r * 0.9;
            const px = sx + (x - sx) * u;
            const py = sy + (y - sy) * u + Math.sin(u * Math.PI) * (i % 2 ? -1 : 1) * reach * 0.12;
            ctx.fillStyle = `rgba(255, 236, 190, ${plan.seam * Math.sin(u * Math.PI) * 0.7})`;
            ctx.fillRect(px, py, 1.6, 1.6);
          }
        }
      }
    };

    const size = () => {
      const box = el.getBoundingClientRect();
      s.dpr = Math.min(window.devicePixelRatio || 1, 2);
      s.w = Math.max(1, box.width);
      s.h = Math.max(1, box.height);
      el.width = Math.round(s.w * s.dpr);
      el.height = Math.round(s.h * s.dpr);
      draw();
    };

    let last = 0;
    const frame = (now) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      s.t += dt;
      s.sep += (target.current - s.sep) * Math.min(1, dt * 1.4);
      draw();
    };
    const loop = reduced ? null : shownLoop(el, frame, { onShown: () => (last = 0) });
    redraw.current = reduced
      ? () => {
          s.sep = target.current;
          draw();
        }
      : () => {};
    if (reduced) s.sep = target.current;

    size();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(size);
    ro?.observe(el);
    return () => {
      loop?.stop();
      redraw.current = () => {};
      ro?.disconnect();
    };
  }, [reduced]);

  return <canvas ref={canvas} className="dd-sky" aria-hidden="true" />;
}
