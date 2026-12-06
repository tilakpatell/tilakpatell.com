import { describe, expect, it } from 'vitest';
import { escOpens, waysOut } from './worldMenu';

const esc = (o = {}) => ({ key: 'Escape', defaultPrevented: false, metaKey: false, ctrlKey: false, altKey: false, repeat: false, ...o });

describe('the menu on foot in every world', () => {
  it('opens on an Escape nothing else took', () => {
    expect(escOpens(esc())).toBe(true);
  });

  it('stands aside for the world’s own Escape, a field, a modifier, a held key and another dialog', () => {
    expect(escOpens(esc({ defaultPrevented: true }))).toBe(false);
    expect(escOpens(esc({ ctrlKey: true }))).toBe(false);
    expect(escOpens(esc({ repeat: true }))).toBe(false);
    expect(escOpens(esc(), { typing: true })).toBe(false);
    expect(escOpens(esc(), { otherDialog: true })).toBe(false);
  });

  it('lets the browser have the first Escape while the pointer is locked, and never opens twice or while the world says no', () => {
    expect(escOpens(esc(), { locked: true })).toBe(false);
    expect(escOpens(esc(), { open: true })).toBe(false);
    expect(escOpens(esc(), { enabled: false })).toBe(false);
    expect(escOpens(esc(), { busy: true })).toBe(false); // (a game being played on the page: its Escape is its pause)
  });

  it('hears nothing but Escape', () => {
    expect(escOpens({ ...esc(), key: 'm' })).toBe(false);
    expect(escOpens(null)).toBe(false);
  });

  it('lists the world’s own ways out, then the universe map’s, and drops a way that goes nowhere', () => {
    const run = () => {};
    const ways = waysOut({ ways: [{ label: 'Back to the map', run }, { label: 'Nowhere' }, { label: '', to: '/x' }, { label: 'The Road', to: '/middle-earth/road' }], universe: '/universe/middleearth' });
    expect(ways.map((w) => w.label)).toEqual(['Back to the map', 'The Road', 'Back to the universe']);
    expect(ways.at(-1).to).toBe('/universe/middleearth');
    expect(waysOut({ universe: null })).toEqual([]);
    expect(waysOut({ universe: 'https://example.com' })).toEqual([]);
  });
});
