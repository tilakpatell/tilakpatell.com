import { describe, expect, it } from 'vitest';
import { createSaves } from '../../../runtime/saves';
import { EXPLORE_KEY, LONE_KEEP, createRecord } from './record';

// The rich lone rocks a pulse graded, kept in the record (markRock): never paid, kept for the newest
// LONE_KEEP sectors only, and a save with none of them the same as it always was. (Beside record.test.js.)

const memory = (init = {}) => {
  const m = new Map(Object.entries(init).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]));
  return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};
const open = (local, now = () => 1000) => createRecord({ saves: createSaves({ local, session: memory() }), now, later: (fn) => (fn(), 1), cancel: () => {} });

describe('a rich lone rock in the record', () => {
  it('is kept for the 64 sectors last marked: a change to that is a decision (about 3.5 KB a sector at most, 225 KB in all)', () => {
    expect(LONE_KEEP).toBe(64);
  });

  it('is marked once, paying nothing, and read back by its wonder index after a reload', () => {
    const local = memory();
    const r = open(local);
    expect(r.markRock([1, 0, 0], 'E:1,0:w4100')).toBe(true);
    expect(r.markRock([1, 0, 0], 'E:1,0:w4100')).toBe(false);
    expect(r.markRock([1, 0, 0], 'E:1,0:w77')).toBe(true);
    expect(r.markRock([1, 0, 0], 'E:1,0:f3')).toBe(false); // (a list row's id: not a lone rock)
    expect(r.data).toBe(0);
    expect(r.rocksIn([1, 0, 0]).sort((a, b) => a - b)).toEqual([77, 4100]);
    expect(r.isThingScanned([1, 0, 0], 'E:1,0:w4100')).toBe(false); // (its own marks: not a scanned thing's)
    expect(open(local).rocksIn([1, 0, 0]).sort((a, b) => a - b)).toEqual([77, 4100]);
  });

  it(`is kept for the ${LONE_KEEP} sectors last marked: an older one loses only its lone rocks’ marks`, () => {
    const local = memory();
    let t = 0;
    const r = open(local, () => ++t);
    const sectors = Array.from({ length: LONE_KEEP + 1 }, (_, k) => [k + 1, 0, 0]);
    r.batch(() => {
      for (const s of sectors) {
        r.chart(s, 40);
        r.scanSystem(s, 2, 25);
        r.scanThing(s, `E:${s[0]},0:w9`, 10);
        r.scanThing(s, `E:${s[0]},0:t4`, 10);
        r.survey(s, 1, 5);
        r.markRock(s, `E:${s[0]},0:w300`);
      }
    });
    const back = open(local);
    const [oldest, next] = sectors;
    expect(back.rocksIn(oldest)).toEqual([]);
    expect(r.rocksIn(oldest)).toEqual([]); // (here as in the save)
    expect(back.rocksIn(next)).toEqual([300]);
    expect(back.rocksIn(sectors.at(-1))).toEqual([300]);
    // (and everything else of the oldest kept)
    expect(back.isCharted(oldest)).toBe(true);
    expect(back.isScanned(oldest, 2)).toBe(true);
    expect(back.isThingScanned(oldest, 'E:1,0:w9')).toBe(true);
    expect(back.isThingScanned(oldest, 'E:1,0:t4')).toBe(true);
    expect(back.survey(oldest, 1, 5)).toBe(0); // (Surveyed already)
    const saved = JSON.parse(local.m.get(EXPLORE_KEY)).data.charted;
    expect(saved['1,0,0']).toEqual({ t: 1, s: { 0: 4 }, w: { 0: 512 }, done: true, ids: ['E:1,0:t4'] });
    expect(saved['2,0,0'].r).toEqual({ 9: 4096 });
  });

  it('goes by when a sector was last marked, not first charted: the home sector pulsed again keeps its own', () => {
    const local = memory();
    let t = 0;
    const r = open(local, () => ++t);
    const home = [0, 0, 1];
    const others = Array.from({ length: LONE_KEEP }, (_, k) => [k + 1, 0, 0]);
    r.batch(() => {
      r.chart(home, 40);
      r.markRock(home, 'E:0,1:w500');
      for (const s of others) {
        r.chart(s, 40);
        r.markRock(s, `E:${s[0]},0:w300`);
      }
      expect(r.markRock(home, 'E:0,1:w500')).toBe(false); // (pulsed again at home: the same rock, nothing new)
      r.chart([LONE_KEEP + 1, 0, 0], 40); // (and one more sector charted, with nothing marked)
    });
    const back = open(local);
    expect(back.rocksIn(home)).toEqual([500]);
    expect(back.rocksIn(others[0])).toEqual([]); // (the least lately marked other one)
    expect(back.rocksIn(others[1])).toEqual([300]);
    const saved = JSON.parse(local.m.get(EXPLORE_KEY)).data.charted;
    expect(saved['0,0,1']).toMatchObject({ t: 1, r: { 15: 1 << 20 }, rt: t - 1 });
    expect(saved['1,0,0']).not.toHaveProperty('rt');
    expect(saved[`${LONE_KEEP + 1},0,0`]).toEqual({ t, s: {}, w: {}, done: false, ids: [] });
  });

  it('leaves a save without them as it was: loaded and saved back, the same bytes', () => {
    // (a v2 record as the site saved it before lone rocks were kept)
    const old = '{"v":2,"data":{"charted":{"1,0,0":{"t":5,"s":{"0":13},"w":{"0":512,"3":1},"done":false,"ids":["E:1,0:t4"]},"-2,0,3":{"t":9,"s":{},"w":{},"done":true,"ids":[]}},"data":120,"counts":{"sectors":2,"systems":3,"surveyed":1,"furthest":3}}}';
    const local = memory({ [EXPLORE_KEY]: old });
    const r = open(local, () => 10);
    expect(local.m.get(EXPLORE_KEY)).toBe(old); // (read: nothing written)
    r.chart([4, 0, 0], 0); // (a write, with no lone rock graded)
    const now = local.m.get(EXPLORE_KEY);
    const was = JSON.parse(old).data;
    expect(now).toBe(JSON.stringify({ v: 2, data: { ...was, charted: { ...was.charted, '4,0,0': { t: 10, s: {}, w: {}, done: false, ids: [] } }, counts: { ...was.counts, sectors: 3, furthest: 4 } } }));
  });
});
