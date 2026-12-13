import { describe, expect, it } from 'vitest';
import { seeded } from '../seeded';
import { createLedger } from './ledger';
import { OFFLINE, catchUp, stepsFor } from './offline';

const memory = () => { let v = null; return { getItem: () => v, setItem: (_, x) => { v = x; } }; };
const H = OFFLINE.step;

// a few people of peoples who hunt each other, and one who trades
function town(extra = () => {}) {
  const l = createLedger({ storage: memory(), universe: 'u', now: () => 1 });
  l.notice('w1', { people: 'warden', power: 1.5 }, { type: 'met', t: 1 });
  l.notice('r1', { people: 'rime', power: 1 }, { type: 'met', t: 1 });
  l.notice('r2', { people: 'rime', power: 0.5 }, { type: 'met', t: 1 });
  l.notice('l1', { people: 'lumen', power: 1 }, { type: 'met', t: 1 });
  l.update('w1', { home: 'R:0,0' });
  l.update('r1', { home: 'R:5,5' });
  l.update('l1', { home: 'R:2,1' });
  extra(l);
  return l;
}

describe('while you were away', () => {
  it('runs at most six steps however long the gap, and none for a clock gone backwards', () => {
    expect(stepsFor(0)).toBe(0);
    expect(stepsFor(-5 * H)).toBe(0);
    expect(stepsFor(NaN)).toBe(0);
    expect(stepsFor(Infinity)).toBe(0);
    expect(stepsFor(H * 2.5)).toBe(2);
    expect(stepsFor(H * 1e9)).toBe(OFFLINE.most);
    expect(OFFLINE.most).toBe(6);
    const l = town();
    l.setClock(1000);
    expect(catchUp(l, { now: 1000 + 1e12, rand: seeded(1) }).steps).toBe(6);
    expect(l.clock()).toBe(1000 + 1e12);
    expect(catchUp(l, { now: 5, rand: seeded(1) }).steps).toBe(0);
  });

  it('does nothing on a first visit, when there is no clock yet', () => {
    const l = town();
    expect(catchUp(l, { now: 1e12, rand: seeded(1) })).toEqual({ steps: 0, news: [] });
  });

  it('resolves dealings between the people it knows, and tells the news', () => {
    const l = town();
    const { news } = catchUp(l, { elapsed: 6 * H, now: 6 * H, rand: seeded(3) });
    expect(news.length).toBeGreaterThan(0);
    expect(l.news()).toEqual(news);
    for (const n of news) {
      expect(['duel', 'raid', 'migrate', 'heal', 'home']).toContain(n.type);
      for (const id of n.who) expect(l.get(id).events.some((e) => e.by === 'world' && e.type === n.type)).toBe(true);
    }
  });

  it('is the same for the same dice (determinism)', () => {
    const a = town();
    const b = town();
    catchUp(a, { elapsed: 6 * H, now: 6 * H, rand: seeded(9) });
    catchUp(b, { elapsed: 6 * H, now: 6 * H, rand: seeded(9) });
    expect(a.people()).toEqual(b.people());
    expect(a.news()).toEqual(b.news());
  });

  it('changes nobody on account of a meeting with you', () => {
    for (let s = 1; s <= 40; s++) {
      const quiet = town();
      // the same people, but you met r1 over and over, shot it, and it has cause
      const busy = town((l) => {
        for (let i = 0; i < 10; i++) l.notice('r1', {}, { type: 'shot', t: 2 + i });
        l.notice('r1', {}, { type: 'fled', t: 20 });
        l.update('r1', { due: { why: 'revenge', t: 20 }, mark: 'burn', epithet: 'the Cracked' });
      });
      catchUp(quiet, { elapsed: 6 * H, now: 6 * H, rand: seeded(s) });
      catchUp(busy, { elapsed: 6 * H, now: 6 * H, rand: seeded(s) });
      for (const id of ['w1', 'r2', 'l1']) expect(busy.get(id)).toEqual(quiet.get(id));
      const strip = (r) => ({ status: r.status, power: r.power, home: r.home });
      expect(strip(busy.get('r1'))).toEqual(strip(quiet.get('r1')));
    }
  });

  it('leaves the dead and the authored alone', () => {
    const l = town((x) => {
      x.notice('d1', { people: 'rime' }, { type: 'downed' });
      x.notice('vader', { authored: true }, { type: 'met' });
    });
    const before = [l.get('d1'), l.get('vader')];
    for (let s = 0; s < 20; s++) catchUp(l, { elapsed: 6 * H, now: 6 * H * (s + 1), rand: seeded(s) });
    expect([l.get('d1'), l.get('vader')]).toEqual(before);
    for (const n of l.news()) expect(n.who).not.toContain('d1');
  });
});
