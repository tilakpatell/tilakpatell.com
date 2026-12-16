import { describe, expect, it } from 'vitest';
import { routeBetween, spawnAt, stationsOf } from '../../lib/capital/stations';
import { EYE, TOUR_DECK } from './deckStations';

describe('the stations on the walked decks', () => {
  it('stands command at the head of the bridge’s walk and the hangar on its flight line', () => {
    expect(stationsOf(TOUR_DECK)).toEqual(['command', 'hangar']);
    expect(spawnAt(TOUR_DECK, 'command')).toEqual({ room: 'bridge', x: 0, z: -4.4, yaw: 0, station: 'command' });
    expect(spawnAt(TOUR_DECK, 'hangar')).toMatchObject({ room: 'hangar', station: 'hangar' });
  });
  it('starts a station with no room yet at the lift', () => {
    expect(spawnAt(TOUR_DECK, 'gunnery')).toEqual({ room: 'corridor', x: 0, z: -14.8, yaw: Math.PI, station: null });
  });
  it('walks from command to the hangar by the corridor', () => {
    expect(routeBetween(TOUR_DECK, 'command', 'hangar')).toEqual(['bridge', 'corridor', 'hangar']);
  });
  it('stands every spot inside its room, on a floor a visitor walks, with an eye height', () => {
    // the bridge's command walk is |x| < 1.06 between the pits; the hangar's floor |x| < 18.4, z −29.5 … 30.8
    const { command, hangar } = TOUR_DECK.stations;
    expect(Math.abs(command.x)).toBeLessThan(1.06);
    expect(command.z).toBeGreaterThan(-7.86);
    expect(Math.abs(hangar.x)).toBeLessThan(18.4);
    expect(hangar.z).toBeLessThan(30.8);
    for (const s of Object.values(TOUR_DECK.stations)) expect(EYE[s.room]).toBeGreaterThan(1.5);
  });
});
