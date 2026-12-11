import { describe, expect, it } from 'vitest';
import { BOOT_AREA, KEEP_ON_TABLET, NEAR_DOOR, STREET_MODELS, modelsForArea, softwareMoonRatio, doorsNear, keepPlaces, toFree } from './boot';

const links = [
  { id: 'a', area: 'street', x: 0, z: 0, r: 1.6, to: 'house' },
  { id: 'b', area: 'street', x: 20, z: 0, r: 1.6, to: 'school' },
  { id: 'c', area: 'house', x: 0, z: 0, r: 0.9, to: 'upstairs' },
  { id: 'd', area: 'street', x: 1, z: 0, r: 1.6, to: 'citadel', page: '/c-137/citadel' },
];

describe('boot', () => {
  it('starts on the street, waiting only for the models the street draws', () => {
    expect(BOOT_AREA).toBe('street');
    expect(modelsForArea('street')).toEqual(['smith-house', 'school', 'shoneys', 'limo', 'fedship']);
    for (const n of STREET_MODELS) expect(['smith-house', 'school', 'shoneys', 'limo', 'fedship']).toContain(n);
  });

  it('keeps Earth props off a direct moon landing and loads each cabinet in its own room', () => {
    expect(modelsForArea('birdworld')).toEqual([]);
    expect(modelsForArea('garage')).toEqual([]);
    expect(modelsForArea('annex')).toEqual(['arcade']);
    expect(modelsForArea('arcade')).toEqual(['roy-cabinet']);
  });

  it('caps the walk canvas only for a low-tier moon landing on software graphics', () => {
    expect(softwareMoonRatio('pluto', { tier: 'low', why: ['software'] })).toBe(0.7);
    expect(softwareMoonRatio(null, { tier: 'low', why: ['software'] })).toBeUndefined();
    expect(softwareMoonRatio('pluto', { tier: 'low', why: ['memory'] })).toBeUndefined();
    expect(softwareMoonRatio('pluto', { tier: 'high', why: ['software'] })).toBeUndefined();
  });

  it('fetches the room behind a door once Morty is within a few metres of its ring', () => {
    const built = new Set(['street']);
    // on the ring's edge plus NEAR_DOOR: in; a step further: out
    expect(doorsNear(links, { area: 'street', x: 1.6 + NEAR_DOOR - 0.01, z: 0 }, built)).toEqual(['house']);
    expect(doorsNear(links, { area: 'street', x: -(1.6 + NEAR_DOOR + 0.01), z: 0 }, built)).toEqual([]);
  });

  it('never asks again for a room already built, nor for a door in another area, nor a page of its own', () => {
    expect(doorsNear(links, { area: 'street', x: 0, z: 0 }, new Set(['street', 'house']))).toEqual([]);
    expect(doorsNear(links, { area: 'house', x: 0, z: 0 }, new Set(['house']))).toEqual(['upstairs']);
    expect(doorsNear(links, { area: 'street', x: 1, z: 0 }, new Set())).not.toContain('citadel');
  });

  it('gives each room once, however many of its doors are near', () => {
    const two = [...links, { id: 'e', area: 'street', x: 0.5, z: 0, r: 1.6, to: 'house' }];
    expect(doorsNear(two, { area: 'street', x: 0, z: 0 }, new Set())).toEqual(['house']);
  });
});

describe('freeing on a tablet', () => {
  it('keeps every place built on a device with room, and three on a tablet or a low one', () => {
    expect(keepPlaces({ phone: false, tier: 'high' })).toBe(Infinity);
    expect(keepPlaces({ phone: true, tier: 'mid' })).toBe(KEEP_ON_TABLET);
    expect(keepPlaces({ phone: false, tier: 'low' })).toBe(KEEP_ON_TABLET);
    expect(KEEP_ON_TABLET).toBe(3);
  });

  it('frees the least recently seen past the budget, never the street, the place he’s in or one asked for', () => {
    const seen = { street: 0, garage: 50, squanch: 10, pluto: 20, purge: 30, fantasy: 40 };
    expect(toFree(seen, 3, { current: 'garage', pinned: ['squanch'] })).toEqual(['pluto', 'purge']);
    expect(toFree(seen, 10, { current: 'garage' })).toEqual([]);
    expect(toFree(seen, 0, { current: 'street' })).toEqual(['squanch', 'pluto', 'purge', 'fantasy', 'garage']);
  });

  it('frees nothing while no more are built than it keeps', () => {
    expect(toFree({ street: 0, squanch: 5, pluto: 6 }, 3, { current: 'street' })).toEqual([]);
  });
});

describe('the dial', () => {
  it('is the place the garage portal opens on, or nothing when the dial is on a page of its own', () => {
    const portal = { id: 'garage-portal', area: 'garage', x: 0, z: 0, r: 1.1, to: 'annex' };
    const resolve = (l) => (l.id === 'garage-portal' ? { ...l, to: 'squanch' } : l);
    expect(doorsNear([portal], { area: 'garage', x: 0, z: 0 }, new Set(), NEAR_DOOR, resolve)).toEqual(['squanch']);
    const toPage = (l) => ({ ...l, page: '/c-137/citadel' });
    expect(doorsNear([portal], { area: 'garage', x: 0, z: 0 }, new Set(), NEAR_DOOR, toPage)).toEqual([]);
  });
});
