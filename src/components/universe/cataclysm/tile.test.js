import { describe, expect, it } from 'vitest';
import { PLANET_WHY, createPlanetTile, tileText } from './tile';

const view = (o) => ({ id: 'payload', name: 'Baradium payload', short: 'Payload', phase: 'ready', uses: 2, max: 2, left: 0, k: 1, ...o });

describe('the planet power’s tile', () => {
  it('shows the uses left while it is ready', () => {
    expect(tileText(view())).toEqual({ k: 0, small: '×2', words: 'Ready ×2' });
    expect(tileText(view({ max: 1, uses: 1 }))).toEqual({ k: 0, small: '', words: 'Ready' });
  });

  it('runs the ring down through an act', () => {
    expect(tileText(view({ phase: 'active' }), 0.5)).toMatchObject({ k: 0.5, words: 'On' });
  });

  it('shows the clock to the next use while it recharges, the ring filling', () => {
    expect(tileText(view({ phase: 'charging', uses: 0, left: 125, k: 0.7 }))).toEqual({ k: 0.3, small: '2:05', words: '2:05' });
  });

  it('says why a press was refused', () => {
    expect(tileText(view(), 0, PLANET_WHY.none).words).toBe('No world');
  });

  // (a stand-in for the bar's DOM: the tile, its badge and its word)
  const fakeBar = () => {
    const attrs = new Set();
    const el = {
      dataset: {},
      style: { setProperty() {} },
      setAttribute() {},
      toggleAttribute: (name, on) => (on ? attrs.add(name) : attrs.delete(name)),
      querySelector: () => ({ textContent: '' }),
    };
    return { root: { querySelector: (sel) => (sel === '[data-slot="planet"]' ? el : null) }, el, attrs };
  };

  it('marks itself aimed while a world is under the nose, or a power is on, and only while the bar is shown', () => {
    const tile = createPlanetTile();
    const { root, attrs } = fakeBar();
    tile.place(root, true, view(), { aim: true });
    expect(attrs.has('data-aim')).toBe(true);
    tile.place(root, true, view(), { aim: false });
    expect(attrs.has('data-aim')).toBe(false);
    tile.place(root, true, view({ phase: 'active' }), { aim: false, act: 0.2 });
    expect(attrs.has('data-aim')).toBe(true);
    tile.place(root, false, view(), { aim: true });
    expect(attrs.has('data-aim')).toBe(false);
  });
});
