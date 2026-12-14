import { describe, expect, it } from 'vitest';
import { EAT, createMawEats } from './mawEats';
import { MAW_LAID, mawAt } from './deep';

const T = 1_800_075_123;
const GONE = 2;
const away = (p, d) => [p[0] + d, p[1], p[2]];

describe('the Maw eats what it passes over (mawEats.js)', () => {
  it('tears up what is within its disk of where it is now', () => {
    const m = createMawEats({ now: () => T });
    const here = mawAt(T);
    expect(m.eaten(here)).toBe(true);
    expect(m.eaten(away(here, EAT.tear * 0.95))).toBe(true);
  });

  it('and what is within its disk of where it was in the last day, and nothing else', () => {
    const m = createMawEats({ now: () => T });
    const then = mawAt(T - EAT.wake * 0.6);
    expect(m.eaten(then)).toBe(true);
    // (a point far off every part of its path)
    let clear = null;
    for (let d = 5000; d < 200000 && !clear; d += 5000) {
      const p = [MAW_LAID[0] + d, MAW_LAID[1] + 9000, MAW_LAID[2] - d];
      if (!m.eaten(p)) clear = p;
    }
    expect(clear).not.toBeNull();
  });

  it('answers as its whole path does, asking only the cells near a point', () => {
    const m = createMawEats({ now: () => T });
    // (the path as eaten samples it: every EAT.step of the last day, and where it is now)
    const path = [];
    for (let s = Math.floor((T - EAT.wake) / EAT.step) + 1; s <= Math.floor(T / EAT.step); s++) path.push(mawAt(s * EAT.step));
    path.push(mawAt(T));
    const near = (p) => {
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1];
        const u = path[i].map((v, j) => v - a[j]);
        const w = p.map((v, j) => v - a[j]);
        const uu = u[0] * u[0] + u[1] * u[1] + u[2] * u[2];
        const k = uu > 0 ? Math.max(0, Math.min(1, (w[0] * u[0] + w[1] * u[1] + w[2] * u[2]) / uu)) : 0;
        if (Math.hypot(w[0] - u[0] * k, w[1] - u[1] * k, w[2] - u[2] * k) <= EAT.tear) return true;
      }
      return false;
    };
    let seed = 7;
    const rnd = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 2 ** 32 - 0.5) * 2;
    let eaten = 0;
    for (let n = 0; n < 3000; n++) {
      const c = path[n % path.length];
      const p = [c[0] + rnd() * 3 * EAT.tear, c[1] + rnd() * 3 * EAT.tear, c[2] + rnd() * 3 * EAT.tear];
      const want = near(p);
      eaten += want ? 1 : 0;
      expect(m.eaten(p)).toBe(want);
    }
    // (both answers are asked: some in its wake, some clear of it)
    expect(eaten).toBeGreaterThan(100);
    expect(eaten).toBeLessThan(2900);
  });

  it('gives its path over the last day, oldest first, ending where it is now', () => {
    const path = createMawEats({ now: () => T }).path();
    expect(path.length).toBeGreaterThan(EAT.wake / EAT.step - 1);
    expect(path.at(-1)).toEqual(mawAt(T));
    const first = (Math.floor((T - EAT.wake) / EAT.step) + 1) * EAT.step;
    expect(path[0]).toEqual(mawAt(first));
  });

  it('says how long till a torn place re-forms: till its wake has gone on by a day', () => {
    const m = createMawEats({ now: () => T });
    expect(m.until(mawAt(T))).toBeGreaterThan(EAT.wake - EAT.step);
    const p = mawAt(T - EAT.wake * 0.6);
    const u = m.until(p);
    expect(u).toBeGreaterThan(0);
    expect(u).toBeLessThanOrEqual(EAT.wake);
    expect(createMawEats({ now: () => T + u - EAT.step }).eaten(p)).toBe(true);
    expect(createMawEats({ now: () => T + u + EAT.step }).eaten(p)).toBe(false);
    expect(m.until([MAW_LAID[0] + 1e7, 0, 0])).toBe(0);
  });

  it('re-forms it once it has gone on by a day', () => {
    // (where it was a little over a day ago, and not near where it has been since)
    let t0 = null;
    for (let back = EAT.wake + 600; back < EAT.wake * 3 && t0 === null; back += 1800) {
      const p = mawAt(T - back);
      if (!createMawEats({ now: () => T }).eaten(p)) t0 = T - back;
    }
    expect(t0).not.toBeNull();
    const p = mawAt(t0);
    expect(createMawEats({ now: () => t0 }).eaten(p)).toBe(true);
    expect(createMawEats({ now: () => T }).eaten(p)).toBe(false);
  });

  it('follows the clock it is given, sampling again as it moves on', () => {
    let t = T;
    const m = createMawEats({ now: () => t });
    const later = mawAt(T + 3 * 3600);
    const wasEaten = m.eaten(later);
    t = T + 3 * 3600;
    expect(m.eaten(later)).toBe(true);
    expect(wasEaten).toBe(createMawEats({ now: () => T }).eaten(later));
  });

  it('wraps the expanse’s disturb: gone where it has torn, the disturb’s own answer elsewhere', () => {
    const m = createMawEats({ now: () => T });
    const here = mawAt(T);
    const far = [MAW_LAID[0] + 1e6, 0, 0];
    const calls = [];
    const base = { place: (row) => (calls.push(row.id), row.id === 'loose' ? 1 : 0), star: (s) => (s.id === 'hot' ? { heat: 0.5, gone: false } : null), extra: () => 'kept' };
    const d = m.wrap(base);
    expect(d.place({ id: 'w' }, null, { at: far }, [...here], T)).toBe(GONE);
    expect(d.place({ id: 'w' }, null, { at: [...here] }, [...far], T)).toBe(GONE); // (its star torn up: it goes with it)
    expect(d.place({ id: 'w' }, null, { at: far }, [...far], T)).toBe(0);
    expect(d.place({ id: 'loose' }, null, { at: far }, [...far], T)).toBe(1);
    expect(d.star({ id: 's', at: [...here] })).toEqual({ heat: 0, gone: true });
    expect(d.star({ id: 'hot', at: far })).toEqual({ heat: 0.5, gone: false });
    expect(d.star({ id: 's', at: far })).toBeNull();
    expect(d.extra()).toBe('kept');
    expect(calls.length).toBe(4);
    // (and with no disturb of its own)
    const alone = m.wrap(null);
    expect(alone.place({ id: 'w' }, null, { at: far }, [...here], T)).toBe(GONE);
    expect(alone.star({ id: 's', at: far })).toBeNull();
    // (a thing, a rogue or a gargantuan where it has torn: eaten, as is one its disturb's own eaten names)
    expect(alone.eaten([...here])).toBe(true);
    expect(alone.eaten(far)).toBe(false);
    expect(d.eaten(far)).toBe(false);
    expect(m.wrap({ eaten: (p) => p === far }).eaten(far)).toBe(true);
  });

  it('tells what its tear reached and its wake left since last asked, not what was torn before you came', () => {
    let t = T;
    const m = createMawEats({ now: () => t });
    const here = mawAt(T);
    const far = [MAW_LAID[0] + 1e6, 0, 0];
    const d = m.wrap(null);
    const sys = { at: far };
    const w = { id: 'w', radius: 12 };
    // (first seen torn: it was torn before, and says nothing)
    d.place({ id: 'old', radius: 5 }, null, sys, [...here], t);
    d.place(w, null, sys, [...far], t);
    expect(m.tears()).toEqual([]);
    // (the tear reaches it: once)
    d.place(w, null, sys, [...here], t);
    d.place(w, null, sys, [...here], t);
    expect(m.tears()).toEqual([{ id: 'w', at: here, r: 12, torn: true, kind: 'world' }]);
    expect(m.tears()).toEqual([]);
    // (the wake leaves it whole again)
    d.place(w, null, sys, [...far], t);
    expect(m.tears()).toEqual([{ id: 'w', at: far, r: 12, torn: false, kind: 'world' }]);
    // (gone by the planet powers: the Maw's tear is not what took it)
    const blown = m.wrap({ place: () => GONE });
    blown.place({ id: 'b', radius: 3 }, null, sys, [...far], t);
    blown.place({ id: 'b', radius: 3 }, null, sys, [...here], t);
    expect(m.tears()).toEqual([]);
    // (a world unseen a minute is forgotten: seen again, it's a first sight)
    t = T + 120;
    d.place({ id: 'x', radius: 1 }, null, sys, [...far], t);
    d.place(w, null, sys, [...mawAt(t)], t);
    expect(m.tears()).toEqual([]);
  });

  it('tells of a near star and a near thing its tear reaches and its wake leaves, as of a world', () => {
    const m = createMawEats({ now: () => T });
    const here = mawAt(T);
    const far = [MAW_LAID[0] + 1e6, 0, 0];
    const d = m.wrap(null);
    const star = { id: 'E:1,0:3', name: 'Ledex', at: far, star: { size: 40 } };
    d.star(star);
    expect(m.tears()).toEqual([]);
    star.at = [...here];
    expect(d.star(star)).toEqual({ heat: 0, gone: true });
    expect(m.tears()).toEqual([{ id: 'E:1,0:3', at: here, r: 40, torn: true, kind: 'star', name: 'Ledex' }]);
    const rock = { id: 'E:1,0:w9', reach: 300 };
    expect(d.eaten(far, rock)).toBe(false);
    expect(d.eaten(here, rock)).toBe(true);
    expect(m.tears()).toEqual([{ id: 'E:1,0:w9', at: here, r: 300, torn: true, kind: 'thing' }]);
    // (asked with no row, as the far discs ask: answered, not watched)
    expect(d.eaten(here)).toBe(true);
    expect(m.tears()).toEqual([]);
  });

  it('eats nothing while the worlds stand where they were laid (a pose’s time, 0)', () => {
    const m = createMawEats({ now: () => 0 });
    // (at 0 it has spent the last day on its path up to where it was laid; a point well off it is whole)
    expect(m.eaten(MAW_LAID)).toBe(true);
    expect(m.eaten([MAW_LAID[0] + 60000, MAW_LAID[1], MAW_LAID[2]])).toBe(false);
  });
});
