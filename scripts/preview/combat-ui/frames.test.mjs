// The frames' table and the clutter budget it is held to (the design, §3.3): no browser, no network.
import { describe, expect, it } from 'vitest';
import { BUDGET, FRAMES, SKINS, census, frameOf, overBudget, STAR } from './frames.mjs';

describe('the frames', () => {
  it('has every frame the brief names, each with a fight, a state and parts', () => {
    const ids = FRAMES.map((f) => f.id);
    for (const id of ['flight-calm', 'flight-alert', 'flight-fight', 'flight-shields', 'flight-critical', 'flight-kill', 'flight-down', 'flight-seat', 'galaxy-battle', 'capital-map', 'capital-helm', 'capital-battery', 'capital-bay', 'saber-engaged', 'saber-unblockable', 'saber-behind', 'saber-broken', 'saber-three']) {
      expect(ids).toContain(id);
    }
    expect(new Set(ids).size).toBe(ids.length);
    for (const f of FRAMES) {
      expect(['calm', 'alert', 'fight', 'critical', 'down']).toContain(f.state);
      expect(Array.isArray(f.parts)).toBe(true);
    }
  });

  it('marks the three the owner sees at every size', () => {
    expect(STAR).toEqual(['flight-fight', 'capital-helm', 'saber-engaged']);
  });

  it('gives each of the five ships a skin of its accent, its face, its cut and its hull, and nothing else', () => {
    expect(Object.keys(SKINS)).toEqual(['xwing', 'falcon', 'cruiser', 'rv', 'destroyer']);
    for (const s of Object.values(SKINS)) expect(Object.keys(s).sort()).toEqual(['accent', 'cut', 'face', 'hull', 'name']);
  });

  it('takes each skin’s accent from skins.css on main, not one of its own', () => {
    expect(Object.fromEntries(Object.entries(SKINS).map(([k, v]) => [k, v.accent]))).toEqual({ xwing: '#7fb2ff', falcon: '#ffb347', cruiser: '#97ce4c', rv: '#7fd6ff', destroyer: '#ff3b3b' });
  });

  it('reads a frame by its name and a hand', () => {
    expect(frameOf('flight-fight').id).toBe('flight-fight');
    expect(frameOf('nothing')).toBe(null);
    const touch = frameOf('flight-fight', 'touch');
    expect(touch.parts.some((p) => p.kind === 'touch')).toBe(true);
    expect(frameOf('flight-fight', 'keys').parts.some((p) => p.kind === 'touch')).toBe(false);
  });
});

describe('the count', () => {
  it('counts words, figures, key caps, colours, sizes, corners and the middle', () => {
    const c = census({
      state: 'fight',
      parts: [
        { kind: 'reticle', at: [0.5, 0.5] },
        { kind: 'lock', at: [0.6, 0.4], tag: { name: 'Interceptor', figure: '420 m' } },
        { kind: 'caution', at: [0.5, 0.57], words: 'Missile · boost away', colour: 'warn', size: 'prompt' },
        { kind: 'voice', at: [0.04, 0.05], who: 'Leader', words: 'Break left, now' },
        { kind: 'powers', at: [0.7, 0.85], cap: 'Q', colour: 'accent' },
        { kind: 'esc', at: [0.97, 0.04] },
      ],
    });
    expect(c.words).toBe(4);
    expect(c.figures).toBe(1);
    expect(c.caps).toBe(1); // (the way out is a pause mark in a fight, not a cap)
    expect(c.colours.sort()).toEqual(['accent', 'ink', 'warn']);
    expect(c.sizes.sort()).toEqual(['label', 'prompt']);
    expect(c.corners).toBe(1); // (the voice line is let off, as its words are: the design, §3.3)
    expect(c.middle).toEqual([]);
    expect(c.panels).toBe(0);
  });

  it('finds a thing in the middle half that is not the sight', () => {
    const c = census({ state: 'fight', parts: [{ kind: 'plot', at: [0.4, 0.6] }] });
    expect(c.middle).toEqual(['plot']);
  });

  it('counts the touch controls apart', () => {
    const c = census({ state: 'fight', parts: [{ kind: 'touch', buttons: ['fire', 'boost', 'target'] }] });
    expect(c.touch).toBe(3);
  });

  it('holds every fight frame, at every hand, to the budget', () => {
    expect(BUDGET).toEqual({ panels: 0, words: 6, caps: 1, colours: 4, sizes: 2, corners: 1, touch: 8 });
    for (const f of FRAMES.filter((x) => x.state === 'fight' || x.state === 'critical')) {
      for (const hand of ['keys', 'touch']) {
        const over = overBudget(census(frameOf(f.id, hand)), hand);
        expect({ id: f.id, hand, over }).toEqual({ id: f.id, hand, over: [] });
      }
    }
  });

  it('says what is over', () => {
    const over = overBudget({ panels: 1, words: 9, caps: 2, colours: ['a', 'b', 'c', 'd', 'e'], sizes: ['x'], corners: 0, middle: ['plot'], touch: 0 }, 'keys');
    expect(over).toEqual(['panels 1 > 0', 'words 9 > 6', 'caps 2 > 1', 'colours 5 > 4', 'middle: plot']);
  });
});
