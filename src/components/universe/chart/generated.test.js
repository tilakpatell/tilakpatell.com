import { describe, expect, it } from 'vitest';
import { HAND_MARKS } from './marks';
import { FURTHEST, canonicalPlace } from '../places/ids';
import { CAMERA } from './camera';
import { CHARTED, capGenerated, chartQuery, chartRow, generatedMarks, groupOf, levelsOf, markPriority, mergeMarks, nextAsk, previewSector } from './generated';

const ALL = ['system', 'neighbourhood', 'universe'];
const dest = (more = {}) => ({ id: 'E:1,0:3', generated: true, place: 'system', kind: 'star', sub: 'G', name: 'Okonkwo', type: 'Yellow star system', about: 'A yellow star…', color: '#ffd27a', reach: 80, at: [120000, 40, -300], cube: [1, 0, 0], sector: 'main', key: 'E:1,0', src: { row: {} }, ...more });

describe('generated places on the chart', () => {
  it('has the numbers the plan picked, to be tuned here', () => {
    expect(CHARTED).toEqual({ max: 120, systems: 0.6, list: 60, every: 1, near: 0.25, retry: 30, giants: 6, keep: 480, queue: Infinity, below: 30, rim: 3, widest: 3000000 });
  });
  it('makes a light row of a destination, holding none of the generator’s rows', () => {
    const d = dest();
    const r = chartRow(d, { how: 'visited' });
    expect(r).toEqual({ id: 'E:1,0:3', place: 'system', kind: 'star', sub: 'G', name: 'Okonkwo', type: 'Yellow star system', at: [120000, 40, -300], color: '#ffd27a', reach: 80, cube: [1, 0, 0], sector: 'main', generated: true, big: false, how: 'visited', chart: { shape: 'star', priority: 55 } });
    expect(r.at).not.toBe(d.at);
    expect(chartRow(r)).toEqual(r);
    expect(chartRow(dest({ place: 'extra', kind: 'wonder', src: { row: { gargantuan: true } } }), { chart: { shape: 'hole', priority: 80 } })).toMatchObject({ big: true, chart: { shape: 'hole', priority: 80 } });
    expect(chartRow(dest({ place: 'planet' }), { chart: { priority: 9 } }).chart).toEqual({ shape: 'dot', priority: 9 });
    for (const bad of [null, dest({ id: undefined }), dest({ at: [NaN, 0, 0] })]) expect(chartRow(bad)).toBeNull();
  });
  it('shows each kind at its levels: a system near, everywhere once known; bodies close; a gargantuan always', () => {
    const lv = (more, how = null) => levelsOf(chartRow(dest(more), { how }));
    expect(lv({})).toEqual(['system', 'neighbourhood']);
    expect(lv({}, 'named')).toEqual(ALL);
    for (const place of ['planet', 'moon', 'station', 'thing']) expect(lv({ place }, 'visited')).toEqual(['system']);
    expect(lv({ place: 'extra' })).toEqual(['system', 'neighbourhood']);
    expect(lv({ place: 'extra', src: { row: { gargantuan: true } } })).toEqual(ALL);
  });
  it('makes pickable marks, one an id, ranked by what each is and whether you know it', () => {
    const rows = [chartRow(dest(), { how: 'visited' }), chartRow(dest()), chartRow(dest({ id: 'E:1,0:3:0', place: 'planet', kind: 'world', name: 'Okonkwo I' }))];
    const marks = generatedMarks([...rows, null, undefined]);
    expect(marks.map((m) => m.id)).toEqual(['E:1,0:3', 'E:1,0:3:0']);
    expect(marks[0]).toMatchObject({ kind: 'star', name: 'Okonkwo', type: 'Yellow star system', shape: 'star', priority: 27, pickable: true, generated: true, levels: ALL });
    expect(marks[1]).toMatchObject({ shape: 'dot', priority: 6, levels: ['system'] });
    expect(marks.some((m) => 'pinned' in m)).toBe(false);
    expect(generatedMarks(rows, { pinned: true }).map((m) => m.pinned)).toEqual([true, true]);
    expect(mergeMarks([{ id: 'a', n: 1 }], null, [{ id: 'a', n: 2 }, { id: 'b' }], undefined)).toEqual([{ id: 'a', n: 1 }, { id: 'b' }]);
  });
  it('gives each mark the generator’s own spelling of its id, so two spellings of one place make one mark', () => {
    const rows = [chartRow(dest({ id: 'e:1,0:3' }), { how: 'named' }), chartRow(dest({ id: 'E:1,0,0:3' })), chartRow(dest({ id: 'E:1,0,0:w10003', place: 'station' }))];
    expect(generatedMarks(rows).map((m) => [m.id, m.priority])).toEqual([['E:1,0:3', 26], ['E:1,0:w10003', 8]]);
  });
  // (lane 3's canonicalPlace, so a row and its mark name a place one way, and
  // the chart holds nothing travel won't take)
  it('spells a row’s id as its mark does, and leaves out a place no id can name', () => {
    expect(chartRow(dest({ id: 'e:1,0,0:3' })).id).toBe('E:1,0:3');
    const far = `E:${FURTHEST + 1},0:3`;
    const huge = 'E:1,0:99999999999999999999';
    for (const id of [far, huge, 'marvel', 'E:nope']) expect(chartRow(dest({ id })), id).toBeNull();
    const rows = [{ ...chartRow(dest()), id: far }, { ...chartRow(dest()), id: 'marvel' }, chartRow(dest({ id: 'E:2,0:1' }))];
    expect(generatedMarks(rows).map((m) => m.id)).toEqual(['E:2,0:1']);
    for (const m of generatedMarks(rows)) expect(canonicalPlace(m.id)).toBe(m.id);
  });
  // (spec F's failure "the hand-made core buried under generated clutter": the
  // map opens over the core at the neighbourhood level, and names go down highest first)
  it('ranks every generated place under every hand-made one, known or not, a gargantuan at the top of them', () => {
    const lowest = Math.min(...HAND_MARKS.filter((m) => m.pickable).map((m) => m.priority));
    expect(lowest).toBe(CHARTED.below);
    const kinds = [{}, { place: 'station' }, { place: 'planet' }, { place: 'moon' }, { place: 'thing' }, { place: 'extra' }];
    const cards = [undefined, { shape: 'hole', priority: 40 }, { shape: 'cloud', priority: 35 }];
    const rows = kinds.flatMap((more, i) => cards.flatMap((chart, j) => ['visited', 'named', null].map((how, k) => chartRow(dest({ id: `E:1,0:${i * 9 + j * 3 + k}`, ...more }), { how, chart }))));
    const giant = chartRow(dest({ id: 'E:1,0:w3', place: 'extra', src: { row: { gargantuan: true } } }), { how: 'visited', chart: { shape: 'hole', priority: 80 } });
    const marks = generatedMarks([...rows, giant]);
    for (const m of marks) expect(m.priority, m.id).toBeLessThan(lowest);
    expect(markPriority(giant)).toBe(CHARTED.below - 1);
    expect(Math.max(...marks.map((m) => m.priority))).toBe(markPriority(giant));
    const sys = (how) => markPriority(chartRow(dest(), { how }));
    expect([sys(null), sys('named'), sys('visited')]).toEqual([25, 26, 27]);
  });
  it('asks the scene again only for a real move, a new zoom or a second gone by', () => {
    const v = { focus: [1000, 0, 2000], range: 100000, yaw: 0, pitch: 0, follow: true };
    const q = chartQuery(v);
    expect(q).toMatchObject({ level: 'neighbourhood', focus: [0, 0, 0], range: 125000 });
    expect(chartQuery({ ...v, focus: [1500, 0, 2000] }).key).toBe(q.key);
    expect(chartQuery({ ...v, focus: [40000, 0, 2000] }).key).not.toBe(q.key);
    expect(chartQuery({ ...v, range: 5000 }).key).not.toBe(q.key);
    expect(nextAsk(null, v, 0)).toMatchObject({ key: q.key });
    expect(nextAsk({ key: q.key, at: 0 }, v, 0.5)).toBeNull();
    expect(nextAsk({ key: q.key, at: 0 }, v, CHARTED.every)).toMatchObject({ key: q.key });
    expect(chartQuery({ ...v, focus: [NaN, 0, 0] })).toBeNull();
    expect(nextAsk(null, { ...v, range: Infinity }, 0)).toBeNull();
  });
  // (a trackpad's zoom, a pinch or a key's glide moves the range a little every tick)
  it('holds its ask through a small change of zoom, away from the middle too, and still covers the view', () => {
    const v = { focus: [123456, 0, -7890], range: 100000, yaw: 0, pitch: 0, follow: true };
    const keys = new Set(Array.from({ length: 11 }, (_, i) => chartQuery({ ...v, range: v.range * (1 + i / 1000) }).key));
    expect(keys.size).toBe(1);
    const sweep = new Set(Array.from({ length: 41 }, (_, i) => chartQuery({ ...v, range: 98000 * (1 + i / 2000) }).key));
    expect(sweep.size).toBe(1);
    for (const range of [300, 777, 5000, 8000, 99999, 250001, 437000, 3e6, 12e6, CAMERA.reach])
      for (const focus of [[0, 0, 0], [123456, -400, -7890], [-4.8e6, 3e4, 3.6e5], [range * 0.13, range * 0.37, -range * 0.12]]) {
        const q = chartQuery({ ...v, focus, range });
        expect(Math.hypot(...focus.map((f, i) => f - q.focus[i])) + range, `${range} ${focus}`).toBeLessThanOrEqual(q.range);
      }
  });
  // (the nav map's camera pulls out to camera.js's reach, four hundred sectors a range; an ask of the pool that
  // went with it would hand it every sector you know a place in, hundreds, where at the widest the ask was
  // built and timed for it hands it those within 31. What the scene has found already is drawn by the view's
  // own range: that costs nothing)
  it('asks the pool past the widest view it was built for as it does there, however far the chart pulls out', () => {
    const v = { focus: [123456, 0, -7890], range: CHARTED.widest, yaw: 0, pitch: 0, follow: true };
    const q = chartQuery(v);
    expect(q).toMatchObject({ level: 'universe', range: CHARTED.widest * (1 + CHARTED.near), pool: { focus: q.focus, range: CHARTED.widest * (1 + CHARTED.near) } });
    for (const range of [CHARTED.widest * 1.01, 12e6, CAMERA.reach]) {
      const far = chartQuery({ ...v, range });
      expect(far.pool, `${range}`).toEqual(q.pool);
      expect(far.range, `${range}`).toBeGreaterThanOrEqual(range * (1 + CHARTED.near));
      for (const focus of [[0, 0, 0], [5e6, -4e4, 2.2e6], [-3.3e7, 0, 1.1e7]]) expect(chartQuery({ ...v, focus, range }).pool, `${range} ${focus}`).toEqual(chartQuery({ ...v, focus }).pool);
    }
    for (const range of [12e6, CAMERA.reach]) expect(chartQuery({ ...v, range }).key, `${range}`).not.toBe(q.key); // (a new answer, drawn at once; the pool's ask the same)
    expect(chartQuery({ ...v, range: CAMERA.reach }, { search: true }).key).toBe(`${chartQuery({ ...v, range: CAMERA.reach }).key}|search`);
    for (const range of [300, 120000, CHARTED.widest / 2]) {
      const near = chartQuery({ ...v, range });
      expect(near.pool, `${range}`).toEqual({ focus: near.focus, range: near.range });
    }
  });
  // (a drag moves the focus by a share of the view a pixel: on a grid the view's own share, a drag across the
  // far chart asks again as often as one across the widest, where one on the widest's grid asked every few px)
  it('asks again on a drag as often at every range, past the widest too', () => {
    const asks = (range) => {
      const keys = new Set();
      for (let i = 0; i <= 400; i++) keys.add(chartQuery({ focus: [range * (0.1234 + (i * 0.6) / 400), 0, range * 0.2], range, yaw: 0, pitch: 0, follow: false }).key);
      return keys.size;
    };
    const quarter = (q) => 2 ** (q / 4); // (the ask's own steps: a quarter of a doubling)
    const widest = asks(quarter(86));
    expect(quarter(86)).toBeLessThan(CHARTED.widest);
    expect(widest).toBe(4);
    for (const q of [94, 102]) expect(asks(quarter(q)), `${quarter(q)}`).toBe(widest);
    expect(quarter(102)).toBeLessThanOrEqual(CAMERA.reach);
  });
  it('asks again at once when a search begins, and says so in the ask', () => {
    const v = { focus: [1000, 0, 2000], range: 100000, yaw: 0, pitch: 0, follow: true };
    const q = chartQuery(v);
    const s = chartQuery(v, { search: true });
    expect([q.search, s.search]).toEqual([false, true]);
    expect(s.key).toBe(`${q.key}|search`);
    expect(nextAsk({ key: q.key, at: 0 }, v, 0.1, { search: true })).toMatchObject({ key: s.key, search: true });
    expect(nextAsk({ key: s.key, at: 0 }, v, 0.1, { search: true })).toBeNull();
  });
  it('asks for one explicitly opened sector in view and drops it when returning to the overview', () => {
    const v = { focus: [480000, 0, -360000], range: 120000, follow: false };
    const plain = chartQuery(v);
    const q = nextAsk({ key: plain.key, at: 0 }, v, 0.1, { preview: 'E:4,-3' });
    expect(q.preview).toBe('E:4,-3');
    expect(q.key).not.toBe(plain.key);
    expect(nextAsk({ key: q.key, at: 0 }, v, 0.1)).toEqual(plain);
    expect(chartQuery({ ...v, range: 1000000 }, { preview: 'E:4,-3' }).preview).toBeUndefined();
    expect(chartQuery({ ...v, follow: true }, { preview: 'E:4,-3' }).preview).toBeUndefined();
    expect(chartQuery(v, { preview: 'E:40,-30' }).preview).toBeUndefined();
    expect(chartQuery(v, { preview: 'E:4,-3,2' }).preview).toBeUndefined();
  });
  it('accepts preview sectors only within the generator’s coordinate limit', () => {
    expect(previewSector(`E:${FURTHEST},${-FURTHEST}`)).toEqual([FURTHEST, 0, -FURTHEST]);
    expect(previewSector(`E:${FURTHEST + 1},0`)).toBeNull();
    expect(previewSector(`E:0,${-FURTHEST - 1}`)).toBeNull();
  });
  it('lists every hand-made place and the first of the generated, and files generated systems with the star systems', () => {
    const list = [{ id: 'marvel' }, ...Array.from({ length: 80 }, (_, i) => ({ id: `E:1,0:${i}`, generated: true })), { id: 'veil' }];
    const capped = capGenerated(list, CHARTED.list);
    expect(capped.filter((d) => !d.generated).map((d) => d.id)).toEqual(['marvel', 'veil']);
    expect(capped.filter((d) => d.generated).map((d) => d.id)).toEqual(list.slice(1, 1 + CHARTED.list).map((d) => d.id));
    expect([{ kind: 'star' }, { kind: 'system' }, { kind: 'world' }].map(groupOf)).toEqual(['system', 'system', 'world']);
  });
});
