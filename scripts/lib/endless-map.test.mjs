import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseSpaceId } from '../../src/lib/space/address.js';
import { sectorCentre } from '../../src/lib/space/address.js';
import { FAR, OUT, RIM, WIDEST, fillTable, mapStep, onChart, pastAsk, pastWidest, pressTurns, underWidest, widest } from './endless-map.mjs';

// A page as the map step sees one: the scene's chart (__universeDebug.charted)
// and lane 2's sectors, run in Node. A zoom (a key, or the wheel's turns)
// moves the chart's range (its data-range) and brings the chart's next answer, as a zoom
// changes the ask's key; `tick` answers on each poll too, as the nav map's
// once-a-second ask does; the `still` presses (by their count) move nothing,
// as at the range's widest, though the map's ask still brings an answer. The chart pulls out to
// 48,000,000 (camera.js's reach); `asks(range)` is what the scene has pending and in flight once a zoom
// to that range is answered, and with `drain` each poll after it lands the first of what is pending, as the
// pool would. What a page.evaluate hands back goes through JSON, as it does from a browser.
function fakePage({ known = [], cap = 12, sectors = {}, answer = 1, tick = 0, mapOpen = false, still = [], range = 120000, asks = null, drain = false, drawn = [] } = {}) {
  const world = { answers: 0, keys: [], wheel: [], range, table: [...known], told: [], open: mapOpen, pending: [], flight: null };
  const zoom = (f) => {
    world.range = Math.min(48000000, world.range * f);
    world.answers += answer;
    if (asks) Object.assign(world, asks(world.range));
  };
  const win = {
    __universeDebug: {
      charted: {
        cap,
        answers: () => world.answers,
        pending: () => [...world.pending],
        asked: () => world.flight,
        known: () => world.table.map((id) => ({ id, how: 'named', t: 0 })),
        know: async (ids) => {
          world.told.push(ids);
          let n = 0;
          for (const id of ids) if (!world.table.includes(id)) world.table.push(id) && n++;
          return n;
        },
      },
      expanse: { sectors: () => new Map(Object.entries(sectors).map(([key, n]) => [key, { systems: Array.from({ length: n }, (_, i) => ({ id: `${key}:${i}` })) }])) },
      places: { resolve: () => null },
    },
    __universe: () => ({ ship: { x: 0, y: 0, z: 0 } }),
    requestAnimationFrame: (cb) => setTimeout(() => cb(0), 0),
  };
  // (the star chart says its range on .navmap-chart, as NavChart.jsx's data-range: it has no range rings)
  const doc = {
    querySelectorAll: () => [],
    querySelector: (sel) =>
      sel === '.navmap-chart'
        ? { dataset: { level: world.range < 250000 ? 'neighbourhood' : 'universe', range: String(Math.round(world.range)) }, getBoundingClientRect: () => ({ left: 100, top: 50, width: 600, height: 600 }) }
        : drawn.some((id) => sel === `.navmap-places > li[data-id="${id}"]`)
          ? {}
          : null,
  };
  const stub = () => {
    vi.stubGlobal('window', win);
    vi.stubGlobal('document', doc);
  };
  const page = {
    evaluate: async (fn, arg) => {
      stub();
      const r = await fn(arg);
      return r === undefined ? undefined : JSON.parse(JSON.stringify(r));
    },
    $eval: async (sel, fn) => {
      stub();
      return fn(doc.querySelector(sel));
    },
    waitForFunction: async (fn, arg) => {
      stub();
      for (let i = 0; i < 40; i++) {
        if (fn(arg)) return true;
        world.answers += tick;
        if (drain && world.pending.length) {
          world.pending.shift();
          world.flight = world.pending[0] ?? null;
        }
      }
      throw new Error('Timeout 30000ms exceeded.');
    },
    $: async (sel) => (sel === '.navmap' && world.open ? {} : null),
    keyboard: {
      press: async (key) => {
        world.keys.push(key);
        if (key === 'Escape') world.open = false;
        else if (still.includes(world.keys.length)) world.answers += answer; // (an answer, but the range stays)
        else zoom(key === '+' ? 1 / 1.5 : 1.5);
      },
    },
    mouse: {
      move: async (x, y) => world.wheel.push(['at', x, y]),
      wheel: async (dx, dy) => {
        world.wheel.push(['wheel', dy]);
        zoom(dy > 0 ? 1.5 : 1 / 1.5);
      },
    },
  };
  return { page, world };
}

