import { describe, expect, it } from 'vitest';
import { PIN, farOf, metres, parts, say, wayMark } from './compassBar';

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
