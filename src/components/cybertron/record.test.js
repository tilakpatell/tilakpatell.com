import { describe, expect, it } from 'vitest';
import { AREAS } from './game/areas';
import { AREA_SIDE, CAPITAL, KEYS, createRecord } from './record';

// a localStorage that is a Map, with what was written counted
const memory = (seed = {}) => {
  const kept = new Map(Object.entries(seed).map(([k, v]) => [k, JSON.stringify(v)]));
  let writes = 0;
  return {
    getItem: (k) => (kept.has(k) ? kept.get(k) : null),
    setItem: (k, v) => {
      writes += 1;
      kept.set(k, String(v));
    },
    read: (k) => JSON.parse(kept.get(k) ?? 'null'),
    raw: (k, v) => kept.set(k, v),
    get writes() {
      return writes;
    },
  };
};

describe('Cybertron’s record', () => {
  it('starts with nothing done, an Autobot in Iacon', () => {
    const r = createRecord({ storage: memory() });
    expect(r.get()).toEqual({
      side: 'autobot',
      area: 'iacon',
      at: { autobot: 'iacon', decepticon: 'kaon' },
      done: [],
      met: [],
      energon: 0,
      relics: { autobot: [], decepticon: [] },
      rollout: { autobot: { best: {}, reached: 0 }, decepticon: { best: {}, reached: 0 } },
      achievements: [],
    });
  });

  it('knows each area’s side as the areas say it', () => {
    for (const a of Object.values(AREAS)) expect(AREA_SIDE[a.id], a.id).toBe(a.side === 'decepticon' ? 'decepticon' : 'autobot');
    for (const [side, area] of Object.entries(CAPITAL)) expect(AREA_SIDE[area]).toBe(side);
  });

  it('reads what the world kept before the record was', () => {
    const r = createRecord({ storage: memory({ [KEYS.world]: { done: ['hold-gates', 'kaon-pits'], area: 'kaon' } }) });
    const s = r.get();
    expect(s.side).toBe('decepticon');
    expect(s.area).toBe('kaon');
    expect(s.done).toEqual(['hold-gates', 'kaon-pits']);
    expect(s.at).toEqual({ autobot: 'iacon', decepticon: 'kaon' });
  });

  it('reads the relics, Roll out’s bests and the achievements from their own keys', () => {
    const r = createRecord({
      storage: memory({
        [KEYS.relics.autobot]: ['star-saber', 'omega-keys'],
        [KEYS.relics.decepticon]: ['immobilizer'],
        [KEYS.best.autobot]: { jasper: 1200, mission: 3400 },
        [KEYS.reached.autobot]: 2,
        [KEYS.reached.decepticon]: 9,
        [KEYS.achievements]: ['cyMatrix', 'explorer'],
      }),
    });
    const s = r.get();
    expect(s.relics).toEqual({ autobot: ['star-saber', 'omega-keys'], decepticon: ['immobilizer'] });
    expect(s.rollout.autobot).toEqual({ best: { jasper: 1200, mission: 3400 }, reached: 2 });
    expect(s.rollout.decepticon).toEqual({ best: {}, reached: 2 });
    expect(s.achievements).toEqual(['cyMatrix', 'explorer']);
  });

  it('survives anything in storage, and no storage at all', () => {
    const m = memory({ [KEYS.world]: { done: 'all', area: 'unicron', side: 'quintesson', met: [1, 'jazz', 'jazz'], energon: -4, at: { autobot: 'kaon' } }, [KEYS.relics.autobot]: 'none', [KEYS.best.autobot]: [1], [KEYS.achievements]: { a: 1 } });
    m.raw(KEYS.relics.decepticon, '{not json');
    const s = createRecord({ storage: m }).get();
    expect(s.side).toBe('autobot');
    expect(s.area).toBe('iacon');
    expect(s.done).toEqual([]);
    expect(s.met).toEqual(['jazz']);
    expect(s.energon).toBe(0);
    expect(s.relics).toEqual({ autobot: [], decepticon: [] });
    expect(s.rollout.autobot.best).toEqual({});
    expect(s.achievements).toEqual([]);
    const none = createRecord({ storage: null });
    expect(none.get().side).toBe('autobot');
    expect(none.setSide('decepticon')).toBe(true);
    expect(none.get().side).toBe('decepticon'); // (kept for the page, where nothing can be kept longer)
    const broken = createRecord({
      storage: {
        getItem: () => {
          throw new Error('denied');
        },
        setItem: () => {
          throw new Error('full');
        },
      },
    });
    expect(broken.world({ done: ['matrix'] })).toBe(true);
    expect(broken.get().done).toEqual(['matrix']);
  });

  it('one side: changing it moves the area to where that side was', () => {
    const m = memory();
    const r = createRecord({ storage: m });
    r.world({ area: 'base' });
    expect(r.get()).toMatchObject({ side: 'autobot', area: 'base' });
    expect(r.setSide('decepticon')).toBe(true);
    expect(r.get()).toMatchObject({ side: 'decepticon', area: 'kaon', at: { autobot: 'base', decepticon: 'kaon' } });
    expect(r.setSide('decepticon')).toBe(false);
    expect(r.setSide('quintesson')).toBe(false);
    r.setSide('autobot');
    expect(r.get()).toMatchObject({ side: 'autobot', area: 'base' });
    // and kept, in a shape the world's old reader still reads
    expect(m.read(KEYS.world)).toMatchObject({ side: 'autobot', area: 'base', done: [] });
    expect(createRecord({ storage: m }).get()).toEqual(r.get());
  });

  it('one side: an area crossed to in the world is its side', () => {
    const r = createRecord({ storage: memory() });
    r.world({ area: 'kaon' });
    expect(r.get().side).toBe('decepticon');
    r.world({ area: 'jasper' });
    expect(r.get()).toMatchObject({ side: 'autobot', area: 'jasper', at: { autobot: 'jasper', decepticon: 'kaon' } });
    r.world({ area: 'unicron' });
    expect(r.get().area).toBe('jasper');
  });

  it('the world only ever adds: missions, who was met, the energon', () => {
    const r = createRecord({ storage: memory() });
    r.world({ done: ['hold-gates'], met: ['grimlock'], energon: 3 });
    r.world({ done: ['energon-run', 'hold-gates'], met: ['bumblebee'], energon: 2 });
    expect(r.get()).toMatchObject({ done: ['hold-gates', 'energon-run'], met: ['grimlock', 'bumblebee'], energon: 3 });
    r.world({ energon: 11.9 });
    expect(r.get().energon).toBe(11);
  });

  it('tells whoever listens, once a change, and not when nothing changed', () => {
    const m = memory();
    const r = createRecord({ storage: m });
    let told = 0;
    const off = r.subscribe(() => told++);
    const before = r.get();
    expect(r.world({ done: [], area: 'iacon', met: [], energon: 0 })).toBe(false);
    expect(told).toBe(0);
    expect(m.writes).toBe(0);
    expect(r.get()).toBe(before); // (the same object until something changes: useSyncExternalStore's rule)
    expect(r.world({ done: ['hold-gates'] })).toBe(true);
    expect(told).toBe(1);
    expect(r.get()).not.toBe(before);
    expect(r.get()).toBe(r.get());
    off();
    r.setSide('decepticon');
    expect(told).toBe(1);
  });

  it('a listener that stops listening as it is told does not skip the next', () => {
    const r = createRecord({ storage: memory() });
    const heard = [];
    const off = r.subscribe(() => {
      heard.push('a');
      off();
    });
    r.subscribe(() => heard.push('b'));
    r.setSide('decepticon');
    expect(heard).toEqual(['a', 'b']);
  });

  it('keeps a relic once, in its side’s vault, under the key it always had', () => {
    const m = memory({ [KEYS.relics.autobot]: ['star-saber'] });
    const r = createRecord({ storage: m });
    expect(r.relic('autobot', 'omega-keys')).toBe(true);
    expect(r.relic('autobot', 'omega-keys')).toBe(false);
    expect(r.relic('decepticon', 'omega-keys')).toBe(true);
    expect(r.relic('quintesson', 'omega-keys')).toBe(false);
    expect(m.read(KEYS.relics.autobot)).toEqual(['star-saber', 'omega-keys']);
    expect(r.get().relics).toEqual({ autobot: ['star-saber', 'omega-keys'], decepticon: ['omega-keys'] });
  });

  it('Roll out’s seam: a best only when it is one, the reach only further', () => {
    const m = memory({ [KEYS.best.autobot]: { jasper: 1000 } });
    const r = createRecord({ storage: m });
    let told = 0;
    r.subscribe(() => told++);
    expect(r.rolloutBest('autobot', 'jasper', 900)).toBe(false);
    expect(r.rolloutBest('autobot', 'jasper', 1500)).toBe(true);
    expect(r.rolloutBest('autobot', 'mission', 10)).toBe(true);
    expect(r.rolloutBest('autobot', 'mission', Number.NaN)).toBe(false);
    expect(r.rolloutBest('decepticon', 'jasper', 5)).toBe(true);
    expect(m.read(KEYS.best.autobot)).toEqual({ jasper: 1500, mission: 10 });
    expect(m.read(KEYS.best.decepticon)).toEqual({ jasper: 5 });
    expect(r.rolloutReached('autobot', 1)).toBe(true);
    expect(r.rolloutReached('autobot', 1)).toBe(false);
    expect(r.rolloutReached('autobot', 0)).toBe(false);
    expect(r.rolloutReached('autobot', 7)).toBe(true);
    expect(m.read(KEYS.reached.autobot)).toBe(2);
    expect(r.get().rollout).toEqual({ autobot: { best: { jasper: 1500, mission: 10 }, reached: 2 }, decepticon: { best: { jasper: 5 }, reached: 0 } });
    expect(told).toBe(5);
  });

  it('looks again when asked: an achievement, or another tab’s work', () => {
    const m = memory();
    const r = createRecord({ storage: m });
    let told = 0;
    r.subscribe(() => told++);
    expect(r.refresh()).toBe(false);
    m.setItem(KEYS.achievements, JSON.stringify(['cyMatrix']));
    m.setItem(KEYS.world, JSON.stringify({ done: ['matrix'], area: 'iacon' }));
    expect(r.refresh()).toBe(true);
    expect(told).toBe(1);
    expect(r.get()).toMatchObject({ done: ['matrix'], achievements: ['cyMatrix'] });
  });

  it('an achievement earned as a mission ends is in the same telling', () => {
    const m = memory();
    const r = createRecord({ storage: m });
    m.setItem(KEYS.achievements, JSON.stringify(['cyHoldGates']));
    r.world({ done: ['hold-gates'] });
    expect(r.get()).toMatchObject({ done: ['hold-gates'], achievements: ['cyHoldGates'] });
  });

  it('hears another tab through the storage event, while anyone listens', () => {
    const m = memory();
    const on = {};
    const target = { addEventListener: (type, fn) => (on[type] = fn), removeEventListener: (type) => delete on[type] };
    const r = createRecord({ storage: m, target });
    expect(on.storage).toBeUndefined();
    let told = 0;
    const off = r.subscribe(() => told++);
    m.setItem(KEYS.relics.autobot, JSON.stringify(['star-saber']));
    on.storage({ key: KEYS.relics.autobot });
    expect(told).toBe(1);
    on.storage({ key: 'tp-something-else' });
    expect(told).toBe(1);
    off();
    expect(on.storage).toBeUndefined();
  });

  it('what it hands out cannot be changed under it', () => {
    const r = createRecord({ storage: memory() });
    const s = r.get();
    expect(() => s.done.push('matrix')).toThrow();
    expect(() => (s.rollout.autobot.best.jasper = 1)).toThrow();
  });
});
