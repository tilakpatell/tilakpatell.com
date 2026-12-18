import { describe, expect, it } from 'vitest';
import { paintHomeNames } from './homeNames';

// (a stand-in for the few DOM calls the painter makes: no DOM in these tests)
const fakeDoc = () => {
  const make = (tag) => ({ tag, children: [], style: {}, dataset: {}, hidden: false, textContent: '', attrs: {}, listeners: {}, appendChild(c) { this.children.push(c); return c; }, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(t, f) { this.listeners[t] = f; } });
  const doc = { createElement: make };
  const root = make('div');
  root.ownerDocument = doc;
  return root;
};
const mark = (id, o = {}) => ({ id, name: id, at: [0, 0], bearing: null, picked: false, aimed: false, docks: true, range: 1, ...o });

describe('the home stations’ names on the screen (J3)', () => {
  it('makes one button a station, named, and places it where the list says, in pixels', () => {
    const root = fakeDoc();
    paintHomeNames(root, [mark('Home', { at: [0.5, -0.5] })], { w: 1000, h: 800 });
    const [b] = root.children;
    expect(b.tag).toBe('button');
    expect(b.children.at(-1).textContent).toBe('Home');
    expect(b.style.transform).toBe('translate(750px, 600px)');
    expect(b.hidden).toBe(false);
  });

  it('puts the place the ship is going to at the edge on its bearing when it is out of the frame, and says which is aimed at and picked', () => {
    const root = fakeDoc();
    paintHomeNames(root, [mark('Projects', { at: null, bearing: 90, picked: true }), mark('Home', { aimed: true, picked: true })], { w: 1000, h: 800 });
    const [p, h] = root.children;
    expect(p.dataset.edge).toBe('out');
    expect(p.style.transform).toBe('translate(960px, 400px)');
    expect(p.style['--bearing']).toBe('90deg');
    expect(h.dataset.aimed).toBe('');
    expect(h.dataset.picked).toBe('');
    expect(p.dataset.aimed).toBe(undefined);
    expect(h.dataset.edge).toBe(undefined);
  });

  it('hides them all when the list is empty (on foot, parked, out of the home system), and reuses the buttons', () => {
    const root = fakeDoc();
    paintHomeNames(root, [mark('Home'), mark('Contact')], { w: 10, h: 10 });
    paintHomeNames(root, [], { w: 10, h: 10 });
    expect(root.children).toHaveLength(2);
    expect(root.children.every((b) => b.hidden)).toBe(true);
    paintHomeNames(root, [mark('Home')], { w: 10, h: 10 });
    expect(root.children).toHaveLength(2);
    expect(root.children.map((b) => b.hidden)).toEqual([false, true]);
  });

  it('flies to a name pressed', () => {
    const root = fakeDoc();
    const picked = [];
    paintHomeNames(root, [mark('Home')], { w: 10, h: 10, onPick: (id) => picked.push(id) });
    root.children[0].listeners.click();
    expect(picked).toEqual(['Home']);
  });
});
