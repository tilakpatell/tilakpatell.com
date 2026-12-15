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

describe('the whole visit after reveal', () => {
  it('counts a stall before the first tick and one straddling the far edge', () => {
    const times = [490, ...Array.from({ length: 289 }, (_, i) => 800 + i * 50), 15600];
    const s = summarise(frames(times), 500);
    expect(s.overFirst5).toBe(1);
    expect(s.over).toBe(2);
    expect(s.series[0]).toEqual([300, 300]);
    expect(s.worst[0].ms).toBe(400);
  });

  it('fails the same way on every route, including after the first five seconds', async () => {
    const { failed, JOURNEYS } = await import('./reveal-check.mjs');
    expect(JOURNEYS).toHaveProperty('classic');
    const clean = { frames: 600, overFirst5: 0, over: 0, lateFirst5: 0, errors: [], log: [] };
    for (const name of Object.keys(JOURNEYS)) {
      const run = { name, ...clean, ...(name === 'classic' ? { scroll: { frames: 50, over50: 0, foot: true } } : {}) };
      expect(failed(run)).toBe(false);
      for (const change of [{ over: 1 }, { lateFirst5: 1 }, { frames: 0 }, { errors: ['oops'] }, { log: [[-1, '[reveal] start-ahead timed out']] }]) {
        expect(failed({ ...run, ...change }), name).toBe(true);
      }
    }
    for (const scroll of [undefined, { foot: false, frames: 10, over50: 0 }, { foot: true, frames: 10, over50: 1 }]) {
      expect(failed({ ...clean, name: 'classic', scroll })).toBe(true);
    }
  });

  it('allows exactly 50 ms on a phone and fails even one slower frame', () => {
    expect(summarise(frames([0, 50, 100, 150.1]), 0, { absolute: 50 }).over).toBe(1);
    expect(summarise(frames([0, 17, 35]), 0, { absolute: 17 }).over).toBe(1);
  });

  it('catches other shipped image, audio and module types, even through hashes', () => {
    for (const url of ['x.svg', 'x.gif?1', 'x.aac', 'x.mjs#v', 'x.opus', 'x.mp4', 'x.css', 'x.webm', 'x.basis']) expect(LATE.test(url)).toBe(true);
  });
});

it('counts scene data and extensionless media but distinguishes the browser’s own tab icon', async () => {
  const { sceneRequest } = await import('./reveal-check.mjs');
  expect(sceneRequest({ url: 'https://test/icon.svg', type: 'Other' })).toBe(false);
  expect(sceneRequest({ url: 'https://test/icon.svg', type: 'Image' })).toBe(true);
  expect(sceneRequest({ url: 'https://test/audio/voiced/manifest.json', type: 'Fetch' })).toBe(true);
  expect(sceneRequest({ url: 'https://test/h/123a/models/scene.json', type: 'Fetch' })).toBe(true);
  expect(sceneRequest({ url: 'https://test/ui/bf2017/strings/hud.json', type: 'Fetch' })).toBe(true);
  expect(sceneRequest({ url: 'https://test/api/presence.json', type: 'Fetch' })).toBe(false);
  expect(sceneRequest({ url: 'https://test/stream', type: 'Media' })).toBe(true);
  expect(sceneRequest({ url: 'blob:https://test/stream', type: 'Image' })).toBe(false);
  expect(sceneRequest({ url: 'data:image/svg+xml,hello', type: 'Image' })).toBe(false);
});

it('keeps worker requests that the page CDP session misses, even for a repeated URL', async () => {
  const { workerRequests } = await import('./reveal-check.mjs');
  const url = 'https://test/astra/sky/hyg.bin';
  const page = [{ url, wall: 1000 }, { url, wall: 9000 }];
  const requests = [1030, 5500, 9008].map((wall) => ({ url, wall }));
  expect(workerRequests(page, requests)).toEqual([{ url, wall: 5500 }]);
  expect(workerRequests([], requests)).toEqual(requests);
  expect(workerRequests(page, requests.slice(0, 1))).toEqual([]);
});

describe('one line of data per route and quality', () => {
  it('names the loader, the first frame, the misses in ten seconds and the first view’s weight', async () => {
    const { datum, qualities } = await import('./reveal-check.mjs');
    const times = [...Array.from({ length: 150 }, (_, i) => 550 + i * 50), 9000, 9050, 12000, 12050, 16000];
    const s = summarise(frames(times), 500, { absolute: 100 });
    expect(s.over).toBe(3);
    expect(s.overFirst10).toBe(2); // the one ending at 12 s began before 10 s; the one ending at 16 s did not
    const run = { name: 'galaxy', view: 'desktop', quality: 'ultra', loadMs: 61000, ...s, lateFirst5: 0, late: [], all: [
      { t: -40000, kb: 2048 }, { t: -1, kb: 1024 }, { t: 0, kb: 999 }, { t: 3000, kb: 50 },
    ] };
    expect(datum(run)).toEqual({ route: 'galaxy', quality: 'ultra', view: 'desktop', loaderMs: 61000, firstFrameMs: 50, overFirst10: 2, limitMs: 100, firstViewKB: 3072, lateKB: 1049, late: 0 });
    expect(qualities(undefined, 'high')).toEqual(['high']);
    expect(qualities('low, ultra', 'high')).toEqual(['low', 'ultra']);
    expect(() => qualities('max', 'high')).toThrow(/quality/);
  });
});
