import { describe, expect, it } from 'vitest';
import { SHOWS, crackleAt, gooAt, sinceSurge, spinAt, surgeAt, surgesEnded, spatAt } from './portalShow';

const each = Object.entries(SHOWS);
const span = (show, from, to, dt, fn) => {
  for (let t = from; t <= to; t += dt) fn(t);
};
// the surges in a stretch of the clock: [start, end] of each
const surgesIn = (show, from, to, dt = 0.02) => {
  const out = [];
  let on = null;
  span(show, from, to, dt, (t) => {
    const k = surgeAt(show, t);
    if (k > 0 && on === null) on = t;
    if (k === 0 && on !== null) (out.push([on, t]), (on = null));
  });
  return out;
};

describe('what the great gates do on their own', () => {
  it('surges now and then, each a while apart, never two at once, and not before the first minute is under way', () => {
    for (const [, show] of each) {
      expect(show.jitter + show.long).toBeLessThan(show.every);
      const surges = surgesIn(show, 0, 600);
      // (as often as its pace says, give or take the one it was in the middle of)
      expect(surges.length).toBeGreaterThanOrEqual(Math.floor(600 / show.every) - 1);
      expect(surges.length).toBeLessThanOrEqual(Math.ceil(600 / show.every) + 1);
      for (const [a, b] of surges) expect(b - a).toBeCloseTo(show.long, 1);
      for (let i = 1; i < surges.length; i++) expect(surges[i][0] - surges[i - 1][1]).toBeGreaterThan(show.every - show.jitter - show.long - 0.1);
      // (nothing at the clock's start: less motion holds it there, and a visitor arriving sees it at rest)
      expect(surgeAt(show, 0)).toBe(0);
      expect(surges[0][0]).toBeGreaterThan(5);
    }
  });

  it('rises into a surge and out of it smoothly, at its height half way through', () => {
    const show = SHOWS.rift;
    const [[a, b]] = surgesIn(show, 0, 60, 0.005);
    const mid = (a + b) / 2;
    expect(surgeAt(show, mid)).toBeGreaterThan(0.99);
    let last = 0;
    span(show, a, mid, 0.01, (t) => {
      const k = surgeAt(show, t);
      expect(k).toBeGreaterThanOrEqual(last - 1e-9);
      expect(k - last).toBeLessThan(0.05); // (no step)
      last = k;
    });
  });

  it('turns all the time, faster in a surge, never back and never with a jump', () => {
    for (const [, show] of each) {
      let last = spinAt(show, 0);
      let fastest = 0;
      let slowest = Infinity;
      const dt = 0.01;
      span(show, dt, 120, dt, (t) => {
        const s = spinAt(show, t);
        const rate = (s - last) / dt;
        expect(rate).toBeGreaterThan(show.turn * 0.99);
        expect(rate).toBeLessThan(show.turn + show.boost + 0.01);
        fastest = Math.max(fastest, rate);
        slowest = Math.min(slowest, rate);
        last = s;
      });
      expect(slowest).toBeCloseTo(show.turn, 2);
      expect(fastest).toBeGreaterThan(show.turn + show.boost * 0.98);
    }
  });

  it('keeps its turn where it was over a long visit: an hour on, still smooth', () => {
    const show = SHOWS.gate;
    const t = 3600;
    const a = spinAt(show, t);
    const b = spinAt(show, t + 0.01);
    expect(b - a).toBeGreaterThan(0);
    expect(b - a).toBeLessThan((show.turn + show.boost) * 0.011);
  });

  it('runs its goo quicker in a surge, as its swirl', () => {
    const show = SHOWS.rift;
    const [[a, b]] = surgesIn(show, 0, 60, 0.005);
    const mid = (a + b) / 2;
    const calm = gooAt(show, a - 1) - gooAt(show, a - 1.01);
    const rush = gooAt(show, mid + 0.005) - gooAt(show, mid - 0.005);
    expect(calm).toBeCloseTo(0.01, 5);
    expect(rush).toBeGreaterThan(calm * (1 + show.rush * 0.9));
  });

  it('crackles now and then, and far more in a surge, a new bolt each strike', () => {
    const show = SHOWS.rift;
    const surges = surgesIn(show, 0, 900);
    let calm = 0;
    let calmLit = 0;
    let wild = 0;
    let wildLit = 0;
    const bolts = new Set();
    span(show, 0.05, 900, 0.05, (t) => {
      const { k, bolt } = crackleAt(show, t);
      expect(k).toBeGreaterThanOrEqual(0);
      expect(k).toBeLessThanOrEqual(1);
      expect(bolt).toBeGreaterThanOrEqual(0);
      expect(bolt).toBeLessThan(1);
      const inSurge = surges.some(([a, b]) => t > a + 0.3 && t < b - 0.3);
      if (inSurge) (wild++, (wildLit += k > 0 ? 1 : 0));
      else (calm++, (calmLit += k > 0 ? 1 : 0));
      if (k > 0) bolts.add(bolt);
    });
    expect(calmLit / calm).toBeGreaterThan(0.01);
    expect(calmLit / calm).toBeLessThan(0.15);
    expect(wildLit / wild).toBeGreaterThan((calmLit / calm) * 4);
    expect(bolts.size).toBeGreaterThan(40);
    // (and none at the clock's start)
    expect(crackleAt(show, 0).k).toBe(0);
  });

  it('spits at the end of each surge: the time since, and how many ended between two frames', () => {
    for (const [, show] of each) {
      const surges = surgesIn(show, 0, 300, 0.01);
      for (const [, end] of surges) {
        expect(sinceSurge(show, end + 0.5)).toBeCloseTo(0.5, 1);
        expect(surgesEnded(show, end - 0.05, end + 0.05)).toBe(1);
        expect(surgesEnded(show, end + 0.05, end + 0.1)).toBe(0);
      }
      expect(surgesEnded(show, 0, 300)).toBe(surges.length);
      // (a frame that misses nothing: the same frame twice, or one after the clock is held)
      expect(surgesEnded(show, 40, 40)).toBe(0);
      expect(surgesEnded(show, 0, 0)).toBe(0);
      // (long since, at the start: no spit to see)
      expect(sinceSurge(show, 0)).toBeGreaterThan(2);
    }
  });

  it('flares for a breath after each spit, then is quiet', () => {
    const show = SHOWS.gate;
    const [[, end]] = surgesIn(show, 0, 80, 0.01);
    expect(spatAt(show, end + 0.02)).toBeGreaterThan(0.9);
    expect(spatAt(show, end + 0.6)).toBeLessThan(spatAt(show, end + 0.2));
    expect(spatAt(show, end + 3)).toBe(0);
    expect(spatAt(show, 0)).toBe(0);
  });

  it('gives each gate a show of its own, out of step with the others', () => {
    const starts = each.map(([, show]) => surgesIn(show, 0, 120)[0][0]);
    expect(new Set(starts.map((s) => Math.round(s))).size).toBe(starts.length);
    expect(Object.keys(SHOWS).sort()).toEqual(['back', 'gate', 'rift']);
  });
});
