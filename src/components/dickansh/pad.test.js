import { describe, expect, it } from 'vitest';
import { clipPadAction, createWorldPad, padAction, partyPadAction } from './pad';

describe('the island controller', () => {
  it('chooses the current context instead of inventing an interaction', () => {
    expect(padAction({ mode: 'gate' })).toBe('enter');
    expect(padAction({ mode: 'universe', focus: -1 })).toBe('walk');
    expect(padAction({ mode: 'universe', walking: true, offer: 'a seat' })).toBe('sit');
    expect(padAction({ mode: 'universe', walking: true, sat: 'a seat' })).toBe('stand');
    expect(padAction({ mode: 'universe', focus: 0 })).toBeNull();
    expect(padAction({ mode: 'party' })).toBeNull();
  });

  it('keeps a dialog’s held input out of the island until it returns to rest', () => {
    const sample = createWorldPad();
    sample({ index: 0 }, false);
    const p = { index: 0, x: true, a: true, lx: 0.7, ry: 0.5 };
    expect(sample(p, true).pad).toBeNull();
    expect(sample(p, false)).toMatchObject({ pad: { x: false, a: false, lx: 0, ry: 0 }, pressed: {} });
    sample({ index: 0 }, false);
    expect(sample(p, false).pressed.x).toBe(true);
    expect(sample(null, false).pad).toBeNull();
  });
});

describe('party controller actions', () => {
  it('opens the entry, navigation, and contextual actions', () => {
    expect(partyPadAction({ x: true }, { mode: 'hero' })).toBe('skip');
    expect(partyPadAction({ up: true }, { mode: 'party' })).toBe('dock');
    expect(partyPadAction({ x: true }, { mode: 'party', walking: false })).toBe('walk');
    expect(partyPadAction({ x: true }, { mode: 'party', walking: true, house: { mode: 'walk', near: { id: 'seat' } } })).toBe('near');
    expect(partyPadAction({ y: true }, { mode: 'party', walking: true })).toBe('view');
  });
  it('offers the manager actions only in their matching state', () => {
    const house = { mode: 'walk', near: { id: 'manager' }, save: { rank: 1 }, job: null };
    const state = { mode: 'party', walking: true, house, lastRank: 3 };
    expect(partyPadAction({ y: true }, state)).toBe('owner');
    expect(partyPadAction({ y: true }, { ...state, house: { ...house, job: {} } })).toBe('quit');
    expect(partyPadAction({ y: true }, { ...state, house: { ...house, save: { rank: 3 } } })).toBe('view');
    expect(partyPadAction({ b: true }, state)).toBe('back');
  });
  it('opens the manager’s shelf on Up by him with no day on, and the dock anywhere else', () => {
    const house = { mode: 'walk', near: { id: 'manager' }, save: { rank: 1 }, job: null };
    const state = { mode: 'party', walking: true, house, lastRank: 3 };
    expect(partyPadAction({ up: true }, state)).toBe('shelf');
    expect(partyPadAction({ up: true }, { ...state, house: { ...house, job: {} } })).toBe('dock');
    expect(partyPadAction({ up: true }, { ...state, house: { ...house, near: { id: 'window' } } })).toBe('dock');
  });
});

describe('the birthday clip on the controller', () => {
  it('has the cross while it’s up, and nothing when it isn’t', () => {
    expect(clipPadAction({ down: true }, { clip: true })).toBe('clip-sound');
    expect(clipPadAction({ right: true }, { clip: true })).toBe('clip-big');
    expect(clipPadAction({ left: true }, { clip: true })).toBe('clip-close');
    expect(clipPadAction({ up: true }, { clip: true })).toBeNull();
    expect(clipPadAction({ down: true }, { clip: false })).toBeNull();
    // (the cross's up stays the rail's)
    expect(partyPadAction({ up: true }, { mode: 'party' })).toBe('dock');
  });
});
