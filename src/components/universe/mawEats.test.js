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
  });

  it('eats nothing while the worlds stand where they were laid (a pose’s time, 0)', () => {
    const m = createMawEats({ now: () => 0 });
    // (at 0 it has spent the last day on its path up to where it was laid; a point well off it is whole)
    expect(m.eaten(MAW_LAID)).toBe(true);
    expect(m.eaten([MAW_LAID[0] + 60000, MAW_LAID[1], MAW_LAID[2]])).toBe(false);
  });
});
