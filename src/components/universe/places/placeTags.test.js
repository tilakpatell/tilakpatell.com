import { describe, expect, it, vi } from 'vitest';
import { boxAt } from '../chartLabels';
import { shortDistance } from '../nav';
import { TAG, createPlaceTags, farText, tagSize } from './placeTags';

// a document of plain objects, counting every text and transform written; the
// box has no getBoundingClientRect at all, so a layout read would throw
function fakeDoc() {
  const writes = { text: 0, transform: 0, prop: 0 };
  const node = (tag) => {
    const attrs = new Set();
    let text = '';
    let transform = '';
    const n = {
      tag,
      children: [],
      listeners: {},
      parent: null,
      style: {
        get transform() {
          return transform;
        },
        set transform(v) {
          writes.transform++;
          transform = v;
        },
        props: {},
        setProperty(k, v) {
          writes.prop++;
          this.props[k] = v;
        },
      },
      get textContent() {
        return text;
      },
      set textContent(v) {
        writes.text++;
        text = v;
      },
      appendChild(c) {
        c.parent = n;
        n.children.push(c);
        return c;
      },
      remove() {
        if (n.parent) n.parent.children = n.parent.children.filter((c) => c !== n);
        n.parent = null;
      },
      toggleAttribute: (a, on) => (on ? attrs.add(a) : attrs.delete(a)),
      hasAttribute: (a) => attrs.has(a),
      addEventListener: (type, fn) => (n.listeners[type] = fn),
    };
    return n;
  };
  const doc = { createElement: node };
  const box = node('div');
  return { doc, box, writes };
}
const frame = { w: 1280, h: 720 };
const on = (box) => box.children.filter((c) => c.hasAttribute('data-on'));
const xy = (el) => el.style.transform.match(/-?\d+/g).map(Number);
const corner = (side, p) => {
  const [w, h] = tagSize(p.name, farText(p.dist));
  const [dx, dy] = boxAt(side, w, h, 4, 3);
  return [Math.round(p.x + dx), Math.round(p.y + dy)];
};

