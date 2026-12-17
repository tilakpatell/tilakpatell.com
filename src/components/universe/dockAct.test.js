import { describe, expect, it } from 'vitest';
import { dockAct, enterLabel } from './dockAct';
import { UNIVERSES } from './universes';
import { HOME_WORDS } from './words';

const CORE = UNIVERSES.filter((u) => u.kind === 'core');
const FANDOM = UNIVERSES.filter((u) => u.kind === 'fandom');

const home = CORE.find((u) => u.id === 'home');
const world = FANDOM.find((u) => !u.go);

describe('the card’s one act at a station (the arriving design, J2)', () => {
  it('docks when the ship is parked at the station, as E does', () => {
    expect(dockAct(home, { crew: true, live: true, at: 'home' })).toBe('dock');
  });

  it('flies there when the ship is anywhere else, so the prompt then offers the dock', () => {
    expect(dockAct(home, { crew: true, live: true, at: null })).toBe('fly');
    expect(dockAct(home, { crew: true, live: true, at: 'projects' })).toBe('fly');
  });

  it('never opens the page while a ship flies the map: the page is its own act', () => {
    for (const at of [null, 'home', 'terminal']) expect(dockAct(home, { crew: true, live: true, at })).not.toBe('page');
  });

  it('with no ship, or the 3D off, goes to the page as before (there is no dock to run)', () => {
    expect(dockAct(home, { crew: false, live: true, at: null })).toBe('page');
    expect(dockAct(home, { crew: true, live: false, at: 'home' })).toBe('page');
  });

  it('leaves a world as it was: its button lands on it', () => {
    expect(dockAct(world, { crew: true, live: true, at: null })).toBe('land');
  });
});

describe('what the card’s button is called', () => {
  it('is “Dock” at every home station with a ship', () => {
    for (const u of CORE) expect(enterLabel(u, { crew: true })).toBe('Dock');
  });
  it('keeps “Land on” and a world’s own verb, and “Go to” with no ship', () => {
    expect(enterLabel(world, { crew: true })).toBe(`Land on ${world.place}`);
    const gate = FANDOM.find((u) => u.go);
    expect(enterLabel(gate, { crew: true })).toBe(`${gate.go} ${gate.place}`);
    expect(enterLabel(home, { crew: false })).toBe('Go to Home');
  });
});

describe('the one prompt parked at a home station (J2, J4)', () => {
  it('is “Dock” alone, the same word as the card’s button', () => {
    for (const u of CORE) expect(HOME_WORDS.land(u.label)).toBe(enterLabel(u, { crew: true }));
    expect(HOME_WORDS.land('Home')).toBe('Dock');
  });
});
