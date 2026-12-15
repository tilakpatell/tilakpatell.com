import { describe, expect, it } from 'vitest';
import { STATIONS, routeBetween, spawnAt, stationsOf } from './stations';

// a made-up deck: a passage, a fire-control room off it, a bay at its end, a lift and a bridge up the lift
const DECK = {
  rooms: [
    { id: 'passage', x: 0, z: 0 },
    { id: 'fire', x: 10, z: 6 },
    { id: 'bay', x: 40, z: 0 },
    { id: 'lift', x: -8, z: 0 },
    { id: 'bridge', x: -8, z: 30 },
  ],
  doors: [{ a: 'passage', b: 'fire' }, { a: 'passage', b: 'bay' }, { a: 'passage', b: 'lift' }],
  lift: { room: 'lift', x: -8, z: 0, yaw: Math.PI },
  stations: { command: { room: 'bridge', x: -8, z: 34, yaw: 0 }, gunnery: { room: 'fire' }, hangar: { room: 'bay', x: 38, z: 2, yaw: 1 } },
};

describe('the stations', () => {
  it('are command, gunnery and the hangar, each saying what it does', () => {
    expect(STATIONS.map((s) => s.id)).toEqual(['command', 'gunnery', 'hangar']);
    for (const s of STATIONS) expect(s.label && s.does).toBeTruthy();
  });

  it('spawn you at each station’s own spot, walking', () => {
    expect(spawnAt(DECK, 'command')).toEqual({ room: 'bridge', x: -8, z: 34, yaw: 0, station: 'command' });
    expect(spawnAt(DECK, 'gunnery')).toEqual({ room: 'fire', x: 10, z: 6, yaw: 0, station: 'gunnery' });
    expect(spawnAt(DECK, 'hangar')).toEqual({ room: 'bay', x: 38, z: 2, yaw: 1, station: 'hangar' });
  });

  it('start you at the lift on a deck without that station, and nowhere for a station that does not exist', () => {
    const bare = { ...DECK, stations: { command: DECK.stations.command } };
    expect(stationsOf(bare)).toEqual(['command']);
    expect(spawnAt(bare, 'hangar')).toEqual({ room: 'lift', x: -8, z: 0, yaw: Math.PI, station: null });
    expect(spawnAt(DECK, 'galley')).toBeNull();
    expect(spawnAt({ ...DECK, stations: { gunnery: { room: 'nowhere' } } }, 'gunnery')).toBeNull();
  });

  it('walk you between stations through the doors, and by the lift between decks', () => {
    expect(routeBetween(DECK, 'gunnery', 'hangar')).toEqual(['fire', 'passage', 'bay']);
    expect(routeBetween(DECK, 'hangar', 'command')).toEqual(['bay', 'passage', 'lift', 'bridge']);
    expect(routeBetween(DECK, 'gunnery', 'gunnery')).toEqual(['fire']);
    expect(routeBetween({ ...DECK, lift: null }, 'hangar', 'command')).toEqual([]);
  });
});
