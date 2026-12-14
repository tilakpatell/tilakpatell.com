import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { crossingStart } from './timing';
import { giveBack, startGL, takeShader } from './jumpGL';
import { fitJump, refit } from './fit';
import { T, clampStart, darkAt, flashAt, holdStart, jumpStarted } from '../hyperspace3d/timeline';

// A jump drawn over the whole page by a fragment shader, on the jump to
// lightspeed's timeline (hyperspace3d/timeline.js), so a page that plays the
// site's jump (App.jsx's Lightspeed) can play one of these in its place
// without noticing: `onPeak` fires under its flash, at T.jump + 20 ms, when
// whatever changes behind it (the ship out at another place) is hidden, and
// `onDone` at T.end. A held jump (holdJump: the galaxy building its next
// system) waits in its middle, as the site's does.
//
// Omit `frag` to draw directly on the 2D canvas. `soft`: over a running 3D
// scene, the 2D version draws until the shader has linked in the background.
// `frag` is the shader. It gets `res` (the canvas in pixels), `t` (seconds
// along the timeline), `clock` (seconds of real time, running on through a
// hold, for anything that moves), `flash` and `dark` (the timeline's), and
// whatever `uniforms(t, clock, view)` gives, by name, as floats. It writes
// premultiplied colour over a clear canvas: what it leaves clear shows the
// page. `fallback(ctx, t, clock, view, u)` paints a frame on a 2D canvas
// where WebGL won't start, or gives out before the flash (after it the page
// has already changed, so the jump just ends). `view` is { W, H, aspect }.
// `from`: ms along the timeline its first frame is at (jumps/styles.js's
// jumpFrom: a jump whose opening the scene has already drawn). `onExit`
// is called as its way out begins (T.tunnel on its clock, after any hold).
// The shader is the one linked ahead where it was (jumpGL.js's keepShader:
// the page warms its crew's), so it draws from the first frame; else it's
// linked here, in the background with `soft`.
// Reduced motion isn't handled here: App plays the site's crossfade instead.

