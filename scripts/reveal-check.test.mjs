import { describe, expect, it } from 'vitest';
import { LATE, summarise } from './reveal-check.mjs';

// frames as perf-recorder keeps them: [t, links, tex, texMB, ...]
const frames = (times, extra = {}) => times.map((t) => [t, extra[t]?.links ?? 0, extra[t]?.tex ?? 0, 0]);

describe('reveal-check', () => {
  it('measures a hitch against the run’s own steady frame, and names what was in it', () => {
    const times = [];
    for (let t = 0; t <= 15000; t += 50) times.push(t);
    const s = summarise(frames([...times.filter((t) => t < 2000), 2400, ...times.filter((t) => t > 2400)], { 2400: { tex: 2, links: 1 } }), 0, { budget: 100 });
    expect(s.steady).toBe(50);
    expect(s.limit).toBe(150);
    expect(s.over).toBe(1);
    expect(s.overFirst5).toBe(1);
    expect(s.worst[0]).toMatchObject({ ms: 450, tex: 2, links: 1 }); // (from the last frame before it, at 1950)
  });

  it('never calls a frame a hitch under the budget, however slow the steady frame', () => {
    const times = [];
    for (let t = 0; t <= 15000; t += 1500) times.push(t);
    const s = summarise(frames(times), 0, { budget: 100 });
    expect(s.limit).toBe(4500);
    expect(s.over).toBe(0);
  });

  it('counts a model, a picture, a sound, a font or a script fetched late, not a page’s data', () => {
    for (const url of ['/models/a.glb', '/h/1/x-4k.ktx2', '/sky.hdr', '/a.webp', '/b.mp3', '/f.woff2', '/assets/c.js', '/t.wasm']) expect(LATE.test(url), url).toBe(true);
    for (const url of ['/audio/voiced/manifest.json', '/api/presence', 'blob:/x']) expect(LATE.test(url), url).toBe(false);
  });
});
