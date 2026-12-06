import { describe, expect, it } from 'vitest';
import { CREWS } from '../crews';
import { PICK_A_SHIP } from '../words';
import { DRESSES, GROUND_TABS, MENU_KEYS, MENU_TABS, dressFor, flightQuiet, lookActs, readGroundTab, readMenuTab } from './dress';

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

  it('has the World on the ground, your crew, then the flight menu’s own Cargo and last four as they are', () => {
    expect(GROUND_TABS.map((t) => t.id)).toEqual(['world', 'crew', 'cargo', 'online', 'settings', 'help', 'site']);
    for (const t of GROUND_TABS.slice(2)) expect(MENU_TABS).toContain(t);
    for (const t of GROUND_TABS) expect(t.mark).toMatch(/^[A-Z][a-z]$/);
    expect(readGroundTab('help')).toBe('help');
    expect(readGroundTab('online')).toBe('online');
    expect(readGroundTab('ship')).toBe('world');
    expect(readGroundTab(undefined)).toBe('world');
  });

  it('is quiet from the loading on, with a ship or with the camera, and never with no 3D', () => {
    expect(flightQuiet('live')).toBe(true);
    expect(flightQuiet('loading')).toBe(true);
    expect(flightQuiet('flat')).toBe(false);
    expect(flightQuiet(undefined)).toBe(false);
  });

  it('keeps the tab last open, and the Ship tab for anything else', () => {
    expect(readMenuTab('help')).toBe('help');
    expect(readMenuTab('online')).toBe('online');
    expect(readMenuTab('shipyard')).toBe('ship');
    expect(readMenuTab(undefined)).toBe('ship');
  });

  it('gives the camera, with no ship, one line at the foot: the map and a ship, or the way into what it’s looking at and back', () => {
    const ids = (p) => p.acts.map((a) => a.id);
    // (nothing picked: how to look round, the map by its key and a ship to fly)
    const round = lookActs({ where: 'universe' });
    expect(round.sub).toMatch(/camera takes you there/);
    expect(ids(round)).toEqual(['map', 'ship']);
    expect(round.acts.map((a) => a.k)).toEqual(['M', 'H']);
    expect(ids(lookActs({ where: 'galaxy' }))).toEqual(['map', 'ship']);
    expect(lookActs({ where: 'galaxy' }).acts[0].verb).toBe('Plot a course');
    // (a place with a way in: Enter goes in, Esc lets it go, as the panel's Go to and The whole universe did)
    const marvel = lookActs({ where: 'universe', picked: { name: 'Marvel', goIn: true } });
    expect(marvel.sub).toBe(null);
    expect(marvel.acts.map((a) => `${a.k} ${a.verb}${a.thing ? ` · ${a.thing}` : ''}`)).toEqual(['Enter Go in · Marvel', 'Esc Back']);
    // (one only a ship flies out to: its name, a ship, and back)
    const far = lookActs({ where: 'universe', picked: { name: 'Aurelia', goIn: false } });
    expect(far.sub).toBe(`Aurelia: ${PICK_A_SHIP[0].toLowerCase()}${PICK_A_SHIP.slice(1)}`);
    expect(ids(far)).toEqual(['ship', 'back']);
  });
});
