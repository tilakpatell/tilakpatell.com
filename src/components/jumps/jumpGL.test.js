import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// A WebGL context as far as jumpGL.js uses it: a program that links in the
// background (KHR_parallel_shader_compile) when `done` says, and can be lost.
function fakeCanvas(world) {
  const canvas = { width: 300, height: 150, removed: 0, remove() { this.removed += 1; } };
  canvas.getContext = () => {
    const gl = {
      LINK_STATUS: 1,
      VERTEX_SHADER: 2,
      FRAGMENT_SHADER: 3,
      ARRAY_BUFFER: 4,
      STATIC_DRAW: 5,
      FLOAT: 6,
      DEPTH_TEST: 7,
      BLEND: 8,
      TRIANGLES: 9,
      lost: false,
      set: {},
      createShader: () => ({}),
      shaderSource() {},
      compileShader() {},
      createProgram: () => ({}),
      attachShader() {},
      linkProgram() {},
      getExtension: (n) => (n === 'KHR_parallel_shader_compile' ? { COMPLETION_STATUS_KHR: 99 } : n === 'WEBGL_lose_context' ? { loseContext: () => (gl.lost = true) } : null),
      getProgramParameter: (p, k) => (k === 99 ? world.done : !world.broken),
      getProgramInfoLog: () => '',
      isContextLost: () => gl.lost,
      useProgram() {},
      bindBuffer() {},
      createBuffer: () => ({}),
      bufferData() {},
      getAttribLocation: () => 0,
      enableVertexAttribArray() {},
      vertexAttribPointer() {},
      disable() {},
      viewport() {},
      getUniformLocation: (p, n) => (n === 'missing' ? null : n),
      uniform2f: (l, a, b) => (gl.set[l] = [a, b]),
      uniform1f: (l, v) => (gl.set[l] = v),
      drawArrays() {},
    };
    world.contexts.push(gl);
    return gl;
  };
  return canvas;
}

let world;
let gl;
beforeEach(async () => {
  vi.resetModules();
  world = { done: false, broken: false, contexts: [], made: 0 };
  vi.stubGlobal('document', { createElement: () => (world.made++, fakeCanvas(world)) });
  gl = await import('./jumpGL');
});
afterEach(() => vi.unstubAllGlobals());
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('a jump’s shader', () => {
  it('links in the background, sets its uniforms by name as they come and skips what the shader hasn’t', () => {
    const g = gl.startGL(fakeCanvas(world), 'frag', true);
    expect(g.ready()).toBe(false);
    world.done = true;
    expect(g.ready()).toBe(true);
    expect(g.draw(64, 32, { t: 0.5, missing: 1 })).toBe(true);
    const c = world.contexts[0];
    expect(c.set).toEqual({ res: [64, 32], t: 0.5 });
  });

  it('is linked ahead and kept: lent to one jump at a time, put back small, its program kept', async () => {
    gl.keepShader('portal');
    expect(gl.takeShader('portal')).toBeNull(); // (made in a quiet moment, not at once)
    await tick();
    world.done = true;
    const k = gl.takeShader('portal');
    expect(k.gl.ready()).toBe(true); // (the jump draws its shader from its first frame)
    expect(gl.takeShader('portal')).toBeNull(); // (a second jump at once makes its own)
    k.canvas.width = 1920;
    gl.giveBack(k);
    expect([k.canvas.width, k.canvas.height]).toEqual([1, 1]);
    expect(k.canvas.removed).toBe(1);
    expect(gl.takeShader('portal')).toBe(k);
    gl.giveBack(k);
    gl.keepShader('portal'); // (warmed again: the one kept stays)
    await tick();
    expect(world.made).toBe(1);
  });

  it('is made again at the next warm once it gave out or its context was lost', async () => {
    gl.keepShader('portal');
    await tick();
    world.done = true;
    const k = gl.takeShader('portal');
    gl.giveBack(k, false);
    expect(gl.takeShader('portal')).toBeNull();
    gl.keepShader('portal');
    await tick();
    const again = gl.takeShader('portal');
    expect(again).not.toBe(k);
    gl.giveBack(again);
    world.contexts.at(-1).lost = true; // (the browser dropped its oldest context)
    expect(gl.takeShader('portal')).toBeNull();
    gl.keepShader('portal');
    await tick();
    expect(gl.takeShader('portal')).not.toBeNull();
    expect(world.made).toBe(3);
  });

  it('keeps none that failed to link', async () => {
    world.broken = true;
    gl.keepShader('bad');
    await tick();
    world.done = true;
    const k = gl.takeShader('bad');
    expect(k.gl.ready()).toBeNull();
    gl.giveBack(k, false);
    expect(gl.takeShader('bad')).toBeNull();
  });
});
