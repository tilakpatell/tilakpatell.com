import { describe, expect, it, vi } from 'vitest';
import { MEASURE, createMeasure, lines, percentile, summarise, wantsMeasure } from './measure';

describe('?measure', () => {
  it('is asked for before or after the #, and by nothing else', () => {
    expect(wantsMeasure('?measure', '#/universe')).toBe(true);
    expect(wantsMeasure('?quality=ultra&measure', '')).toBe(true);
    expect(wantsMeasure('', '#/universe?measure')).toBe(true);
    expect(wantsMeasure('', '#/fly/hoth?quality=high&measure')).toBe(true);
    expect(wantsMeasure('?measured=1', '#/universe')).toBe(false);
    expect(wantsMeasure('', '#/measure')).toBe(false);
    expect(wantsMeasure()).toBe(false);
  });
});

describe('the frame time', () => {
  it('reads p50 and p95 off the sorted gaps, and the worst', () => {
    const gaps = Array.from({ length: 100 }, (_, i) => i + 1);
    expect(percentile(gaps, 0.5)).toBe(50);
    expect(percentile(gaps, 0.95)).toBe(95);
    expect(percentile([], 0.5)).toBe(null);
    expect(summarise(gaps)).toMatchObject({ frames: 100, p50: 50, p95: 95, worst: 100, fps: 20 });
  });
  it('leaves out a pause (a tab in the background) and anything that is no time', () => {
    expect(summarise([16, 17, 16, 900, 0, -3, Number.NaN, 18])).toMatchObject({ frames: 4, p50: 16, worst: 18 });
    expect(summarise([16, 17, 16, 900, 18]).slow).toBe(1);
    expect(summarise([])).toEqual({ frames: 0, slow: 0, p50: null, p95: null, worst: null, fps: null });
    // (software WebGL: every frame slower than a pause, and the block says so)
    expect(lines({ time: summarise([1700, 1800]) })[6]).toBe('frame        p50 –, p95 –, worst – over 0 frames; 2 over 250 ms left out');
  });
});

describe('the block', () => {
  const facts = { level: 'high', mode: 'auto', auto: 'high', sharp: true, chip: 'Apple GPU', score: null, grade: null, backend: 'webgpu', tier: 'T1', css: { w: 2560, h: 1440 }, dpr: 2, buffer: { w: 5120, h: 2880 }, ratio: 2, internal: 1, pace: 0, runs: [{ world: 'universe', ms: 3.4 }], line: 5, room: false, ua: 'Safari' };
  it('says the level, the chip, the drawn resolution, the frame time and the counts', () => {
    const text = lines({ ...facts, world: 'universe', time: { frames: 1200, p50: 8.3, p95: 11.1, worst: 31, fps: 120 }, calls: { mid: 412, top: 640 }, triangles: { mid: 2.4e6, top: 3.1e6 } }).join('\n');
    expect(text).toContain('world        universe');
    expect(text).toContain('level        high (Auto; Auto picks high), holds sharp');
    expect(text).toContain('chip         Apple GPU (score none, grade none)');
    expect(text).toContain('renderer     webgpu, tier T1');
    expect(text).toContain('screen       2560 × 1440 at 2×');
    expect(text).toContain('drawn        5120 × 2880 (ratio 2.00, inside the chain × 1.00, pace level 0)');
    expect(text).toContain('frame        p50 8.3 ms, p95 11.1 ms, worst 31.0 ms over 1200 frames (120 a second at the middle)');
    expect(text).toContain('draw calls   412 a frame (most 640)');
    expect(text).toContain('triangles    2.40M a frame (most 3.10M)');
    expect(text).toContain('headroom     universe 3.4 (line 5.0 ms)');
  });
  it('says so where a thing is not known, and never throws on nothing', () => {
    const text = lines().join('\n');
    expect(text).toContain('chip         not named by this browser');
    expect(text).toContain('frame        p50 –, p95 –, worst – over 0 frames');
    expect(text).toContain('headroom     no runs kept');
    expect(lines({ mode: 'ultra', level: 'ultra', auto: 'high' })[1]).toBe('level        ultra (picked; Auto would pick high)');
    expect(text).not.toContain('scene ');
    // (the universe map on a 4K monitor at 1×, Ultra: its canvas the screen's, its scene 1.5 inside)
    expect(lines({ inner: { w: 5760, h: 3240, ratio: 1.5 } })[6]).toBe('scene        5760 × 3240 inside its finish (asked for at 1.50)');
  });
});

describe('the measure', () => {
  const run = (m, from, count, step, opts = { world: 'universe' }) => {
    let t = from;
    for (let i = 0; i < count; i++) m.frame((t += step), opts);
    return t;
  };
  it('lets a world’s first eight seconds go by, then writes a block every twenty seconds of frames', () => {
    const onBlock = vi.fn();
    let n = 0;
    const m = createMeasure({ facts: () => ({ level: 'high' }), counts: () => ({ calls: 100 + (n++ % 2), triangles: 5000 }), onBlock });
    let t = run(m, 0, MEASURE.after / 10, 10);
    expect(onBlock).not.toHaveBeenCalled();
    t = run(m, t, 1999, 10);
    expect(onBlock).not.toHaveBeenCalled();
    t = run(m, t, 3, 10);
    expect(onBlock).toHaveBeenCalledTimes(1);
    const [id, text] = onBlock.mock.calls[0];
    expect(id).toBe('universe');
    expect(text).toContain('p50 10.0 ms, p95 10.0 ms');
    expect(text).toContain('triangles    5000 a frame');
    run(m, t, 2100, 10);
    expect(onBlock).toHaveBeenCalledTimes(2);
  });
  it('starts again for the next world, and counts nothing while loading', () => {
    const onBlock = vi.fn();
    const m = createMeasure({ facts: () => ({}), onBlock });
    let t = run(m, 0, 2500, 10);
    t = run(m, t, 2700, 10, { world: 'flight' });
    expect(onBlock).not.toHaveBeenCalled();
    run(m, t, 200, 10, { world: 'flight' });
    expect(onBlock.mock.calls.map((c) => c[0])).toEqual(['flight']);
    const quiet = vi.fn();
    const off = createMeasure({ facts: () => ({}), onBlock: quiet });
    run(off, 0, 5000, 10, { world: 'universe', ok: false });
    expect(quiet).not.toHaveBeenCalled();
  });
});
