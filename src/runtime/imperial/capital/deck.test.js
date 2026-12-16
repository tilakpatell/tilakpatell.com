import { describe, expect, it } from 'vitest';
import { routeBetween, spawnAt, stationsOf, STATIONS } from '../../../lib/capital/stations';
import { TOUR_DECK as DECK } from '../deckStations';
import { FACING, IN_PLACE, REACH, spotOf, STATION_OF_VIEW, stationNear, TOUR_DECK, VIEW_OF } from './deck';

describe('the tour’s deck', () => {
  it('has a spot for every station, each in a room the tour walks', () => {
    expect(stationsOf(TOUR_DECK)).toEqual(STATIONS.map((s) => s.id));
    for (const id of stationsOf(TOUR_DECK)) expect(['bridge', 'corridor', 'hangar', 'gunnery']).toContain(spawnAt(TOUR_DECK, id).room);
  });

  it('spawns you where spawnAt says, at each station', () => {
    // (where the deck lane's own table stands them: ../deckStations.js)
    expect(spawnAt(TOUR_DECK, 'command')).toEqual({ room: 'bridge', ...DECK.stations.command, station: 'command' });
    expect(spawnAt(TOUR_DECK, 'gunnery')).toEqual({ room: 'gunnery', ...DECK.stations.gunnery, station: 'gunnery' });
    expect(spawnAt(TOUR_DECK, 'hangar')).toEqual({ room: 'hangar', ...DECK.stations.hangar, station: 'hangar' });
  });

  it('starts a station the deck lacks at the lift, with no station to take', () => {
    const bare = { ...TOUR_DECK, stations: { command: TOUR_DECK.stations.command } };
    expect(spawnAt(bare, 'gunnery')).toEqual({ ...TOUR_DECK.lift, yaw: TOUR_DECK.lift.yaw ?? 0, station: null });
  });

  it('walks from the bridge to the hangar and the gunnery by the corridor', () => {
    expect(routeBetween(TOUR_DECK, 'command', 'hangar')).toEqual(['bridge', 'corridor', 'hangar']);
    expect(routeBetween(TOUR_DECK, 'command', 'gunnery')).toEqual(['bridge', 'corridor', 'gunnery']);
  });

  it('offers a station’s view only at its spot, facing it', () => {
    expect(VIEW_OF).toEqual({ command: 'helm', gunnery: 'battery', hangar: 'sortie' });
    for (const [id, view] of Object.entries(VIEW_OF)) {
      const s = spawnAt(TOUR_DECK, id);
      expect(stationNear(s.room, s.x, s.z, s.yaw)).toBe(view);
      expect(stationNear(s.room, s.x + REACH + 0.2, s.z, s.yaw)).not.toBe(view);
      expect(stationNear(s.room, s.x, s.z, s.yaw + FACING + 0.1)).not.toBe(view);
      expect(stationNear('corridor', s.x, s.z, s.yaw)).toBeNull();
    }
  });

  it('keeps the two bridge stations apart', () => {
    const c = TOUR_DECK.stations.command;
    const g = TOUR_DECK.stations.gunnery;
    expect(Math.hypot(c.x - g.x, c.z - g.z)).toBeGreaterThan(2 * REACH);
  });

  it('puts you back at the station when you leave its view', () => {
    expect(IN_PLACE).toEqual({ helm: 'command' });
    for (const [view, id] of Object.entries(STATION_OF_VIEW)) {
      const s = spawnAt(TOUR_DECK, id);
      expect(spotOf(view)).toEqual({ room: s.room, x: s.x, z: s.z, yaw: s.yaw });
    }
    expect(spotOf('bridge')).toBeNull();
  });
});
