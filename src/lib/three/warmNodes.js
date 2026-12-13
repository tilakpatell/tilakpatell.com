// A world's shaders made before it's shown, on the node renderer. Everything
// in its scene is drawn once out of sight (hidden things and things off
// screen too, into one pixel of the canvas: gpuWork's revealAll), through
// the pipeline guard (./pipelineGuard.js), which holds back each draw whose
// shader isn't built yet and builds it off the frame. The draw is made
// again a frame later, and again, as the guard lands what it held, until
// `quiet` draws running hold nothing back and nothing is still linking, or
// `wait` is up. Then the first frame a visitor sees builds nothing: nothing
// pops in under the lifted veil, and a page turned, a stone held or a door
// gone through later doesn't stall on a shader it meets for the first time.
//
// The Road found it (components/middleearth/road/boot.js); the Red Book and
// Hogwarts warm the same way, each from its world's `prepare`, behind the
// page's veil.
//
// warmFirst({ ready, renderer, draw, roots, reveal, guard, quiet, wait, frame, now, between })
//   → prepare(onProgress, { alive }) → Promise<{ draws, most, settled }>: a world's `prepare`, the Road's
//   shape for any world (the design's lane C, 2026-12-13): waits for `ready` (a promise, or a function that
//   makes one: the models in, a first compile), then warms until quiet, so the first frame shown builds no
//   shader. `renderer` and `roots` may be functions, read once ready. The bar hears (0, 'load') and then
//   (share, 'shaders'), 0 to 1. A `ready` that fails is warmed after all (what did arrive is drawn).
// warmOnce({ renderer, draw, roots, reveal, guard }) → the draws held back or still linking (0 with no guard)
// warmUntilQuiet({ renderer, draw, roots, reveal, guard, quiet, wait, frame, now, alive, between, onLeft })
//   → { draws, most, settled }: how many warm draws, the most left at once, whether it went quiet in time
//
// `draw` is the world's own draw (its passes and all); `roots` what to show
// for it (the scene), `reveal: false` to draw only what is shown already;
// `between` runs before each next frame (a world's streaming step); `onLeft`
// hears each draw's count and the most so far, for a bar. Nothing here
// throws: a draw that fails is let go, and a world with no guard (the
// classic renderer) is drawn once.

import { nextFrame, revealAll } from './gpuWork';
import { guardOf } from './pipelineGuard';

export const QUIET = 2; // draws running that hold nothing back
export const WAIT = 20000; // ms at most

const yes = () => true;
const clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export function warmOnce({ renderer, draw, roots = [], reveal = true, guard = guardOf(renderer) } = {}) {
  const was = guard?.held() ?? 0;
  const undo = reveal ? revealAll(...roots) : () => {};
  try {
    renderer?.setScissor?.(0, 0, 1, 1);
    renderer?.setScissorTest?.(true);
    // (held back as a frame's draw is, on WebGL 2 too: the next warm draws it again)
    if (guard) guard.holding(draw);
    else draw();
  } catch (err) {
    if (import.meta.env?.DEV) console.warn('[warmNodes] warm draw failed', err);
  } finally {
    undo();
    try {
      renderer?.setScissorTest?.(false);
    } catch {
      // gone with its renderer
    }
  }
  return guard ? Math.max(0, guard.held() - was) + guard.pending() : 0;
}

export async function warmUntilQuiet({ renderer, draw, roots = [], reveal = true, guard = guardOf(renderer), quiet = QUIET, wait = WAIT, frame = nextFrame, now = clock, alive = yes, between = null, onLeft = null } = {}) {
  let draws = 0;
  let most = 0;
  let calm = 0;
  const t0 = now();
  while (alive() && calm < quiet && now() - t0 < wait) {
    const left = warmOnce({ renderer, draw, roots, reveal, guard });
    draws++;
    most = Math.max(most, left);
    onLeft?.(left, most);
    calm = left ? 0 : calm + 1;
    // (the classic renderer builds in the draw: once is all of it)
    if (!guard) return { draws, most, settled: true };
    between?.();
    await frame();
  }
  return { draws, most, settled: calm >= quiet };
}

const late = (v) => (typeof v === 'function' ? v() : v);

export function warmFirst({ ready = null, renderer, draw, roots = [], ...rest } = {}) {
  return async (onProgress = null, { alive = yes } = {}) => {
    onProgress?.(0, 'load');
    if (ready) await Promise.resolve(late(ready)).catch(() => {});
    if (!alive()) return { draws: 0, most: 0, settled: false };
    const r = late(renderer);
    const out = await warmUntilQuiet({
      ...rest,
      ...(rest.guard === undefined ? { guard: guardOf(r) } : {}),
      renderer: r,
      draw,
      roots: late(roots) ?? [],
      alive,
      onLeft: (left, most) => onProgress?.(most > 0 ? 1 - left / most : 1, 'shaders'),
    });
    if (out.settled) onProgress?.(1, 'shaders');
    return out;
  };
}