afterEach(() => vi.unstubAllGlobals());

describe('the ship on the chart at a step', () => {
  it('is ok when the marker is drawn inside the chart’s circle', async () => {
    const { page } = fakePage();
    const look = vi.fn(async () => ({ drawn: true, inside: true, edge: false, readout: 'Sector 1, 0, 0 · Level' }));
    await expect(onChart(page, { look })).resolves.toMatchObject({ map: 'ok', why: null, readout: 'Sector 1, 0, 0 · Level' });
    expect(look).toHaveBeenCalledWith(page, expect.objectContaining({ timeout: expect.any(Number) }));
  });
  it('fails when the marker isn’t drawn, or is off the stage, and says which', async () => {
    const { page } = fakePage();
    const off = await onChart(page, { look: async () => ({ drawn: false, inside: false, edge: false, readout: null }) });
    expect(off).toMatchObject({ map: 'FAIL', why: expect.stringMatching(/isn’t on the nav map’s chart/) });
    const out = await onChart(page, { look: async () => ({ drawn: true, inside: false, edge: true, readout: 'Sector 0, 0, 0 · Level' }) });
    expect(out).toMatchObject({ map: 'FAIL', why: expect.stringMatching(/outside the chart’s stage/) });
  });
  it('fails, and never throws, when the map never comes, and closes one it left open', async () => {
    const { page, world } = fakePage({ mapOpen: true });
    const seen = await onChart(page, {
      look: async () => {
        throw new Error('page.waitForSelector: Timeout 300000ms exceeded.\nCall log: …');
      },
    });
    expect(seen).toMatchObject({ map: 'FAIL', drawn: false, why: expect.stringMatching(/Timeout 300000ms exceeded\.\)$/) });
    expect(world.keys).toEqual(['Escape']);
    const shut = fakePage();
    await onChart(shut.page, { look: async () => Promise.reject(new Error('gone')) });
    expect(shut.world.keys).toEqual([]); // (no Escape for a map that isn't open: the flight would take it)
  });
});

describe('the presses the chart’s ask is timed over', () => {
  it('presses each key in turn, each waited on till the zoom has landed and the chart answers again, till it has answered 20 more times', async () => {
    const { page, world } = fakePage();
    await expect(pressTurns(page, ['-', '+'])).resolves.toEqual({ ok: true, presses: 20, answers: 20 });
    expect(world.keys).toEqual(Array.from({ length: 20 }, (_, i) => (i % 2 ? '+' : '-')));
    expect(world.range).toBeCloseTo(120000); // (a whole number of turns: the view ends where it began)
  });
  it('counts the answers the map asks for by itself too, and ends on a whole turn', async () => {
    const { page, world } = fakePage({ answer: 2 });
    const r = await pressTurns(page, ['+', '-'], { more: 5 });
    expect(r).toEqual({ ok: true, presses: 4, answers: 8 });
    expect(world.keys).toEqual(['+', '-', '+', '-']);
  });
  it('gives up when a press brings no answer, or moves nothing', async () => {
    const { page, world } = fakePage({ answer: 0 });
    await expect(pressTurns(page, ['-', '+'])).resolves.toEqual({ ok: false, presses: 1, answers: 0 });
    expect(world.keys).toEqual(['-']);
    const { page: stuck, world: w } = fakePage({ still: [2] });
    await expect(pressTurns(stuck, ['-', '+'])).resolves.toEqual({ ok: false, presses: 2, answers: 1 }); // (its answer isn't the zoom's)
    expect(w.keys).toEqual(['-', '+']);
  });
});