describe('the generated places’ name tags', () => {
  it('shows each beside its point, its name and distance as text, inside the frame', () => {
    const { doc, box } = fakeDoc();
    const tags = createPlaceTags(box, { doc });
    const a = { id: 'E:1,0:0', name: 'Ostra', dist: 1200, x: 300, y: 200 };
    const b = { id: 'E:1,0:1', name: 'Vel Anoor', dist: 64000, x: 900, y: 500 };
    tags.show([a, b], frame);
    expect(on(box)).toHaveLength(2);
    expect(xy(box.children[0])).toEqual(corner('right', a));
    expect(xy(box.children[1])).toEqual(corner('right', b));
    expect(box.children.map((c) => c.children[0].textContent)).toEqual(['Ostra', 'Vel Anoor']);
    expect(box.children[0].children[1].textContent).toBe(shortDistance(1200));
    // (at the right edge it goes left, at the bottom above it, and in a frame too small for it, nowhere)
    const edge = { id: 'E:1,0:2', name: 'Ostra', dist: 10, x: 1250, y: 360 };
    // (one line: the chip's padding and border, the gap, and the name and the distance at the mono's 6.6 px)
    expect(tagSize('Ostra', shortDistance(10))).toEqual([2 * (TAG.pad + TAG.border) + TAG.gap + 6.6 * (5 + shortDistance(10).length), TAG.h]);
    expect(TAG.h).toBe(20);
    const low = { id: 'E:1,0:3', name: 'Ostra', dist: 10, x: 640, y: 715 };
    tags.show([edge, low], frame);
    expect(xy(box.children[0])).toEqual(corner('left', edge));
    expect(xy(box.children[1])).toEqual(corner('upright', low));
    tags.show([{ ...low, x: 20, y: 15 }], { w: 40, h: 30 });
    expect(on(box)).toHaveLength(0);
  });
  it('says no distance once it would read 0: parked at a place or in its reach, a 0 read as a fault', () => {
    const { doc, box } = fakeDoc();
    const tags = createPlaceTags(box, { doc });
    tags.show([{ id: 'E:1,0:w70', name: 'Alosiselia', dist: 0, x: 300, y: 200 }], frame);
    expect(box.children[0].children[0].textContent).toBe('Alosiselia');
    expect(box.children[0].children[1].textContent).toBe('');
    expect(farText(0)).toBe('');
    expect(farText(1200)).toBe(shortDistance(1200));
    // (its chip as wide as the name alone, no gap for a distance it doesn't say)
    expect(tagSize('Alosiselia', '')).toEqual([2 * (TAG.pad + TAG.border) + TAG.advance * 10, TAG.h]);
    tags.show([{ id: 'E:1,0:w70', name: 'Alosiselia', dist: 5000, x: 300, y: 200 }], frame);
    expect(box.children[0].children[1].textContent).toBe(shortDistance(5000));
  });

  it('writes nothing when nothing changed, and two on one point never cover each other, the first beside it', () => {
    const { doc, box, writes } = fakeDoc();
    const tags = createPlaceTags(box, { doc });
    const list = [
      { id: 'a', name: 'Ostra', dist: 100, x: 400, y: 300 },
      { id: 'b', name: 'Mire', dist: 200, x: 400, y: 300 },
    ];
    tags.show(list, frame);
    expect(xy(box.children[0])).toEqual(corner('right', list[0]));
    expect(xy(box.children[1])).toEqual(corner('left', list[1]));
    const was = { ...writes };
    tags.show(list, frame);
    expect(writes).toEqual(was);
  });
  it('keeps clear of authored names and reports just the places actually labelled', () => {
    const { doc, box } = fakeDoc();
    const tags = createPlaceTags(box, { doc });
    const place = { id: 'a', name: 'Ostra', dist: 100, x: 400, y: 300 };
    const rect = { x: 0, y: 56, w: 500, h: 420 };
    const sign = { x0: 405, y0: 278, x1: 500, y1: 322 };
    expect(tags.show([place], { ...frame, rect, obstacles: [sign] })).toEqual([place]);
    expect(xy(box.children[0])).toEqual(corner('left', place));
    expect(tags.show([place], { ...frame, rect: { ...rect, w: 40 } })).toEqual([]);
    expect(on(box)).toHaveLength(0);
  });
  it('uses the rendered font metrics when the tag type grows', () => {
    const { doc, box } = fakeDoc();
    let resize;
    doc.defaultView = {
      ResizeObserver: class {
        constructor(callback) { resize = callback; }
        observe() {}
        disconnect() {}
      },
    };
    const tags = createPlaceTags(box, { doc });
    const place = { id: 'a', name: 'Ostra', dist: 100, x: 60, y: 20 };
    const shallow = { w: 180, h: 40 };
    expect(tags.show([place], shallow)).toEqual([place]);
    resize([{ contentRect: { width: 100 }, borderBoxSize: [{ blockSize: 44 }] }]);
    expect(tags.show([place], shallow)).toEqual([]);
    expect(tags.show([place], { ...shallow, h: 80 })).toEqual([place]);
    tags.dispose();
    expect(box.children).toHaveLength(0);
  });
  it('marks the one the nose is on, and only it, writing the mark only when it moves', () => {
    const { doc, box, writes } = fakeDoc();
    const tags = createPlaceTags(box, { doc });
    const a = { id: 'a', name: 'Ostra', dist: 100, x: 300, y: 300 };
    const b = { id: 'b', name: 'Mire', dist: 200, x: 900, y: 300 };
    const marked = () => box.children.filter((c) => c.hasAttribute('data-aim')).map((c) => c.children[0].textContent);
    tags.show([{ ...a, aim: true }, b], frame);
    expect(marked()).toEqual(['Ostra']);
    const was = { ...writes };
    tags.show([{ ...a, aim: true }, b], frame);
    expect(writes).toEqual(was);
    tags.show([a, { ...b, aim: true }], frame);
    expect(marked()).toEqual(['Mire']);
    tags.show([a, b], frame);
    expect(marked()).toEqual([]);
  });
  it('hides them all on an empty list, keeps the pool, picks by click, and goes on dispose', () => {
    const { doc, box } = fakeDoc();
    const onPick = vi.fn();
    const tags = createPlaceTags(box, { doc, onPick });
    const p = (i) => ({ id: `E:1,0:${i}`, name: `Place ${i}`, dist: 10, x: 100 + i * 300, y: 300 });
    tags.show([p(0), p(1)], frame);
    tags.show([], frame);
    expect([box.children.length, on(box).length]).toEqual([2, 0]);
    tags.show([p(0), p(1), p(2)], frame);
    expect([box.children.length, on(box).length]).toEqual([3, 3]);
    box.children[1].listeners.click();
    expect(onPick).toHaveBeenCalledWith('E:1,0:1');
    tags.dispose();
    expect(box.children).toEqual([]);
  });
});

