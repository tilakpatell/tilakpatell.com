import { describe, expect, it } from 'vitest';
import { BOOT_AREA, NEAR_DOOR, STREET_MODELS, bootModels, doorsNear } from './boot';

const links = [
  { id: 'a', area: 'street', x: 0, z: 0, r: 1.6, to: 'house' },
  { id: 'b', area: 'street', x: 20, z: 0, r: 1.6, to: 'school' },
  { id: 'c', area: 'house', x: 0, z: 0, r: 0.9, to: 'upstairs' },
  { id: 'd', area: 'street', x: 1, z: 0, r: 1.6, to: 'citadel', page: '/c-137/citadel' },
];

describe('boot', () => {
  it('starts on the street, waiting only for the models the street draws', () => {
    expect(BOOT_AREA).toBe('street');
    expect(bootModels(['smith-house', 'school', 'arcade', 'roy-cabinet', 'shoneys', 'limo', 'fedship'])).toEqual(['smith-house', 'school', 'shoneys', 'limo', 'fedship']);
    for (const n of STREET_MODELS) expect(['smith-house', 'school', 'shoneys', 'limo', 'fedship']).toContain(n);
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
