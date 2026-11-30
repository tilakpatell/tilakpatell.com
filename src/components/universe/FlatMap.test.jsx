import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createSaves } from '../../runtime/saves';
import { WHERE } from './arrival/where';
import FlatMap from './FlatMap';

// a stand-in for localStorage, over a Map, counting what's read
const store = (saved) => {
  const m = new Map(saved === undefined ? [] : [[WHERE.key, typeof saved === 'string' ? saved : JSON.stringify(saved)]]);
  const reads = [];
  return {
    m,
    reads,
    getItem: (k) => {
      reads.push(k);
      return m.has(k) ? m.get(k) : null;
    },
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  };
};
const draw = (local, props = {}) => renderToStaticMarkup(<FlatMap onSelect={() => {}} saves={createSaves({ local })} {...props} />);
const shipTag = (html) => html.match(/<g[^>]*class="minimap-ship"[^>]*>/)?.[0] ?? null;

describe('the flat map', () => {
  it('shows where you left your ship, near home on the map', () => {
    const html = draw(store({ v: 1, data: { sector: [0, 0, 0], at: [1, 2, 3], heading: 0, place: null, t: 1 } }));
    expect(shipTag(html)).not.toBeNull();
    expect(shipTag(html)).not.toContain('data-edge');
  });
  it('pins a ship left far out to its edge', () => {
    // (80 sectors out: 9.6 million, inside the furthest a save is trusted)
    const html = draw(store({ v: 1, data: { sector: [80, 0, 0], at: [10, 0, 0], heading: 0, place: null, t: 1 } }));
    expect(shipTag(html)).toContain('data-edge');
  });
  it('shows no ship with no save, a broken one or a store that throws', () => {
    const throws = {
      getItem() {
        throw new Error('denied');
      },
      setItem() {
        throw new Error('full');
      },
      removeItem() {},
    };
    for (const local of [store(), store('{oops'), store({ v: 1, data: { sector: [1e8, 0, 0], at: [0, 0, 0], heading: 0 } }), store('"x"'), throws]) {
      const html = draw(local);
      expect(html).toContain('minimap');
      expect(shipTag(html)).toBeNull();
    }
  });
  it('reads the save once, and none in a pocket universe, whose ship isn’t the one saved', () => {
    const saved = { v: 1, data: { sector: [0, 0, 0], at: [1, 2, 3], heading: 0, place: null, t: 1 } };
    const local = store(saved);
    draw(local);
    expect(local.reads.filter((k) => k === WHERE.key)).toHaveLength(1);
    const pocket = store(saved);
    expect(shipTag(draw(pocket, { shared: false }))).toBeNull();
    expect(pocket.reads).toEqual([]);
  });
  it('is the interactive map, the selected place and the chart’s tools as before', () => {
    const html = draw(store(), { selected: 'marvel' });
    expect(html).toContain('data-selected="marvel"');
    expect(html).toContain('minimap-tools');
  });
});
