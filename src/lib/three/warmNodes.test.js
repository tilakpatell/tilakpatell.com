import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { QUIET, warmFirst, warmOnce, warmUntilQuiet } from './warmNodes';

// a guard that holds back `holds[n]` draws on the n-th warm draw and has
// `links[n]` shaders still linking after it (then none)
const fakeGuard = ({ holds = [], links = [] } = {}) => {
  let held = 0;
  let n = 0;
  let linking = 0;
  return {
    held: () => held,
    pending: () => linking,
    holding(fn) {
      held += holds[n] ?? 0;
      linking = links[n] ?? 0;
      n++;
      return fn();
    },
    get draws() {
      return n;
    },
  };
};
const fakeRenderer = () => ({ scissor: [], test: [], setScissor: vi.fn(function (...a) { this.scissor.push(a); }), setScissorTest: vi.fn(function (on) { this.test.push(on); }) });
const now = () => Promise.resolve();

describe('warmOnce', () => {
  it('draws into one pixel and puts the scissor back', () => {
    const renderer = fakeRenderer();
    const draw = vi.fn();
    warmOnce({ renderer, draw, guard: fakeGuard() });
    expect(draw).toHaveBeenCalledTimes(1);
    expect(renderer.scissor).toEqual([[0, 0, 1, 1]]);
    expect(renderer.test).toEqual([true, false]);
  });

  it('shows what is hidden for the draw, then hides it again', () => {
    const scene = new THREE.Scene();
    const hidden = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    hidden.visible = false;
    scene.add(hidden);
    let seen = null;
    warmOnce({ renderer: fakeRenderer(), roots: [scene], draw: () => (seen = hidden.visible), guard: fakeGuard() });
    expect(seen).toBe(true);
    expect(hidden.visible).toBe(false);
  });

  it('leaves the hidden hidden when told not to reveal', () => {
    const scene = new THREE.Scene();
    const hidden = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    hidden.visible = false;
    scene.add(hidden);
    let seen = null;
    warmOnce({ renderer: fakeRenderer(), roots: [scene], reveal: false, draw: () => (seen = hidden.visible), guard: fakeGuard() });
    expect(seen).toBe(false);
  });

  it('counts the draws this one held back, and what is still linking', () => {
    const guard = fakeGuard({ holds: [5], links: [2] });
    expect(warmOnce({ renderer: fakeRenderer(), draw: () => {}, guard })).toBe(7);
  });

  it('lets a failed draw go, the scissor put back all the same', () => {
    const renderer = fakeRenderer();
    expect(() =>
      warmOnce({
        renderer,
        draw: () => {
          throw new Error('lost');
        },
        guard: null,
      }),
    ).not.toThrow();
    expect(renderer.test).toEqual([true, false]);
  });
});

describe('warmUntilQuiet', () => {
  it('draws again each frame until the guard has held nothing back for a few draws', async () => {
    const guard = fakeGuard({ holds: [12, 4, 1, 0, 0, 0], links: [3, 2, 0, 0, 0, 0] });
    const lefts = [];
    const out = await warmUntilQuiet({ renderer: fakeRenderer(), draw: () => {}, guard, frame: now, onLeft: (left, most) => lefts.push([left, most]) });
    expect(out).toEqual({ draws: 3 + QUIET, most: 15, settled: true });
    expect(lefts.slice(0, 3)).toEqual([
      [15, 15],
      [6, 15],
      [1, 15],
    ]);
  });

  it('draws once on the classic renderer, which builds in the draw', async () => {
    const draw = vi.fn();
    const out = await warmUntilQuiet({ renderer: fakeRenderer(), draw, guard: null, frame: now });
    expect(draw).toHaveBeenCalledTimes(1);
    expect(out.settled).toBe(true);
  });

  it('stops at the wait, however much is left', async () => {
    let t = 0;
    const guard = fakeGuard({ holds: Array(100).fill(3) });
    const out = await warmUntilQuiet({ renderer: fakeRenderer(), draw: () => {}, guard, frame: now, now: () => (t += 1000), wait: 5000 });
    expect(out.settled).toBe(false);
    expect(out.draws).toBeLessThan(6);
  });

  it('stops when the world is no longer wanted', async () => {
    let live = 3;
    const guard = fakeGuard({ holds: Array(100).fill(3) });
    const out = await warmUntilQuiet({ renderer: fakeRenderer(), draw: () => {}, guard, frame: now, alive: () => live-- > 0 });
    expect(out.draws).toBe(3);
    expect(out.settled).toBe(false);
  });

  it('runs the world’s step between the draws', async () => {
    const between = vi.fn();
    const guard = fakeGuard({ holds: [2, 0, 0] });
    await warmUntilQuiet({ renderer: fakeRenderer(), draw: () => {}, guard, frame: now, between });
    expect(between).toHaveBeenCalledTimes(3);
  });
});

describe('warmFirst: a world’s prepare that warms before its first frame', () => {
  it('waits for the world to be ready, then warms until quiet, and tells the bar', async () => {
    const order = [];
    let open;
    const ready = new Promise((r) => (open = r));
    const guard = fakeGuard({ holds: [3, 1, 0, 0] });
    const bar = [];
    const prepare = warmFirst({ ready: () => (order.push('ready'), ready), renderer: fakeRenderer(), draw: () => order.push('draw'), guard, frame: now });
    const done = prepare((k, what) => bar.push([k, what]));
    await Promise.resolve();
    expect(order).toEqual(['ready']);
    open();
    const out = await done;
    expect(order.slice(0, 2)).toEqual(['ready', 'draw']);
    expect(out.settled).toBe(true);
    expect(out.draws).toBe(4);
    // (the shaders' share of the bar climbs to whole, the first word is the load's)
    expect(bar[0]).toEqual([0, 'load']);
    const shares = bar.filter(([, w]) => w === 'shaders').map(([k]) => k);
    expect(shares.at(-1)).toBe(1);
    for (let i = 1; i < shares.length; i++) expect(shares[i]).toBeGreaterThanOrEqual(shares[i - 1]);
  });

  it('draws nothing for a world let go while it got ready', async () => {
    const draw = vi.fn();
    let live = true;
    const prepare = warmFirst({ ready: async () => (live = false), renderer: fakeRenderer(), draw, guard: fakeGuard(), frame: now });
    const out = await prepare(null, { alive: () => live });
    expect(draw).not.toHaveBeenCalled();
    expect(out.settled).toBe(false);
  });

  it('warms all the same when getting ready failed, and reads the renderer and the roots late', async () => {
    const scene = new THREE.Scene();
    const hidden = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    hidden.visible = false;
    scene.add(hidden);
    let renderer = null;
    const seen = [];
    const prepare = warmFirst({ ready: () => Promise.reject(new Error('late')), renderer: () => renderer, roots: () => [scene], draw: () => seen.push(hidden.visible), guard: null, frame: now });
    renderer = fakeRenderer();
    const out = await prepare();
    expect(seen).toEqual([true]);
    expect(renderer.scissor).toEqual([[0, 0, 1, 1]]);
    expect(out.settled).toBe(true);
  });

  it('caps the wait, as the Road’s does', async () => {
    let t = 0;
    const prepare = warmFirst({ renderer: fakeRenderer(), draw: () => {}, guard: fakeGuard({ holds: Array(100).fill(2) }), frame: now, now: () => (t += 1000), wait: 3000 });
    const out = await prepare();
    expect(out.settled).toBe(false);
    expect(out.draws).toBeLessThan(4);
  });
});
