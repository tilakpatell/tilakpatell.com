import { afterEach, describe, expect, it, vi } from 'vitest';
import { FRAMES, rowsOf } from './endless-rows.mjs';

// A page as lane 2's read sees one: the Expanse round the ship, the site's own places, the far layer's pops and
// the renderer's counts, with frames drawn `ms` apart, run in Node; the Expanse's whole update took `work` ms a
// frame, frame by frame (0.84 before any frame)
function fakePage({ pops = { count: 0, px: 0 }, around = { count: 2, nearest: 2400 }, own = [[100, 0, 0]], ms = [800], work = [0.84] } = {}) {
  let now = 0;
  let f = 0;
  const win = {
    performance: { now: () => now },
    __universe: () => ({ start: 'arrival', frames: async () => (now += ms[f++ % ms.length]) }),
    __universeDebug: {
      state: { ship: { x: 0, y: 0, z: 0 } },
      expanse: { around: () => ({ ...around }), sector: () => 'E:0,0', loaded: () => Array(27), built: () => new Set(['E:0,0:19']), workMs: () => (f ? work[(f - 1) % work.length] : 0.84) },
      planets: own.map((at) => ({ group: { position: { toArray: () => at } } })),
      wonders: [],
      farStars: { discs: { count: () => 214 }, pops: () => pops },
      renderer: { info: { render: { calls: 81, triangles: 275475 } } },
    },
  };
  return {
    evaluate: async (fn, arg) => {
      vi.stubGlobal('window', win);
      return JSON.parse(JSON.stringify(await fn(arg)));
    },
  };
}

afterEach(() => vi.unstubAllGlobals());

describe('a step’s row', () => {
  it('reads lane 2’s columns and the chart, times the frames and keeps the checklist’s row', async () => {
    // (the Expanse's whole update, read after each timed frame: its median, as the frame's)
    const page = fakePage({ ms: [700, 900, 800, 1200, 750, 950, 820, 880, 760, 5000], work: [1.2, 26.5, 1.4, 0.9, 1.1, 9.4, 1.3, 1.0, 1.6, 0.8] });
    const said = [];
    const { record, rows } = rowsOf({ page, fail: (w) => said.push(w), quality: 'mid', chart: async () => ({ map: 'ok', why: null }), log: () => {} });
    const r = await record('start');
    expect(r).toMatchObject({ start: 'arrival', sector: 'E:0,0', loaded: 27, built: ['E:0,0:19'], workMs: 1.3, discs: 214, calls: 81, tris: 275475, around: { count: 3, nearest: 100 }, map: 'ok', page: 'universe', frameMs: 880, next: 0.3, workBudget: 1.5 });
    expect(r).not.toHaveProperty('takeMs');
    expect(said).toEqual([]);
    expect(rows).toEqual([{ step: 'start', page: 'universe', pops: 0, workMs: 1.3, workBudget: 1.5, map: 'ok', frameMs: 880, within9: 3, nearest: 100, next: 0.3 }]);
    expect(FRAMES).toBe(10);
  });
  it('fails there and then as lane 2’s did: a pop, too few places round, none near, the ship off the chart', async () => {
    const page = fakePage({ pops: { count: 1, px: 6.4 }, around: { count: 1, nearest: 7000 }, own: [] });
    const said = [];
    const { record, rows } = rowsOf({ page, fail: (w) => said.push(w), quality: 'low', chart: async () => ({ map: 'FAIL', why: 'the ship’s marker isn’t on the nav map’s chart' }), log: () => {} });
    await record('boundary');
    expect(said).toEqual(['boundary: the ship’s marker isn’t on the nav map’s chart', 'boundary: a pop of 6 px', 'boundary: 1 places within 9,000 (want 3)', 'boundary: the nearest place is 7000 off (want 6,000 or less)']);
    expect(rows[0]).toMatchObject({ pops: 6.4, map: 'FAIL', within9: 1, nearest: 7000, workBudget: 1 });
  });
  it('records without judging when asked, the checklist’s to judge: the runner’s own row after a step', async () => {
    const page = fakePage({ pops: { count: 1, px: 117.5 }, around: { count: 1, nearest: 7000 }, own: [] });
    const said = [];
    const { record, rows } = rowsOf({ page, fail: (w) => said.push(w), quality: 'mid', chart: async () => ({ map: 'FAIL', why: 'the ship’s marker isn’t on the nav map’s chart' }), log: () => {} });
    await record('life', undefined, {}, { judge: false });
    expect(said).toEqual([]);
    expect(rows).toEqual([expect.objectContaining({ step: 'life', pops: 117.5, map: 'FAIL', within9: 1, nearest: 7000 })]);
  });
  it('records on the page it’s handed, with what the step measured beside', async () => {
    const own = fakePage();
    const { record, rows } = rowsOf({ page: fakePage({ around: { count: 0, nearest: Infinity }, own: [] }), fail: () => {}, quality: 'high', chart: async () => ({ map: 'ok' }), log: () => {} });
    await record('nebula', own, { inside: 0.99 });
    expect(rows[0]).toMatchObject({ step: 'nebula', within9: 3, inside: 0.99, workBudget: 2 });
  });
});
