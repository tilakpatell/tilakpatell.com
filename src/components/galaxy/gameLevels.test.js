import { describe, expect, it } from 'vitest';
import { GAME_MENU, MAP_WORLDS, freeRoamOnly, gameMenuFor, groundBattle, groundOpen, landKind, surfaceTo, wayDown, waysDown } from './gameLevels';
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
  it('two ways down a world the engine plays, the engine and its open world, and one for the rest', () => {
    expect(waysDown('hoth')).toEqual({ battlefront: '/battlefront/hoth?from=%2Fgalaxy%2Fhoth', world: '/galaxy/hoth/surface?mode=free' });
    for (const s of Object.keys(GAME_MENU)) expect(Object.keys(waysDown(s))).toEqual(['battlefront', 'world']);
    expect(waysDown('endor')).toBe(null);
    expect(waysDown(undefined)).toBe(null);
  });
  it('where each way leads: the engine for Hoth whatever the district, its open world in free roam, the surface for the rest', () => {
    expect(wayDown('hoth')).toEqual({ to: '/battlefront/hoth?from=%2Fgalaxy%2Fhoth', game: true });
    expect(wayDown('hoth', 'echo base')).toEqual({ to: '/battlefront/hoth?from=%2Fgalaxy%2Fhoth', game: true });
    expect(wayDown('hoth', null, { free: true })).toEqual({ to: '/galaxy/hoth/surface?mode=free', game: false });
    expect(wayDown('hoth', 'base', { free: true })).toEqual({ to: '/galaxy/hoth/surface?district=base&mode=free', game: false });
    expect(wayDown('endor')).toEqual({ to: '/galaxy/endor/surface', game: false });
    expect(wayDown('coruscant', 'level 1313')).toEqual({ to: '/galaxy/coruscant/surface?district=level%201313', game: false });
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
