import { describe, expect, it } from 'vitest';
import { INSIDE, V_WORDS, insideOf, vPress } from './insideOf';
import { SHIP_SIZE } from './scale';

describe('insideOf', () => {
  it('names every ship you fly', () => {
    for (const kind of Object.keys(SHIP_SIZE)) expect(insideOf(kind)).not.toBeNull();
  });
  it('walks the ships big enough to stand up in, and seats the rest', () => {
    expect(insideOf('falcon')).toBe('walk');
    expect(insideOf('destroyer')).toBe('decks');
    expect(insideOf('xwing')).toBe('cockpit');
    expect(insideOf('cruiser')).toBe('cockpit');
  });
  it('walks no ship shorter than the Falcon', () => {
    for (const [kind, how] of Object.entries(INSIDE)) if (how !== 'cockpit') expect(SHIP_SIZE[kind]).toBeGreaterThanOrEqual(SHIP_SIZE.falcon);
  });
  it('knows nothing of a ship it has no entry for', () => {
    expect(insideOf('tie')).toBeNull();
    expect(insideOf(undefined)).toBeNull();
    expect(insideOf('toString')).toBeNull();
  });
});

describe('vPress', () => {
  it('goes inside from behind the ship', () => {
    expect(vPress({ kind: 'falcon', seat: 'chase' })).toBe('walk');
    expect(vPress({ kind: 'destroyer', seat: 'chase' })).toBe('decks');
    expect(vPress({ kind: 'xwing', seat: 'chase' })).toBe('cockpit');
  });
  it('comes back out from the cockpit or on foot', () => {
    expect(vPress({ kind: 'falcon', seat: 'cockpit' })).toBe('chase');
    expect(vPress({ kind: 'xwing', seat: 'cockpit' })).toBe('chase');
    expect(vPress({ kind: 'falcon', seat: 'cockpit', aboard: true })).toBe('out');
    expect(vPress({ kind: 'destroyer', aboard: true })).toBe('out');
  });
  it('does nothing in a ship with no inside', () => {
    expect(vPress({ kind: 'tie', seat: 'chase' })).toBeNull();
  });
  it('has a word for every answer', () => {
    for (const a of ['out', 'chase', 'walk', 'decks', 'cockpit']) expect(V_WORDS[a]).toBeTruthy();
  });
});
