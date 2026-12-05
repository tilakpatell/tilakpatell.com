import { describe, expect, it } from 'vitest';
import { LOCKED, REACH, nearestDoor, promptFor } from './doors';
import { DOORS } from './plan';

const door = (id) => DOORS.find((d) => d.id === id);

describe('the doors', () => {
  it('prompt key first, a room’s door “Go in”, a gate “Open” or “Close”', () => {
    expect(promptFor(door('great-doors'), { hasRoom: () => true })).toEqual({ key: 'E', verb: 'Go in', name: 'The Great Hall', locked: false });
    expect(promptFor(door('great-doors'), { hasRoom: () => false }).locked).toBe(true);
    expect(promptFor(door('viaduct-gate'), { open: 0 }).verb).toBe('Open');
    expect(promptFor(door('viaduct-gate'), { open: 1 }).verb).toBe('Close');
  });

  it('say, in character, when no one has built the room behind them yet', () => {
    expect(LOCKED).toBe('Locked. Not today.');
  });

  it('are reached from in front, within REACH, at about their height', () => {
    const d = door('great-doors');
    const fx = Math.sin(d.faces);
    const fz = Math.cos(d.faces);
    const front = [d.at[0] + fx * 2, d.at[1] + fz * 2];
    expect(nearestDoor(DOORS, front[0], front[1], d.y)?.id).toBe('great-doors');
    // (from behind it, inside the hall, no)
    expect(nearestDoor(DOORS, d.at[0] - fx * 2, d.at[1] - fz * 2, d.y)).toBeNull();
    // (out of reach, no; on the ground far under it, no)
    expect(nearestDoor(DOORS, d.at[0] + fx * (REACH + 1), d.at[1] + fz * (REACH + 1), d.y)).toBeNull();
    expect(nearestDoor(DOORS, front[0], front[1], d.y - 20)).toBeNull();
  });
});

describe('Professor Sprout’s door', () => {
  it('stands in greenhouse three’s far gable, out of the Tentacula’s reach, faced from inside, locked until the room is in', async () => {
    const { DOORS } = await import('./plan');
    const { promptFor, nearestDoor } = await import('./doors');
    const { HOUSE } = await import('../grounds/greenhouses');
    const { TENTACULA } = await import('../../rules/willow');
    const d = DOORS.find((o) => o.id === 'sprout-office');
    expect(d.room).toBe('sprout-office');
    expect(d.name).toBe('Professor Sprout’s office');
    // (in the gable: inside the glasshouse's width, at its far end)
    expect(Math.abs(d.at[0] - HOUSE.at[0])).toBeLessThan(HOUSE.w / 2);
    expect(HOUSE.at[1] + HOUSE.len / 2 - d.at[1]).toBeLessThan(0.5);
    // (out of the Tentacula's reach: its pot stands 2.4 m in from the far end on the middle)
    expect(Math.hypot(d.at[0] - HOUSE.at[0], d.at[1] - (HOUSE.at[1] + HOUSE.len / 2 - 2.4))).toBeGreaterThan(TENTACULA.reach + 1);
    // (from inside, a step in front of it: its prompt; from outside the gable: none)
    expect(nearestDoor(DOORS, d.at[0], d.at[1] - 1.5)?.id).toBe('sprout-office');
    expect(nearestDoor(DOORS, d.at[0], d.at[1] + 1.5)).toBeNull();
    expect(promptFor(d, { hasRoom: () => false }).locked).toBe(true);
    expect(promptFor(d, { hasRoom: (id) => id === 'sprout-office' })).toEqual({ key: 'E', verb: 'Go in', name: 'Professor Sprout’s office', locked: false });
  });
});
