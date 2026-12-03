import { describe, expect, it } from 'vitest';
import { CREWS } from '../crews';
import { DRESSES, GROUND_TABS, MENU_KEYS, MENU_TABS, dressFor, flightQuiet, readGroundTab, readMenuTab } from './dress';

describe('the flight menu’s rules', () => {
  it('dresses the menu as the crew flying, and in the house glass with no ship', () => {
    for (const c of CREWS) expect(dressFor(c.id)).toBe(c.id);
    expect(dressFor(null)).toBe('house');
    expect(dressFor('tie')).toBe('house');
    // (every crew has its dress, and every dress is one of them or the house's)
    expect(DRESSES.sort()).toEqual([...CREWS.map((c) => c.id), 'house'].sort());
  });

  it('has the seven tabs in order, each with an element’s two letters for the lab', () => {
    expect(MENU_TABS.map((t) => t.id)).toEqual(['ship', 'cargo', 'map', 'online', 'settings', 'help', 'site']);
    for (const t of MENU_TABS) expect(t.mark).toMatch(/^[A-Z][a-z]$/);
  });

  it('opens on Cargo from I and on Settings from O, and on no tab it hasn’t got', () => {
    expect(MENU_KEYS).toEqual({ i: 'cargo', o: 'settings' });
    for (const tab of Object.values(MENU_KEYS)) expect(MENU_TABS.some((t) => t.id === tab)).toBe(true);
  });

  it('has the World on the ground, then the flight menu’s own last four as they are', () => {
    expect(GROUND_TABS.map((t) => t.id)).toEqual(['world', 'online', 'settings', 'help', 'site']);
    for (const t of GROUND_TABS.slice(1)) expect(MENU_TABS).toContain(t);
    for (const t of GROUND_TABS) expect(t.mark).toMatch(/^[A-Z][a-z]$/);
    expect(readGroundTab('help')).toBe('help');
    expect(readGroundTab('online')).toBe('online');
    expect(readGroundTab('ship')).toBe('world');
    expect(readGroundTab(undefined)).toBe('world');
  });

  it('is quiet with a ship from the loading on, and never with no ship or no 3D', () => {
    expect(flightQuiet('xwing', 'live')).toBe(true);
    expect(flightQuiet('xwing', 'loading')).toBe(true);
    expect(flightQuiet('xwing', 'flat')).toBe(false);
    expect(flightQuiet(null, 'live')).toBe(false);
    expect(flightQuiet(null, 'loading')).toBe(false);
    expect(flightQuiet('xwing', undefined)).toBe(false);
  });

  it('keeps the tab last open, and the Ship tab for anything else', () => {
    expect(readMenuTab('help')).toBe('help');
    expect(readMenuTab('online')).toBe('online');
    expect(readMenuTab('shipyard')).toBe('ship');
    expect(readMenuTab(undefined)).toBe('ship');
  });
});
