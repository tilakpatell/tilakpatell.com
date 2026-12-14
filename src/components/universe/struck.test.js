import { describe, expect, it } from 'vitest';
import { ION } from './hunterRules';
import { createStruck } from './struck';

// (motion reduced: no mark, no shake, no static; the rest the same)
const setUp = (reduced = false) => {
  const state = { clock: 0, shake: 0, static: 0, shield: 100, model: null, hitBy: null };
  const hurts = [];
  const froms = [];
  const notes = [];
  const struck = createStruck({ parent: null, flashes: null, reduced, state, hurt: (n, from) => (hurts.push(n), froms.push(from)), note: (t) => notes.push(t) });
  return { state, hurts, froms, notes, struck };
};

describe('what a hunter’s shot does to you (both maps)', () => {
  it('a pack’s bolts in the same breath cost the biggest of them, not all', () => {
    const { state, hurts, struck } = setUp();
    struck.laser({ damage: 6, by: 'h1' });
    struck.laser({ damage: 6, by: 'h2' });
    struck.laser({ damage: 9, by: 'h3' });
    expect(hurts).toEqual([6, 3]);
    state.clock = 5; // (a breath later: the next lands whole)
    struck.laser({ damage: 6, by: 'h1' });
    expect(hurts).toEqual([6, 3, 6]);
  });

  it('hands on where the hit met you, for the HUD’s arc', () => {
    const { froms, struck } = setUp();
    const from = { x: -1, y: 0, z: 0 };
    struck.laser({ damage: 4, from });
    struck.laser({ damage: 2 }); // (in the same breath, under the biggest: nothing taken, nothing said)
    expect(froms).toEqual([from]);
  });

  it('says what it took, for the cast to note who hit you (nothing under the biggest in a breath)', () => {
    const { struck } = setUp();
    expect(struck.laser({ damage: 6, by: 'h1' })).toBe(6);
    expect(struck.laser({ damage: 4, by: 'h2' })).toBe(0);
    expect(struck.laser({ damage: 9, by: 'h3' })).toBe(3);
  });

  it('scales the damage by the map’s difficulty', () => {
    const { hurts, struck } = setUp();
    struck.laser({ damage: 10 }, 0.5);
    expect(hurts).toEqual([5]);
  });

  it('keeps who hit you, for the wing', () => {
    const { state, struck } = setUp();
    struck.laser({ damage: 4, by: 'h7' });
    expect(state.hitBy).toBe('h7');
    struck.laser({ damage: 4 });
    expect(state.hitBy).toBeNull();
  });

  it('a bomb, a missile and a ram shake the ship, a laser doesn’t; none with motion reduced', () => {
    const { state, struck } = setUp();
    struck.laser({ damage: 4 });
    expect(state.shake).toBe(0);
    struck.laser({ damage: 4, missile: true });
    expect(state.shake).toBe(0.5);
    struck.laser({ damage: 4, ram: true });
    expect(state.shake).toBe(0.8);
    const calm = setUp(true);
    calm.struck.laser({ damage: 4, missile: true });
    expect(calm.state.shake).toBe(0);
  });

  it('an ion bolt holds the drives down for ION.slow, and says so', () => {
    const { state, notes, struck } = setUp();
    expect(struck.ionHeld()).toBe(false);
    struck.laser({ damage: 2, ion: true });
    expect([struck.ionHeld(), notes]).toEqual([true, ['Ion hit: drives down']]);
    expect(state.static).toBe(0.6);
    state.clock = ION.slow + 0.01;
    expect(struck.ionHeld()).toBe(false);
  });
});