export default function JumpCanvas({ frag, uniforms, fallback, onPeak, onDone, onExit, from = 0, soft = false }) {
  const box = useRef(null);
  const cbs = useRef({ onPeak, onDone, onExit, uniforms, fallback });
  cbs.current = { onPeak, onDone, onExit, uniforms, fallback };

  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    // Fitted to the window, and again on the frame after a resize (fit.js).
    // The in-flight effect is broad bands of colour. Bound its backing
    // surface on Retina and wide screens while the flight scene is drawing.
    const fitNow = () => {
      const width = window.innerWidth;
      const height = window.innerHeight;
      return fitJump({ width, height, ratio: window.devicePixelRatio || 1, cap: frag ? 1.5 : Math.min(1, 960 / Math.max(width, height, 1)) });
    };
    let size = fitNow();
    let { W, H, dpr, w, h } = size;
    let view = { W, H, aspect: size.aspect };
    let stale = false;
    const onResize = () => (stale = true);
    window.addEventListener('resize', onResize);
    const make = (c = document.createElement('canvas')) => {
      c.width = w;
      c.height = h;
      c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
      el.append(c);
      return c;
    };
    // (the shader linked ahead, lent for this jump; else one of its own)
    let held = frag ? takeShader(frag) : null;
    let canvas = make(held?.canvas);
    let gl = held ? held.gl : frag && startGL(canvas, frag, soft);
    const drop = (ok) => {
      if (held) giveBack(held, ok);
      else gl?.dispose();
      held = null;
    };
    // (still linking, with nothing to stand in for it: here and now, as it always was)
    if (held && !soft && gl.finish() !== true) {
      drop(false);
      gl = null;
    }
    let ctx = null;
    // `soft`: the 2D version draws on a canvas of its own under the shader's
    // until the shader has linked, so a jump over a running scene never
    // stops it to link one
    let under = null;
    if (gl && gl.ready() !== true) {
      canvas.style.visibility = 'hidden';
      under = make();
      ctx = under.getContext('2d');
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    if (!gl) {
      if (frag) {
        canvas.remove();
        canvas = make();
      }
      ctx = canvas.getContext('2d');
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    let peaked = false;
    let exited = false;
    let finished = false;
    const peak = () => {
      if (peaked) return;
      peaked = true;
      cbs.current.onPeak?.();
    };
    const finish = () => {
      if (finished) return;
      finished = true;
      cbs.current.onDone?.();
    };
    // Both clocks start on the first drawn frame. A jump lingers through a
    // stall; the flight crosses in real time up to its flash.
    let start = null;
    let t0 = 0;
    let last = 0;
    let raf = 0;
    // (resized mid-jump: each canvas's backing surface, its scale and the view the jump is drawn for, read again;
    // its clock goes on as it was)
    const refitted = () => {
      if (!stale) return;
      stale = false;
      const next = fitNow();
      if (!refit(size, next)) return;
      size = next;
      ({ W, H, dpr, w, h } = next);
      view = { W, H, aspect: next.aspect };
      for (const c of [canvas, under]) {
        if (!c) continue;
        c.width = w;
        c.height = h;
      }
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const frame = (now) => {
      refitted();
      // (a crossing keeps the wall's time up to its peak, the ship flying into the goo on it; after it, as any
      // jump, a stall moves it on 50 ms only: the scene's arrival frame, starved, skipped the flash and the vortex)
      if (start !== null) start = from && !peaked ? crossingStart(start, now) : clampStart(start, last, now);
      else {
        t0 = now;
        start = now - from;
        jumpStarted(); // (a page waiting on its dark times its fallback from here)
      }
      last = now;
      start = holdStart(now, start); // (held in the middle while the galaxy builds its next system)
      const ms = now - start;
      const t = ms / 1000;
      const clock = (now - t0) / 1000;
      const u = { t, clock, flash: flashAt(ms), dark: darkAt(ms), ...(cbs.current.uniforms?.(t, clock, view) ?? {}) };
      if (gl && under) {
        const ready = gl.ready();
        if (ready === true) {
          under.remove();
          under = ctx = null;
          canvas.style.visibility = '';
        } else if (ready === null) {
          // (it never linked: the 2D version is the jump)
          canvas.remove();
          drop(false);
          canvas = under;
          under = gl = null;
        }
      }
      if (gl && !under) {
        if (!gl.draw(w, h, u)) {
          // WebGL gave out: before the flash the 2D version carries on from here; after it, the jump just ends
          drop(false);
          gl = null;
          if (peaked) {
            finish();
            return;
          }
          canvas.remove();
          canvas = make();
          ctx = canvas.getContext('2d');
          ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
        }
      }
      if ((!gl || under) && ctx) {
        ctx.clearRect(0, 0, W, H);
        cbs.current.fallback?.(ctx, t, clock, view, u);
      }
      // Blend from the 3D mouth into the tunnel without two crisp rims on
      // top of each other. Always reach full cover before moving the ship.
      if (from && ms < T.jump) el.style.opacity = Math.min(1, (ms - from) / Math.min(120, T.jump - from));
      else if (from) el.style.opacity = 1;
      if (ms >= T.jump + 20) peak();
      if (ms >= T.tunnel && !exited) {
        exited = true;
        cbs.current.onExit?.();
      }
      if (ms < T.end) raf = requestAnimationFrame(frame);
      else {
        peak();
        finish();
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      canvas.remove();
      if (gl) drop(true);
      under?.remove();
      el.style.opacity = '';
    };
  }, [frag, from, soft]);

  // Rendered at the top of the page, above the nav and everything else (the
  // same place, and style, as the jump to lightspeed's canvas).
  return createPortal(<div ref={box} className="hyperspace-canvas" aria-hidden="true" />, document.body);
}
