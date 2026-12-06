import { describe, expect, it } from 'vitest';
import { PIN, RANK, crowded, farOf, metres, parts, say, wayMark, widthOf } from './compassBar';

// (an element as far as the bar's writing knows one: its words, counted as they are written)
const el = () => {
  const e = { writes: 0, text: '' };
  Object.defineProperty(e, 'textContent', {
    get: () => e.text,
    set(v) {
      e.text = v;
      e.writes++;
    },
  });
  return e;
};
const mark = () => {
  const b = el();
  const d = el();
  const attrs = new Set();
  return { b, d, attrs, querySelector: (q) => (q === 'b' ? b : q === '.d' ? d : null), setAttribute: (k) => attrs.add(k), removeAttribute: (k) => attrs.delete(k) };
};

describe('the compass bar’s writing', () => {
  it('rounds a distance as it is read: a metre near by, five further off, then kilometres', () => {
    expect(metres(41.6)).toBe('42 m');
    expect(metres(313)).toBe('315 m');
    expect(metres(994)).toBe('995 m');
    expect(metres(1240)).toBe('1.2 km');
    expect(metres(-3)).toBe('0 m');
  });

  it('writes a mark’s words only when they change, and finds its parts once', () => {
    const m = mark();
    const { d } = parts(m);
    say(d, '42 m');
    say(d, '42 m');
    say(d, '43 m');
    expect(d.writes).toBe(2);
    expect(d.textContent).toBe('43 m');
    expect(() => say(null, 'x')).not.toThrow();
    expect(parts(m)).toBe(parts(m));
  });

  it('labels a pooled mark by its place: a question mark till found, its short name after', () => {
    const m = mark();
    const way = { kind: 'outpost', found: false };
    wayMark(m, way);
    wayMark(m, way);
    expect(m.b.textContent).toBe('?');
    expect(m.b.writes).toBe(1);
    expect(m.attrs.has('data-found')).toBe(false);
    way.found = true;
    wayMark(m, way);
    expect(m.b.textContent).toBe('Outpost');
    expect(m.attrs.has('data-found')).toBe(true);
    // (the slot handed to another place)
    wayMark(m, { kind: 'town', found: false });
    expect(m.b.textContent).toBe('?');
    expect(m.attrs.has('data-found')).toBe(false);
  });

  it('reads a mark’s distance again only when its rounding moves, and has none for a mark without one', () => {
    const m = mark();
    const a = farOf(m, 312.2);
    expect(a).toBe('310 m');
    expect(farOf(m, 311.9)).toBe(a);
    expect(farOf(m, 314)).toBe('315 m');
    expect(farOf(m, 1240)).toBe('1.2 km');
    expect(farOf(m, 1249)).toBe('1.2 km');
    expect(farOf(m, 1251)).toBe('1.3 km');
    expect(farOf({ querySelector: () => null }, 40)).toBe('');
  });

  it('holds what you are on short of where the bar fades', () => {
    expect(PIN).toBeGreaterThan(0.4);
    expect(PIN).toBeLessThanOrEqual(0.64);
  });
});

describe('marks on near bearings', () => {
  const m = (x, label, far, rank = RANK.place) => ({ x, w: widthOf(label, '315 m'), rank, far, label });
  const gives = (list) => crowded(list).filter((q) => q.gives).map((q) => q.label);

  it('the nearer place keeps its words, the further gives way; apart, both are written', () => {
    // (Jedha: three names in one smear)
    expect(gives([m(0, 'The fallen guardians', 420), m(18, 'The Temple of the Kyber', 300), m(-30, 'Saw Gerrera’s camp', 610)])).toEqual(['The fallen guardians', 'Saw Gerrera’s camp']);
    expect(gives([m(-120, 'The Temple of the Kyber', 300), m(120, 'Saw Gerrera’s camp', 610)])).toEqual([]);
  });

  it('what you are on keeps its words over anything, then the ship; a compass point gives way to them all', () => {
    expect(gives([m(0, 'Mos Eisley', 40), m(6, '◆', 900, RANK.quest)])).toEqual(['Mos Eisley']);
    expect(gives([m(0, 'Mos Eisley', 40), m(10, 'Ship', 900, RANK.ship)])).toEqual(['Mos Eisley']);
    expect(gives([m(4, 'N', 1000, RANK.point), m(0, 'Ship', 60, RANK.ship)])).toEqual(['N']);
  });

  it('one that gave way hides nothing: the next is judged against what is written', () => {
    // (B gives way to A; C is clear of A, and only B, which is not written, is near it)
    const a = m(0, 'Aaaaaaaaaa', 10);
    const b = m(70, 'Bbbbbbbbbb', 20);
    const c = m(140, 'Cccccccccc', 30);
    expect(gives([a, b, c])).toEqual(['Bbbbbbbbbb']);
  });

  it('judges only the marks it is given the count of (a pool, reused frame to frame)', () => {
    const pool = [m(0, 'Aaaa', 10), m(5, 'Bbbb', 20), m(6, 'stale', 1)];
    crowded(pool, 2);
    expect(pool.map((q) => Boolean(q.gives))).toEqual([false, true, false]);
  });
});

