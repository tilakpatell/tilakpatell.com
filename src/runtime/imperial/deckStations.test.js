import { describe, expect, it } from 'vitest';
import { routeBetween, spawnAt, stationsOf } from '../../lib/capital/stations';
import { EYE, TOUR_DECK } from './deckStations';
import { GUNNERY } from './gunnery';

describe('the stations on the walked decks', () => {
  it('stands command at the head of the bridge’s walk and the hangar on its flight line', () => {
    expect(stationsOf(TOUR_DECK)).toEqual(['command', 'gunnery', 'hangar']);
    expect(spawnAt(TOUR_DECK, 'command')).toEqual({ room: 'bridge', x: 0, z: -4.4, yaw: 0, station: 'command' });
    expect(spawnAt(TOUR_DECK, 'hangar')).toMatchObject({ room: 'hangar', station: 'hangar' });
  });
  it('stands gunnery behind the port gun-layer’s seat, the viewport ahead, on the room’s open deck', () => {
    const spot = spawnAt(TOUR_DECK, 'gunnery');
    expect(spot).toEqual({ room: 'gunnery', x: -1.1, z: -1.45, yaw: 0, station: 'gunnery' });
    // clear of the stations and their seats (they reach z = fore + 2.9) and forward of the dais's rail
    expect(spot.z).toBeGreaterThan(GUNNERY.fore + 2.9);
    expect(spot.z).toBeLessThan(GUNNERY.dais.z - GUNNERY.dais.depth / 2);
  });
  it('walks from command to gunnery by the corridor, and reaches flight control through the hangar', () => {
    expect(routeBetween(TOUR_DECK, 'command', 'gunnery')).toEqual(['bridge', 'corridor', 'gunnery']);
    expect(TOUR_DECK.doors.some((d) => d.a === 'hangar' && d.b === 'control')).toBe(true);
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
