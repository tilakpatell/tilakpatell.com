import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BESTS_KEY, SONGS_KEY, readSongs, writeSong, PAR, PAR_SHARE, better, clockOf, endRun, medalOf, newRun, parOf, readBests, rearms, recordLine, starsOf, tallyRun, writeBest } from './records';
import { DESTINATIONS } from './destinations';

const KINDS = ['power', 'deal', 'freeze', 'find', 'sequence', 'climb'];
const games = DESTINATIONS.filter((d) => KINDS.some((k) => d[k]));

describe('a place’s stars', () => {
  it('gives one for the win, one under par and one for a clean run', () => {
    expect(starsOf({ t: 30, par: 20, clean: false })).toBe(1);
    expect(starsOf({ t: 20, par: 20, clean: false })).toBe(2);
    expect(starsOf({ t: 30, par: 20, clean: true })).toBe(2);
    expect(starsOf({ t: 12, par: 20, clean: true })).toBe(3);
  });

  it('names a medal for each count of stars, and none for none', () => {
    expect([0, 1, 2, 3].map(medalOf)).toEqual([null, 'bronze', 'silver', 'gold']);
  });
});

describe('a best', () => {
  it('is beaten by more stars, or as many and faster', () => {
    expect(better({ t: 50, stars: 1 }, undefined)).toBe(true);
    expect(better({ t: 50, stars: 2 }, { t: 10, stars: 1 })).toBe(true);
    expect(better({ t: 9, stars: 2 }, { t: 10, stars: 2 })).toBe(true);
    expect(better({ t: 10, stars: 2 }, { t: 10, stars: 2 })).toBe(false);
    expect(better({ t: 5, stars: 1 }, { t: 30, stars: 2 })).toBe(false);
  });
});

describe('the save', () => {
  // a browser's localStorage, as a plain map
  let m;
  beforeEach(() => {
    m = new Map();
    vi.stubGlobal('window', { localStorage: { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('is an empty book on a first visit, or a key that isn’t one', () => {
    expect(readBests()).toEqual({});
    m.set(BESTS_KEY, '[1,2]');
    expect(readBests()).toEqual({});
  });

  it('keeps a song’s best by chart: more points beat it, as many don’t', () => {
    expect(readSongs()).toEqual({});
    expect(writeSong('show', { score: 9000, grade: 'A' })).toEqual({ kept: true, best: { score: 9000, grade: 'A' } });
    expect(writeSong('show', { score: 9000, grade: 'S' })).toEqual({ kept: false, best: { score: 9000, grade: 'A' } });
    expect(writeSong('show', { score: 8000, grade: 'S' }).kept).toBe(false);
    writeSong('stomp', { score: 4000, grade: 'B' });
    expect(readSongs()).toEqual({ show: { score: 9000, grade: 'A' }, stomp: { score: 4000, grade: 'B' } });
    expect(JSON.parse(m.get(SONGS_KEY)).stomp.score).toBe(4000);
  });

  it('keeps a run that beats the best and leaves the rest alone', () => {
    expect(writeBest('vat', { t: 18.26, stars: 2 })).toEqual({ kept: true, best: { t: 18.3, stars: 2 } });
    expect(writeBest('vat', { t: 30, stars: 1 })).toEqual({ kept: false, best: { t: 18.3, stars: 2 } });
    writeBest('needful', { t: 12, stars: 3 });
    expect(readBests()).toEqual({ vat: { t: 18.3, stars: 2 }, needful: { t: 12, stars: 3 } });
  });
});

describe('par', () => {
  it('is set for every place run on a game, and inside its clock where it has one', () => {
    for (const d of games) {
      const par = parOf(d);
      expect(par, d.id).toBeGreaterThan(0);
      const clock = clockOf(d);
      if (clock) expect(par, d.id).toBeLessThan(clock);
    }
  });

  it('is a share of a clocked game’s clock, and the table’s for the rest', () => {
    const micro = DESTINATIONS.find((d) => d.id === 'microverse');
    expect(parOf(micro)).toBe(Math.round(PAR_SHARE * micro.power.s));
    const vat = DESTINATIONS.find((d) => d.id === 'vat');
    expect(parOf(vat)).toBe(PAR.vat);
    expect(parOf({ id: 'nowhere' })).toBe(null);
  });

  it('has no row in the table for a place that has no game', () => {
    for (const id of Object.keys(PAR)) expect(games.some((d) => d.id === id), id).toBe(true);
  });
});

describe('a run', () => {
  it('times only while the game is under way, and marks what spoils it', () => {
    let r = newRun();
    r = tallyRun(r, { phase: 'idle', dt: 1 });
    expect(r.t).toBe(0);
    r = tallyRun(r, { phase: 'run', dt: 0.05 });
    r = tallyRun(r, { phase: 'in', dt: 0.05, seen: true });
    expect(r).toMatchObject({ seen: true, hurt: false });
    expect(r.t).toBeCloseTo(0.1);
    r = tallyRun(r, { phase: 'run', dt: 5, hurt: true });
    // (a frame counts for a tenth of a second at most: a hidden tab is no time)
    expect(r.t).toBeCloseTo(0.2);
    expect(r.hurt).toBe(true);
    r = tallyRun(r, { phase: 'won', dt: 1 });
    expect(r.t).toBeCloseTo(0.2);
  });

  it('ends as a time and its stars', () => {
    expect(endRun({ ...newRun(), t: 10 }, 15)).toEqual({ t: 10, stars: 3 });
    expect(endRun({ ...newRun(), t: 10, seen: true }, 15)).toEqual({ t: 10, stars: 2 });
    expect(endRun({ ...newRun(), t: 20, hurt: true }, 15)).toEqual({ t: 20, stars: 1 });
  });

  it('says how it went, and a new best', () => {
    expect(recordLine({ t: 12.34, stars: 2 }, { kept: true, best: { t: 12.3, stars: 2 } }, 15)).toBe('Run: 12.3 s, ★★☆ (par 15 s). A new best.');
    expect(recordLine({ t: 20, stars: 1 }, { kept: false, best: { t: 12.3, stars: 2 } }, 15)).toBe('Run: 20.0 s, ★☆☆ (par 15 s). Best: 12.3 s, ★★☆.');
  });
});

describe('a won game dealt again', () => {
  it('is dealt at once where nothing starts it but a press', () => {
    for (const kind of ['power', 'deal', 'find', 'sequence']) expect(rearms(kind, {}), kind).toBe(true);
  });

  it('waits for him to be down on the ground for a climb, so the top isn’t a win again at once', () => {
    expect(rearms('climb', { morty: { y: 6, air: false } })).toBe(false);
    expect(rearms('climb', { morty: { y: 0.2, air: true } })).toBe(false);
    expect(rearms('climb', { morty: { y: 0, air: false } })).toBe(true);
  });

  it('waits for the next visit for a freeze, which his first step starts', () => {
    expect(rearms('freeze', { morty: { y: 0, air: false } })).toBe(false);
  });
});