describe('the chart out to its widest', () => {
  // (main's chart pulls out to 48,000,000 since 3e884d67e, where it stopped at 3,000,000: ten turns from the
  // neighbourhood's 120,000 now land past the widest ask, CHARTED.widest)
  it('turns the wheel over the chart’s middle with no wait between, till the range lands', async () => {
    const { page, world } = fakePage();
    await expect(widest(page)).resolves.toBe(true);
    expect(world.wheel).toEqual([['at', 400, 350], ...Array(10).fill(['wheel', 100])]);
    expect(world.range).toBeCloseTo(120000 * 1.5 ** 10, 0);
    expect(world.range).toBeGreaterThan(WIDEST);
  });
  it('asks nothing new for a press past the widest ask: what is pending and in flight stays as it was', async () => {
    const { page, world } = fakePage({ range: 7e6, asks: () => ({ pending: [], flight: null }) });
    await expect(pastWidest(page)).resolves.toMatchObject({ ok: true, key: '+', same: true, before: { pending: [], asked: null }, after: { pending: [], asked: null } });
    expect(world.range).toBeCloseTo(7e6 / 1.5, 0);
    // (a press that asked for a sector: not the same)
    const more = fakePage({ range: 7e6, asks: () => ({ pending: ['E:9,0'], flight: 'E:9,0' }) });
    await expect(pastWidest(more.page)).resolves.toMatchObject({ ok: true, same: false, after: { pending: ['E:9,0'], asked: 'E:9,0' } });
  });
  it('presses − for it where a + would land under the widest ask, and says when there was no answer', async () => {
    const { page, world } = fakePage({ range: 4e6 });
    await expect(pastWidest(page)).resolves.toMatchObject({ ok: true, key: '-' });
    expect(world.range).toBeCloseTo(6e6, 0);
    const mute = fakePage({ range: 7e6, answer: 0 });
    await expect(pastWidest(mute.page)).resolves.toMatchObject({ ok: false });
  });
  it('presses + till the chart is under the widest ask, where a press is a new ask', async () => {
    const { page, world } = fakePage({ range: 7e6 });
    await expect(underWidest(page)).resolves.toEqual({ ok: true, presses: 3, range: Math.round(7e6 / 1.5 ** 3) });
    expect(world.keys).toEqual(['+', '+', '+']);
    const stuck = fakePage({ range: 7e6, still: [1, 2, 3, 4, 5, 6] });
    await expect(underWidest(stuck.page)).resolves.toMatchObject({ ok: false });
  });
});

// (the cap on the pool's ask, seen: every other place the check knows is within four sectors of Ledex, so an
// ask that went out with the chart would ask for nothing more there either)
describe('a place you know past the widest ask', () => {
  const key = (id) => id.split(':').slice(0, 2).join(':');
  const across = (id) => {
    const [, x, z] = /^E:(-?\d+),(-?\d+)/.exec(id).map(Number);
    return Math.hypot(...[0, 2].map((i) => sectorCentre(x, 0, z)[i])); // (from the focus round Ledex: the origin, on every grid out there)
  };
  it('is 40 sectors out, past three the rim takes first, all past the widest ask and inside a view of 7,000,000', () => {
    const half = (120000 * Math.SQRT2) / 2; // (half a sector's column across: sceneChart.js's reaches)
    expect(RIM).toHaveLength(3);
    expect(Object.isFrozen(RIM)).toBe(true);
    expect(new Set(RIM.map(key)).size).toBe(3);
    for (const id of RIM) expect(across(id) - half, id).toBeGreaterThan(WIDEST * 1.25);
    expect(across(OUT)).toBeGreaterThan(Math.max(...RIM.map(across)));
    expect(across(OUT)).toBeGreaterThan(4.8e6);
    expect(across(OUT) + half).toBeLessThan(7e6);
  });
  it('is never asked for out past the widest: the rim’s three are, and a press past it asks nothing new', async () => {
    const rim = (r) => (r > 6e6 ? { pending: RIM.map(key), flight: key(RIM[0]) } : { pending: [], flight: null });
    const { page, world } = fakePage({ range: 2.2e6, asks: rim, drain: true });
    const r = await pastAsk(page);
    expect(r).toMatchObject({ ok: true, told: 4, asked: false, drawn: false, first: { pending: RIM.map(key), asked: key(RIM[0]) }, past: { same: true, key: '+' } });
    expect([...r.seen].sort()).toEqual(RIM.map(key).sort());
    expect(world.told).toEqual([[...RIM, OUT]]);
    expect(world.wheel.filter(([w]) => w === 'wheel')).toHaveLength(3);
    expect(r.range).toBeGreaterThan(6e6);
  });
  it('says so when it is asked for, as an ask that went out with the chart would', async () => {
    const all = (r) => (r > WIDEST ? { pending: [...RIM, OUT].map(key), flight: key(RIM[0]) } : { pending: [], flight: null });
    const { page } = fakePage({ range: 2.2e6, asks: all, drain: true });
    await expect(pastAsk(page)).resolves.toMatchObject({ ok: true, asked: true });
    // (seen only in flight, between the reads: still said)
    const flown = (r) => (r > WIDEST ? { pending: [], flight: key(OUT) } : { pending: [], flight: null });
    await expect(pastAsk(fakePage({ range: 2.2e6, asks: flown }).page)).resolves.toMatchObject({ asked: true, seen: [key(OUT)] });
    // (or found between the polls, and drawn: the chart draws every place the scene has found in its range)
    await expect(pastAsk(fakePage({ range: 2.2e6, drawn: [OUT] }).page)).resolves.toMatchObject({ ok: true, asked: true, drawn: true, seen: [] });
    await expect(pastAsk(fakePage({ range: 2.2e6, drawn: [RIM[0]] }).page)).resolves.toMatchObject({ asked: false, drawn: false });
  });
  it('is not ok when the wheel brings no answer, or the chart never settles', async () => {
    await expect(pastAsk(fakePage({ range: 2.2e6, answer: 0 }).page)).resolves.toMatchObject({ ok: false, answered: false });
    const stuck = (r) => (r > 6e6 ? { pending: RIM.map(key), flight: key(RIM[0]) } : { pending: [], flight: null });
    await expect(pastAsk(fakePage({ range: 2.2e6, asks: stuck }).page)).resolves.toMatchObject({ ok: false, answered: true, settled: false, past: null });
  });
});

