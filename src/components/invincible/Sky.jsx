import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { shownLoop } from '../../lib/shownLoop';
import { HITS_TO_BREAK, crack } from './rules';

// The sky behind the page's title, on a 2D canvas: stars, a streak of light
// that tears across now and then and breaks the sound barrier halfway, and
// what a hit leaves (a ring, shards falling, a crack that stays). All of it
// drawn here in code, an abstract streak rather than anyone in a suit.
//
// ref → { hit(x, y, n), heal() }: x and y in the canvas's own CSS pixels,
// n the hit's number (0 for the first), for its crack's seed and reach.
// It runs only while it is on screen and the tab is showing; with less
// motion there is no streak, no shards and no ring, only the cracks.

const STARS = 90;
const GRAVITY = 900; // px/s², the shards' fall
const RING_LIFE = 0.7; // s
const STREAK_GAP = [5, 9]; // s between streaks

const Sky = forwardRef(function Sky({ reduced = false }, ref) {
  const canvas = useRef(null);
  const state = useRef(null);
  const wake = useRef(() => {});

  if (!state.current) {
    state.current = { w: 0, h: 0, dpr: 1, stars: [], cracks: [], rings: [], shards: [], streak: null, nextStreak: 0.5, t: 0 };
  }

  useImperativeHandle(
    ref,
    () => ({
      hit(x, y, n = 0) {
        const s = state.current;
        s.cracks.push({ lines: crack(n + 1, { x, y }, n), born: s.t });
        if (s.cracks.length > HITS_TO_BREAK + 4) s.cracks.shift();
        if (!reduced) {
          s.rings.push({ x, y, born: s.t, big: n >= HITS_TO_BREAK - 1 });
          const count = n >= HITS_TO_BREAK - 1 ? 60 : 18;
          for (let i = 0; i < count; i++) {
            const a = Math.random() * Math.PI * 2;
            const v = 160 + Math.random() * 420;
            s.shards.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 220, spin: (Math.random() - 0.5) * 14, rot: Math.random() * 6, size: 3 + Math.random() * 7, life: 1.2 + Math.random() * 0.8, hue: Math.random() < 0.3 });
          }
        }
        wake.current();
      },
      heal() {
        const s = state.current;
        s.cracks = [];
        s.shards = [];
        s.rings = [];
        wake.current();
      },
    }),
    [reduced],
  );

  useEffect(() => {
    const el = canvas.current;
    if (!el) return undefined;
    const ctx = el.getContext('2d');
    if (!ctx) return undefined;
    const s = state.current;

    const size = () => {
      const box = el.getBoundingClientRect();
      s.dpr = Math.min(window.devicePixelRatio || 1, 2);
      s.w = Math.max(1, box.width);
      s.h = Math.max(1, box.height);
      el.width = Math.round(s.w * s.dpr);
      el.height = Math.round(s.h * s.dpr);
      s.stars = Array.from({ length: STARS }, (_, i) => ({ x: ((i * 7919) % 1000) / 1000, y: ((i * 104729) % 997) / 997, r: 0.4 + ((i * 31) % 10) / 10, tw: (i % 7) / 7 }));
      draw();
    };

    const draw = () => {
      ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
      ctx.clearRect(0, 0, s.w, s.h);
      // the stars, twinkling unless there is to be less motion
      for (const st of s.stars) {
        const a = reduced ? 0.6 : 0.35 + 0.35 * Math.sin(s.t * 2 + st.tw * 6.28);
        ctx.fillStyle = `rgba(255, 246, 214, ${a})`;
        ctx.fillRect(st.x * s.w, st.y * s.h * 0.7, st.r * 1.6, st.r * 1.6);
      }
      // the streak: a hot head and a long tail, and at the barrier a ring
      if (s.streak) {
        const k = (s.t - s.streak.born) / s.streak.dur;
        const at = (u) => ({ x: -0.1 * s.w + u * 1.25 * s.w, y: s.h * (s.streak.y0 + (s.streak.y1 - s.streak.y0) * u) - Math.sin(u * Math.PI) * s.h * 0.08 });
        const head = at(k);
        const tail = at(Math.max(0, k - 0.22));
        const grad = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
        grad.addColorStop(0, 'rgba(31, 107, 255, 0)');
        grad.addColorStop(0.7, 'rgba(120, 190, 255, 0.55)');
        grad.addColorStop(1, 'rgba(255, 244, 200, 0.95)');
        ctx.strokeStyle = grad;
        ctx.lineCap = 'round';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(tail.x, tail.y);
        for (let u = Math.max(0, k - 0.22); u <= k; u += 0.01) {
          const p = at(u);
          ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 250, 230, 0.95)';
        ctx.beginPath();
        ctx.arc(head.x, head.y, 4.5, 0, Math.PI * 2);
        ctx.fill();
        if (k > 0.45 && !s.streak.boomed) {
          s.streak.boomed = true;
          s.rings.push({ x: head.x, y: head.y, born: s.t, cone: true });
        }
      }
      // the cracks: a dark seam with a bright edge, drawn out as they form
      for (const c of s.cracks) {
        const grow = reduced ? 1 : Math.min(1, (s.t - c.born) / 0.16);
        for (const line of c.lines) {
          const upto = Math.max(1, Math.floor((line.length - 1) * grow));
          ctx.lineJoin = 'miter';
          for (const [colour, width] of [
            ['rgba(255, 236, 160, 0.55)', 3.2],
            ['rgba(6, 8, 18, 0.95)', 1.4],
          ]) {
            ctx.strokeStyle = colour;
            ctx.lineWidth = width;
            ctx.beginPath();
            ctx.moveTo(line[0].x, line[0].y);
            for (let i = 1; i <= upto; i++) ctx.lineTo(line[i].x, line[i].y);
            ctx.stroke();
          }
        }
      }
      // the rings: a hit's shock, or the streak's cone at the barrier
      for (const r of s.rings) {
        const k = (s.t - r.born) / (r.big ? RING_LIFE * 1.6 : RING_LIFE);
        if (k > 1) continue;
        const radius = (r.big ? 420 : r.cone ? 90 : 220) * (1 - (1 - k) ** 3);
        ctx.strokeStyle = r.cone ? `rgba(190, 225, 255, ${0.8 * (1 - k)})` : `rgba(255, 212, 0, ${0.9 * (1 - k)})`;
        ctx.lineWidth = (r.big ? 14 : 7) * (1 - k) + 1;
        ctx.beginPath();
        if (r.cone) ctx.ellipse(r.x, r.y, radius * 0.45, radius, 0, Math.PI * 0.5, Math.PI * 1.5);
        else ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
        ctx.stroke();
      }
      // the shards: falling, turning, fading
      for (const p of s.shards) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
        ctx.fillStyle = p.hue ? '#ffd400' : '#f4efe3';
        ctx.beginPath();
        ctx.moveTo(-p.size, -p.size * 0.4);
        ctx.lineTo(p.size, 0);
        ctx.lineTo(-p.size * 0.3, p.size * 0.6);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    };

    const step = (dt) => {
      s.t += dt;
      if (!reduced) {
        if (!s.streak && s.t > s.nextStreak) s.streak = { born: s.t, dur: 1.4, y0: 0.55 + Math.random() * 0.2, y1: 0.12 + Math.random() * 0.15, boomed: false };
        if (s.streak && s.t - s.streak.born > s.streak.dur) {
          s.streak = null;
          s.nextStreak = s.t + STREAK_GAP[0] + Math.random() * (STREAK_GAP[1] - STREAK_GAP[0]);
        }
      }
      for (const p of s.shards) {
        p.vy += GRAVITY * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.spin * dt;
        p.life -= dt;
      }
      s.shards = s.shards.filter((p) => p.life > 0 && p.y < s.h + 40);
      s.rings = s.rings.filter((r) => s.t - r.born < RING_LIFE * 1.6);
    };

    // the frames: the shared loop that runs only while the canvas is on
    // screen and the tab is showing (lib/shownLoop). With less motion there
    // is no loop at all: the sky is drawn once, and again on a hit or a mend.
    let last = 0;
    const frame = (now) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      step(dt);
      draw();
    };
    const loop = reduced ? null : shownLoop(el, frame, { onShown: () => (last = 0) });
    wake.current = reduced ? draw : () => {};

    size();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(size);
    ro?.observe(el);
    return () => {
      loop?.stop();
      wake.current = () => {};
      ro?.disconnect();
    };
  }, [reduced]);

  return <canvas ref={canvas} className="inv-sky-canvas" aria-hidden="true" />;
});

export default Sky;
