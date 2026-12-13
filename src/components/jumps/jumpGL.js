// A crew jump's shader on a canvas of its own (JumpCanvas.jsx draws it), and
// the one kept linked between jumps.
//
// Made fresh at each jump, its program linked as the jump began: over the
// flight scene (`lazy`) the 2D stand-in drew till it had, then the shader
// took over, mid-crossing (a gradient portal and a painted tunnel swapped for
// the goo and the vortex, every jump); Blue Sky linked there and then, and
// the page stopped. keepShader(frag) links it ahead, as the page warms its
// crew's jump (styles.js's warmCrewJump), on a canvas kept between jumps:
// takeShader(frag) lends it to a jump, linked, so it draws the shader from
// its first frame, and giveBack puts it away (its picture let go, 1 × 1, the
// program kept). Lost (the browser's limit on contexts drops the oldest
// first), it's made again at the next warm, and a jump meanwhile makes its own.
//
//   startGL(canvas, frag, lazy) → { ready(), finish(), draw(w, h, values), lost(), dispose() } | null
//   keepShader(frag), takeShader(frag) → { canvas, gl } | null, giveBack(kept, ok)

const VERT = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }';

// `lazy`: the program links in the background where the browser can
// (KHR_parallel_shader_compile), and ready() says when: true once it can
// draw, false while it links, null if it failed; finish() waits for it.
// Without `lazy` (or the extension) it links here and now. Uniforms are
// found by name as they're first set.
export function startGL(canvas, frag, lazy = false) {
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
  const locs = new Map();
  const loc = (k) => {
    if (!locs.has(k)) locs.set(k, gl.getUniformLocation(prog, k));
    return locs.get(k);
  };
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
    const at = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    state = true;
    return true;
  };
  if (!parallel && !linked()) return null;
  return {
    ready() {
      if (state === false && (gl.isContextLost() || gl.getProgramParameter(prog, parallel.COMPLETION_STATUS_KHR))) linked();
      return state;
    },
    finish() {
      if (state === false) linked();
      return state;
    },
    draw(w, h, values) {
      if (gl.isContextLost()) return false;
      gl.viewport(0, 0, w, h);
      gl.uniform2f(loc('res'), w, h);
      for (const k in values) {
        const l = loc(k);
        if (l) gl.uniform1f(l, values[k]);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return true;
    },
    lost: () => state === null || gl.isContextLost(),
    dispose() {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}

// frag → { canvas, gl, busy }
const kept = new Map();
const idle = (fn) => (typeof window !== 'undefined' && window.requestIdleCallback ? window.requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 0));

// Link `frag` ahead, in a quiet moment, unless it's linked and kept already.
export function keepShader(frag) {
  if (typeof document === 'undefined' || !frag) return;
  const k = kept.get(frag);
  if (k && (k.busy || !k.gl.lost())) return;
  kept.delete(frag);
  idle(() => {
    if (kept.has(frag)) return;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const gl = startGL(canvas, frag, true);
    if (gl) kept.set(frag, { canvas, gl, busy: false });
  });
}

// The kept one for a jump, if it's there and free; still linking is fine (ready() says).
export function takeShader(frag) {
  const k = kept.get(frag);
  if (!k || k.busy) return null;
  if (k.gl.lost()) {
    kept.delete(frag);
    return null;
  }
  k.busy = true;
  return k;
}

// Back from a jump: off the page, its picture let go. `ok` false (it gave
// out mid-jump) drops it, for the next warm to make again.
export function giveBack(k, ok = true) {
  if (!k) return;
  k.canvas.remove();
  k.busy = false;
  if (!ok || k.gl.lost()) {
    for (const [f, v] of kept) if (v === k) kept.delete(f);
    k.gl.dispose();
    return;
  }
  k.canvas.width = k.canvas.height = 1;
}
