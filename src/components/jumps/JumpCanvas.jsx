import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { crossingStart } from './timing';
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
// jumpFrom: a jump whose opening the scene has already drawn).
// Reduced motion isn't handled here: App plays the site's crossfade instead.

const VERT = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }';

// `lazy`: the program links in the background where the browser can
// (KHR_parallel_shader_compile), and ready() says when: true once it can
// draw, false while it links, null if it failed. Without `lazy` (or the
// extension) it links here and now, as it always did.
function startGL(canvas, frag, names, lazy = false) {
  let gl = null;
  try {
    gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
  } catch {
    gl = null;
  }
  if (!gl) return null;
  const sh = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, frag));
  gl.linkProgram(prog);
  const parallel = lazy ? gl.getExtension('KHR_parallel_shader_compile') : null;
  let u = null;
  let state = false;
  const linked = () => {
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      if (import.meta.env?.DEV) console.warn('jump shader failed to link', gl.getProgramInfoLog(prog));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      state = null;
      return false;
    }
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    u = Object.fromEntries(['res', 't', 'clock', 'flash', 'dark', ...names].map((k) => [k, gl.getUniformLocation(prog, k)]));
    state = true;
    return true;
  };
  if (!parallel && !linked()) return null;
  return {
    ready() {
      if (state === false && (gl.isContextLost() || gl.getProgramParameter(prog, parallel.COMPLETION_STATUS_KHR))) linked();
      return state;
    },
    draw(w, h, values) {
      if (gl.isContextLost()) return false;
      gl.viewport(0, 0, w, h);
      gl.uniform2f(u.res, w, h);
      for (const k in values) if (u[k]) gl.uniform1f(u[k], values[k]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return true;
    },
    dispose() {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}

export default function JumpCanvas({ frag, uniforms, fallback, onPeak, onDone, from = 0, soft = false }) {
  const box = useRef(null);
  const cbs = useRef({ onPeak, onDone, uniforms, fallback });
  cbs.current = { onPeak, onDone, uniforms, fallback };

  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const W = window.innerWidth;
    const H = window.innerHeight;
    const view = { W, H, aspect: W / H };
    // The in-flight effect is broad bands of colour. Bound its backing
    // surface on Retina and wide screens while the flight scene is drawing.
    const dpr = Math.min(window.devicePixelRatio || 1, frag ? 1.5 : Math.min(1, 960 / Math.max(W, H)));
    const w = Math.max(1, Math.round(W * dpr));
    const h = Math.max(1, Math.round(H * dpr));
    const make = () => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
      el.append(c);
      return c;
    };
    let canvas = make();
    let gl = frag && startGL(canvas, frag, Object.keys(cbs.current.uniforms?.(0, 0, view) ?? {}), soft);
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
    // Both clocks start on the first drawn frame. A standalone jump can
    // linger after a stall; the flight crosses in real time under its flash.
    let start = null;
    let t0 = 0;
    let last = 0;
    let raf = 0;
    const frame = (now) => {
      if (start !== null) start = from ? crossingStart(start, now, peaked) : clampStart(start, last, now);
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
          canvas = under;
          under = gl = null;
        }
      }
      if (gl && !under) {
        if (!gl.draw(w, h, u)) {
          // WebGL gave out: before the flash the 2D version carries on from here; after it, the jump just ends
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
      if (ms < T.end) raf = requestAnimationFrame(frame);
      else {
        peak();
        finish();
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      gl?.dispose();
      canvas.remove();
      under?.remove();
      el.style.opacity = '';
    };
  }, [frag, from, soft]);

  // Rendered at the top of the page, above the nav and everything else (the
  // same place, and style, as the jump to lightspeed's canvas).
  return createPortal(<div ref={box} className="hyperspace-canvas" aria-hidden="true" />, document.body);
}
