import { describe, expect, it } from 'vitest';
import { GAME_MENU, MAP_WORLDS, freeRoamOnly, gameMenuFor, groundBattle, groundOpen, landKind, surfaceTo, wayDown } from './gameLevels';
import { worldsOf } from '../../lib/bf2web/levels.js';
import BOOK from '../../data/bf2017/modes.json';
import { systemById } from './systems';
import { canLand } from './surface/sites';

describe('the worlds that land in the game', () => {
  it('Hoth, and only Hoth, and it is a world the galaxy lets you land on', () => {
    expect(Object.keys(GAME_MENU)).toEqual(['hoth']);
    expect(gameMenuFor('hoth')).toBe('/battlefront/hoth?from=%2Fgalaxy%2Fhoth');
    expect(gameMenuFor('endor')).toBe(null);
    expect(gameMenuFor(undefined)).toBe(null);
    for (const s of Object.keys(GAME_MENU)) expect(canLand(s)).toBe(true);
  });
  it('a world the engine plays is free roam on its surface, and no other world is held to that', () => {
    expect(freeRoamOnly('hoth')).toBe(true);
    expect(freeRoamOnly('endor')).toBe(false);
    expect(freeRoamOnly(undefined)).toBe(false);
  });
  it('one way down every world: the engine for Hoth whatever the district or the ask, the surface for the rest', () => {
    expect(wayDown('hoth')).toEqual({ to: '/battlefront/hoth?from=%2Fgalaxy%2Fhoth', game: true });
    expect(wayDown('hoth', 'base')).toEqual({ to: '/battlefront/hoth?from=%2Fgalaxy%2Fhoth', game: true });
    expect(wayDown('hoth', null, { free: true })).toEqual({ to: '/battlefront/hoth?from=%2Fgalaxy%2Fhoth', game: true });
    expect(wayDown('coruscant', 'level 1313')).toEqual({ to: '/galaxy/coruscant/surface?district=level%201313', game: false });
    expect(wayDown('yavin')).toEqual({ to: '/galaxy/yavin/surface', game: false });
  });
  it('asks no way down between two: there is one', async () => {
    expect('waysDown' in (await import('./gameLevels'))).toBe(false);
  });
});

describe('the battle on a world’s ground', () => {
  it('is the game’s menu for a game world, the surface’s assault for a hand-made one, and nothing on a closed world or where there is neither', () => {
    expect(groundBattle(systemById('hoth'))).toBe('/battlefront/hoth?from=%2Fgalaxy%2Fhoth');
    expect(groundBattle(systemById('endor'))).toBe(null); // (closed until the engine plays it)
    expect(groundBattle(systemById('dagobah'))).toBe(null);
    expect(groundBattle(null)).toBe(null);
  });
});

const CLOSED = ['tatooine', 'endor', 'kashyyyk', 'naboo', 'kamino', 'geonosis', 'scarif', 'bespin', 'kessel'];

describe('what kind of world each is', () => {
  it('Hoth is the engine’s, the other worlds built on a level are closed, the hand-made ones are worlds', () => {
    expect(landKind('hoth')).toBe('engine');
    for (const id of CLOSED) expect(landKind(id), id).toBe('closed');
    for (const id of ['yavin', 'dagobah', 'coruscant']) expect(landKind(id), id).toBe('world');
    expect([...MAP_WORLDS].sort()).toEqual([...CLOSED, 'hoth'].sort());
  });
  it('a world the engine comes to play is the engine’s, closed no longer', () => {
    expect(worldsOf(['Hoth_01', 'Endor_01'], BOOK.worlds)).toEqual(['endor', 'hoth']);
    expect(landKind('endor', { engine: ['hoth', 'endor'] })).toBe('engine');
    expect(landKind('tatooine', { engine: ['hoth', 'endor'] })).toBe('closed');
  });
});

describe('where a typed surface goes instead', () => {
  it('the engine for Hoth, the orbit for a closed world, nowhere else for a hand-made one', () => {
    expect(surfaceTo('hoth')).toBe('/battlefront/hoth?from=%2Fgalaxy%2Fhoth');
    expect(surfaceTo('tatooine')).toBe('/galaxy/tatooine');
    expect(surfaceTo('yavin')).toBe(null);
  });
});

describe('whether a link’s ground is open', () => {
  it('shuts a closed world’s surface and the engine world’s, and opens everything else', () => {
    expect(groundOpen('/galaxy/endor/surface?mission=assault')).toBe(false);
    expect(groundOpen('/galaxy/hoth/surface')).toBe(false);
    expect(groundOpen('/galaxy/yavin/surface?mission=assault')).toBe(true);
    expect(groundOpen('/galaxy/endor?battle=starfighter')).toBe(true);
    expect(groundOpen(null)).toBe(true);
    expect(groundOpen(undefined)).toBe(true);
  });
});
