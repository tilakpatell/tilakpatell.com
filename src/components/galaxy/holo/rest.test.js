import { describe, expect, it } from 'vitest';
import { REST_HZ, createRest, writeLabel } from './rest';

// the frames a display of `hz` gives over `ms`, a little jitter on each as a real one has
const frames = (hz, ms) => Array.from({ length: Math.floor((ms * hz) / 1000) }, (_, i) => (i * 1000) / hz + (i % 3) * 0.4);

describe('the holotable at rest', () => {
  it('draws a still map at 30 a second, whatever the display’s rate', () => {
    for (const hz of [60, 120, 144]) {
      const due = createRest();
      const drawn = frames(hz, 2000).filter((t) => due(t, false)).length;
      expect(drawn / 2).toBeGreaterThanOrEqual(REST_HZ - 2);
      expect(drawn / 2).toBeLessThanOrEqual(REST_HZ + 1);
    }
  });

  it('draws half a 60 Hz display’s frames, every other one', () => {
    const due = createRest();
    const drawn = frames(60, 1000).map((t) => due(t, false));
    expect(drawn.slice(0, 8)).toEqual([true, false, true, false, true, false, true, false]);
  });

  it('draws every frame something moves, the first of them included, and the first frame of all', () => {
    const due = createRest();
    expect(due(0, false)).toBe(true);
    expect(due(16.7, false)).toBe(false);
    expect(due(20, true)).toBe(true);
    expect(due(36.7, true)).toBe(true);
    expect(due(53.4, true)).toBe(true);
    // (still again: the next after a gap)
    expect(due(70, false)).toBe(false);
    expect(due(90, false)).toBe(true);
  });

  it('draws when the clock goes back (a page’s timeline reset), rather than waiting on it', () => {
    const due = createRest();
    due(1000, false);
    expect(due(5, false)).toBe(true);
  });
});

// a label element’s writes, counted
function fakeLabel() {
  const writes = [];
  const attrs = new Set();
  const data = {};
  const el = {
    attrs,
    writes,
    style: {
      set transform(v) {
        writes.push(['transform', v]);
        this._tf = v;
      },
      get transform() {
        return this._tf;
      },
    },
    toggleAttribute(name, on) {
      writes.push([name, on]);
      if (on) attrs.add(name);
      else attrs.delete(name);
    },
    dataset: new Proxy(data, {
      set(t, k, v) {
        writes.push([k, v]);
        t[k] = v;
        return true;
      },
      deleteProperty(t, k) {
        writes.push([k, null]);
        delete t[k];
        return true;
      },
    }),
  };
  return el;
}

describe('a label written only where it changed', () => {
  const at = { tf: 'translate3d(10.0px, 20.0px, 0)', off: false, tag: false, quiet: false, place: 'r', hang: 'u' };

  it('writes the whole of a label it hasn’t given anything yet', () => {
    const el = fakeLabel();
    expect(writeLabel(el, at, undefined)).toBe(true);
    expect(el.style.transform).toBe(at.tf);
    expect(el.dataset.place).toBe('r');
    expect(el.dataset.hang).toBe('u');
    expect([...el.attrs]).toEqual([]);
    // (the page’s first render has it off and quiet: the first frame takes both away)
    expect(el.writes.map(([k]) => k)).toEqual(['transform', 'data-off', 'data-tag', 'data-quiet', 'place', 'hang']);
  });

  it('writes nothing when nothing changed', () => {
    const el = fakeLabel();
    writeLabel(el, at, undefined);
    el.writes.length = 0;
    for (let i = 0; i < 10; i++) expect(writeLabel(el, { ...at }, at)).toBe(false);
    expect(el.writes).toEqual([]);
  });

  it('writes only what changed: a move its transform, a flag its flag', () => {
    const el = fakeLabel();
    writeLabel(el, at, undefined);
    el.writes.length = 0;
    const moved = { ...at, tf: 'translate3d(11.0px, 20.0px, 0)' };
    expect(writeLabel(el, moved, at)).toBe(true);
    expect(el.writes).toEqual([['transform', 'translate3d(11.0px, 20.0px, 0)']]);
    el.writes.length = 0;
    writeLabel(el, { ...moved, off: true, quiet: true, hang: null }, moved);
    expect(el.writes).toEqual([
      ['data-off', true],
      ['data-quiet', true],
      ['hang', null],
    ]);
    expect([...el.attrs].sort()).toEqual(['data-off', 'data-quiet']);
    expect('hang' in el.dataset).toBe(false);
  });
});
