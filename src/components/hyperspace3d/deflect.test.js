import { describe, expect, it, vi } from 'vitest';
import { deflectInput } from './deflect';

// a document and a window just big enough: elements with text, data and children, and listeners
function page({ coarse = false } = {}) {
  const node = (tag) => {
    const n = {
      tag,
      dataset: {},
      children: [],
      text: '',
      className: '',
      attrs: {},
      setAttribute: (k, v) => (n.attrs[k] = v),
      append: (...xs) => n.children.push(...xs),
      appendChild: (x) => n.children.push(x),
      remove: () => (n.removed = true),
      get textContent() {
        return n.text + n.children.map((c) => (typeof c === 'string' ? c : c.textContent)).join('');
      },
      set textContent(v) {
        n.text = v;
        n.children = [];
      },
    };
    return n;
  };
  const body = node('body');
  const listeners = {};
  const win = {
    matchMedia: () => ({ matches: coarse }),
    addEventListener: (type, fn) => ((listeners[type] ??= new Set()).add(fn)),
    removeEventListener: (type, fn) => listeners[type]?.delete(fn),
  };
  const fire = (type, e) => {
    for (const fn of listeners[type] ?? []) fn(e);
  };
  return { doc: { body, createElement: node }, win, fire, listeners, shown: () => body.children[0] };
}
const key = (code = 'Space') => ({ code, repeat: false, preventDefault: vi.fn(), stopImmediatePropagation: vi.fn() });
const ready = { prompt: 'ready', turned: 0, hit: 0, last: null, lastAt: -Infinity, s: 2 };

describe('the deflector’s say and its presses', () => {
  it('says nothing, and makes nothing, till a bolt is on its way', () => {
    const p = page();
    const ui = deflectInput({ look: 'gate', press: vi.fn(), doc: p.doc, win: p.win });
    ui.set({ ...ready, prompt: null });
    expect(p.shown()).toBeUndefined();
    ui.set(ready);
    expect(p.shown().className).toBe('hyperspace-deflect');
    expect(p.shown().dataset.look).toBe('gate');
    expect(p.shown().textContent).toContain('Space');
    expect(p.shown().textContent).toContain('click to deflect');
    ui.dispose();
    expect(p.shown().removed).toBe(true);
    expect(p.listeners.keydown.size).toBe(0);
  });

  it('asks for a tap on a touch screen', () => {
    const p = page({ coarse: true });
    const ui = deflectInput({ look: 'rift', press: vi.fn(), doc: p.doc, win: p.win });
    ui.set(ready);
    expect(p.shown().textContent).toContain('Tap to deflect');
  });

  it('raises the deflector on Space, a click or a tap while it asks, and keeps Space from the page then', () => {
    const p = page();
    const press = vi.fn(() => true);
    const ui = deflectInput({ look: 'gate', press, doc: p.doc, win: p.win });
    const early = key();
    p.fire('keydown', early);
    p.fire('pointerdown', {});
    expect(press).not.toHaveBeenCalled();
    expect(early.stopImmediatePropagation).not.toHaveBeenCalled(); // (the page’s, while nothing is asked)
    ui.set(ready);
    const space = key();
    p.fire('keydown', space);
    expect(press).toHaveBeenCalledTimes(1);
    expect(space.preventDefault).toHaveBeenCalled();
    expect(space.stopImmediatePropagation).toHaveBeenCalled();
    p.fire('keydown', key('KeyW'));
    expect(press).toHaveBeenCalledTimes(1);
    p.fire('pointerdown', {});
    expect(press).toHaveBeenCalledTimes(2);
  });

  it('says how each bolt landed for a moment, and how many it has turned', () => {
    const p = page();
    const ui = deflectInput({ look: 'gate', press: vi.fn(), doc: p.doc, win: p.win });
    ui.set({ ...ready, turned: 1, last: 'turned', lastAt: 2, s: 2.1 });
    expect(p.shown().dataset.state).toBe('turned');
    expect(p.shown().textContent).toContain('Deflected!');
    expect(p.shown().textContent).toContain('1 turned');
    ui.set({ ...ready, turned: 1, hit: 1, last: 'hit', lastAt: 2.4, s: 2.5 });
    expect(p.shown().textContent).toContain('Shields holding');
    ui.set({ ...ready, prompt: null, turned: 1, hit: 1, last: 'hit', lastAt: 2.4, s: 4 });
    expect('gone' in p.shown().dataset).toBe(true);
  });

  it('is nothing where there is no page to say it on', () => {
    const ui = deflectInput({ look: 'gate', press: vi.fn(), doc: null, win: null });
    expect(() => ui.set(ready)).not.toThrow();
    expect(() => ui.dispose()).not.toThrow();
  });
});