describe('the marks that find a place', () => {
  const marksOf = (box) => box.children.filter((c) => c.className === 'universe-place-mark');
  const shown = (box) => marksOf(box).filter((c) => c.hasAttribute('data-on'));
  const p = { id: 'ember', name: 'Ember', dist: 9000, x: 400, y: 300 };

  it('makes none until a place is marked, so a sky with no route has no brackets in it', () => {
    const { doc, box } = fakeDoc();
    const tags = createPlaceTags(box, { doc });
    tags.show([p, { ...p, id: 'b', x: 900, mark: { bracket: 0, size: 22, tick: false } }], frame);
    expect(marksOf(box)).toHaveLength(0);
  });

  it('draws four corners round the place’s true spot, as big as the mark says and as much as it shows', () => {
    const { doc, box } = fakeDoc();
    const tags = createPlaceTags(box, { doc });
    tags.show([{ ...p, mark: { bracket: 1, size: 30, tick: false } }], frame);
    const [mark] = shown(box);
    expect(mark.children.filter((c) => c.tag === 'i')).toHaveLength(4);
    expect(xy(mark)).toEqual([400 - 15, 300 - 15]);
    expect([mark.style.width, mark.style.height]).toEqual(['30px', '30px']);
    expect(mark.style.props['--bracket']).toBe('1');
    expect(mark.hasAttribute('data-tick')).toBe(false);
    // (fading as its body passes 24 pixels: finding.js)
    tags.show([{ ...p, mark: { bracket: 0.42, size: 44, tick: false } }], frame);
    expect(mark.style.props['--bracket']).toBe('0.4');
    expect(xy(mark)).toEqual([400 - 22, 300 - 22]);
  });

  it('puts a three-pixel tick on a target too small and faint to see', () => {
    const { doc, box } = fakeDoc();
    const tags = createPlaceTags(box, { doc });
    tags.show([{ ...p, mark: { bracket: 1, size: 22, tick: true } }], frame);
    const [mark] = shown(box);
    expect(mark.hasAttribute('data-tick')).toBe(true);
    const dot = mark.children.find((c) => c.tag === 'u');
    expect([dot.style.width, dot.style.height]).toEqual(['3px', '3px']);
  });

  it('marks a place whose name found no clear side, writes nothing when nothing changed, and puts a mark away', () => {
    const { doc, box, writes } = fakeDoc();
    const tags = createPlaceTags(box, { doc });
    const tight = { w: 40, h: 30 };
    const m = { ...p, x: 20, y: 15, mark: { bracket: 1, size: 22, tick: false } };
    tags.show([m], tight);
    expect(on(box).filter((c) => c.className === 'universe-place-tag')).toHaveLength(0);
    expect(shown(box)).toHaveLength(1);
    const was = { ...writes };
    tags.show([m], tight);
    expect(writes).toEqual(was);
    tags.show([{ ...m, mark: { bracket: 0, size: 22, tick: false } }], tight);
    expect(shown(box)).toHaveLength(0);
    expect(marksOf(box)).toHaveLength(1);
    tags.dispose();
    expect(box.children).toEqual([]);
  });
});