describe('the table filled to its cap', () => {
  it('takes the twenty far systems from one sector out of the 3 × 3 × 3 round E:1,0', () => {
    expect(FAR).toHaveLength(20);
    expect(FAR.map((id) => parseSpaceId(id)?.key)).toEqual(Array(20).fill('E:5,-3'));
    expect(new Set(FAR).size).toBe(20);
    expect(Object.isFrozen(FAR)).toBe(true);
  });
  it('fills it with systems at hand and then the far ones, none it knows already, and nothing dropped', async () => {
    const { page, world } = fakePage({ cap: 12, known: ['E:1,0:0', 'E:9,9:1', 'E:5,-3:1'], sectors: { 'E:1,0': 10, 'E:2,0': 5 } });
    const far = ['E:5,-3:0', 'E:5,-3:1', 'E:5,-3:2'];
    await expect(fillTable(page, { far })).resolves.toEqual({ asked: 9, n: 9, size: 12, cap: 12, hand: 7, far: 2 });
    expect(world.told).toEqual([['E:1,0:1', 'E:1,0:2', 'E:1,0:3', 'E:1,0:4', 'E:1,0:5', 'E:1,0:6', 'E:1,0:7', 'E:5,-3:0', 'E:5,-3:2']]);
  });
  it('asks nothing of a table at its cap', async () => {
    const { page } = fakePage({ cap: 3, known: ['E:1,0:0', 'E:1,0:1', 'E:1,0:2'], sectors: { 'E:1,0': 10 } });
    await expect(fillTable(page, { far: ['E:5,-3:0'] })).resolves.toMatchObject({ asked: 0, n: 0, size: 3, cap: 3 });
  });
});

describe('the map step', () => {
  it('fails, and presses nothing, when the ship never gets to Ledex', async () => {
    const { page, world } = fakePage({ sectors: { 'E:1,0': 3 } });
    const fail = vi.fn();
    const until = vi.fn(async () => true);
    await expect(mapStep({ page, fail, until, shots: '/nowhere' })).resolves.toBeUndefined();
    expect(fail).toHaveBeenCalledTimes(1);
    expect(fail.mock.calls[0][0]).toMatch(/^map: never by E:1,0:0/);
    expect(world.keys).toEqual([]);
  });
});
