import { describe, expect, it } from 'vitest';
import script from './worlds/hogwarts/script';
import { wayReady } from './wayIn';

const ok = { reduced: false, ask: false, can: true, script, dress: { kind: 'xwing' } };

describe('whether the map’s way in plays a cutscene', () => {
  it('plays where everything holds', () => {
    expect(wayReady('/hogwarts', ok)).toBe(true);
  });

  it('doesn’t with less motion asked for', () => {
    expect(wayReady('/hogwarts', { ...ok, reduced: true })).toBe(false);
  });

  it('doesn’t where the world gate would ask first', () => {
    expect(wayReady('/hogwarts', { ...ok, ask: true })).toBe(false);
  });

  it('doesn’t where the browser can’t, or hasn’t said yet', () => {
    expect(wayReady('/hogwarts', { ...ok, can: false })).toBe(false);
    expect(wayReady('/hogwarts', { ...ok, can: null })).toBe(false);
  });

  it('doesn’t before its script is in, nor with another world’s', () => {
    expect(wayReady('/hogwarts', { ...ok, script: null })).toBe(false);
    expect(wayReady('/middle-earth', ok)).toBe(false);
  });

  it('doesn’t with no ship to dress', () => {
    expect(wayReady('/hogwarts', { ...ok, dress: null })).toBe(false);
  });
});
