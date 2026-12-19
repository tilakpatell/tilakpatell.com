import { describe, expect, it } from 'vitest';
import { DECK_ROWS, ROOM_NAMES, schematicOf } from './shipSchematic';
import { DECKS } from './liftCar';
import { ROOMS } from './shipPlan';

describe('the ship’s schematic', () => {
  it('rows the decks the lift serves, top down, each with its rooms and the one the car stops at', () => {
    expect(DECK_ROWS.map((r) => r.deck)).toEqual(DECKS.map((d) => d.deck));
    for (const row of DECK_ROWS) {
      expect(row.rooms).toContain(row.lift);
      for (const id of row.rooms) {
        // (every room on it is placed in the hull, on that deck, and named)
        expect(ROOMS[id], id).toBeDefined();
        expect(ROOMS[id].deck, id).toBe(row.deck);
        expect(ROOM_NAMES[id], id).toBeTruthy();
      }
    }
    // every room placed in the hull is on it, once
    const all = DECK_ROWS.flatMap((r) => r.rooms);
    expect(new Set(all).size).toBe(all.length);
    expect([...all].sort()).toEqual(Object.keys(ROOMS).sort());
  });

  it('marks where the one walked stands, where the other was left and where the car is', () => {
    const plan = schematicOf({ here: 'corridor', other: 'bridge', car: 'command' });
    const command = plan.rows.find((r) => r.deck === 'command');
    expect(command.car).toBe(true);
    expect(command.rooms.find((r) => r.id === 'corridor')).toMatchObject({ here: true, other: false, door: true });
    expect(command.rooms.find((r) => r.id === 'bridge')).toMatchObject({ here: false, other: true, door: false });
    // the training room is walked into from the passage, by its hatch
    expect(command.rooms.find((r) => r.id === 'training').door).toBe(true);
    // and the holocomm chamber from the passage too, by the hatch opposite
    expect(command.rooms.find((r) => r.id === 'holocomm')).toMatchObject({ name: 'Holocomm chamber', door: true });
    expect(plan.rows.filter((r) => r.car).length).toBe(1);
    expect(plan.away).toBe(null);
    expect(plan.riding).toBe(false);
  });

  it('says so when the one walked is in the car, or in none of its rooms', () => {
    expect(schematicOf({ here: 'lift', car: 'flight' })).toMatchObject({ riding: true, away: null });
    expect(schematicOf({ here: 'exterior' }).away).toBe('exterior');
    expect(schematicOf().rows.every((r) => r.rooms.every((room) => !room.here))).toBe(true);
  });
});
