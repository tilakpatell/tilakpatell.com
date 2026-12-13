import { describe, expect, it } from 'vitest';
import { attr, flag, gaugeEls, meter, style, text } from './gauges';

// an element, as far as a gauge needs one: what was written to it, and how often
const el = (name = null, children = []) => {
  const e = {
    name,
    attrs: {},
    style: {},
    writes: 0,
    children,
    textContent: '',
    getAttribute: (k) => (k === 'data-g' ? name : (e.attrs[k] ?? null)),
    setAttribute: (k, v) => {
      e.attrs[k] = v;
      e.writes++;
    },
    removeAttribute: (k) => {
      delete e.attrs[k];
      e.writes++;
    },
    querySelector: (s) => (s === '.shire-meter-bar > span' ? (e.bar ?? null) : null),
    querySelectorAll: () => children,
  };
  return e;
};
const bar = () => {
  const b = { set: 0 };
  let t = '';
  b.style = {
    get transform() {
      return t;
    },
    set transform(v) {
      t = v;
      b.set++;
    },
  };
  return b;
};

describe('a town’s gauges, written to their elements', () => {
  it('finds each element by its data-g name, and forgets the ones gone', () => {
    const a = el('gaze');
    const b = el('pull');
    const into = { old: el('old') };
    gaugeEls({ querySelectorAll: () => [a, b] }, into);
    expect(into).toEqual({ gaze: a, pull: b });
    expect(gaugeEls(null, into)).toEqual({});
  });

  it('a meter says its value and fills its bar as React wrote them', () => {
    const m = el('gaze');
    m.bar = bar();
    meter(m, 0.35, 0.3456);
    expect(m.attrs['aria-valuenow']).toBe('0.35');
    expect(m.bar.style.transform).toBe('scaleX(0.3456)');
  });

  it('writes nothing when nothing changed, and nothing to an element not on show', () => {
    const m = el('gaze');
    m.bar = bar();
    meter(m, 12, 0.5);
    meter(m, 12, 0.5);
    expect(m.writes).toBe(1);
    expect(m.bar.set).toBe(1);
    meter(m, 12, 0.6);
    expect(m.writes).toBe(1);
    expect(m.bar.set).toBe(2);
    expect(() => {
      meter(null, 1, 1);
      style(undefined, 'left', '1%');
      attr(null, 'aria-label', 'x');
      flag(null, 'data-out', true);
      text(null, 'x');
    }).not.toThrow();
  });

  it('a new element (one React has just made) is written at once', () => {
    const one = el('gaze');
    one.bar = bar();
    meter(one, 3, 0.3);
    const two = el('gaze');
    two.bar = bar();
    meter(two, 3, 0.3);
    expect(two.attrs['aria-valuenow']).toBe('3');
    expect(two.bar.style.transform).toBe('scaleX(0.3)');
  });

  it('a style, an attribute, a flag and a word each go once a change', () => {
    const e = el('you');
    style(e, 'left', '40%');
    style(e, 'left', '40%');
    style(e, 'bottom', '7%');
    expect(e.style).toEqual({ left: '40%', bottom: '7%' });
    attr(e, 'aria-label', 'The tap: 40 percent full');
    attr(e, 'aria-label', 'The tap: 40 percent full');
    expect(e.attrs['aria-label']).toBe('The tap: 40 percent full');
    expect(e.writes).toBe(1);
    flag(e, 'data-out', true);
    flag(e, 'data-out', true);
    expect(e.attrs['data-out']).toBe('true'); // (as React writes a true data attribute)
    flag(e, 'data-out', false);
    expect('data-out' in e.attrs).toBe(false);
    expect(e.writes).toBe(3);
    text(e, '12 s');
    expect(e.textContent).toBe('12 s');
  });
});
