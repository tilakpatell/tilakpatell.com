import { describe, expect, it } from 'vitest';
import { buildLayout } from '../../../../lib/rooms/layout';
import { clearDoorway, createDoors, passable, stepDoors, unlock } from '../../../../lib/rooms/doors';
import { DS1 } from './stations/ds1';

// The doors (src/lib/rooms/doors.js) aboard the first Death Star: their own tests, on a pair of rooms, are beside them.
const STEP = 1 / 30;

// Steps the doors for a while, every step as the game does (clearing
// the doorways of `bodies` after each), and returns everything they said.
function run(doors, layout, seconds, world = {}, { dt = STEP, bodies } = {}) {
  const events = [];
  for (let t = 0; t < Math.round(seconds / dt); t++) {
    events.push(...stepDoors(doors, layout, dt, world));
    if (bodies) clearDoorway(doors, layout, bodies);
  }
  return events;
}

const trooper = (x, z, o = {}) => ({ x, z, side: 'imperial', disguised: false, ...o });
const rebel = (x, z, o = {}) => ({ x, z, side: 'rebel', disguised: false, ...o });
describe('the first Death Star’s doors', () => {
  const layout = buildLayout(DS1);

  it('start with one state a door, the magnetic field open and everything else shut', () => {
    const doors = createDoors(layout);
    expect(Object.keys(doors).sort()).toEqual([...layout.doors.keys()].sort());
    for (const id of layout.doors.keys()) expect(passable(doors, id), id).toBe(id === 'bay327-field');
  });

  it('keep the Falcon’s hatch shut on a Rebel in the hold until the ramp is down', () => {
    const doors = createDoors(layout);
    const hiding = { near: [rebel(-12, -7, { y: 1.6 })] };
    expect(run(doors, layout, 1, hiding)).toEqual([{ type: 'denied', door: 'hold-hatch' }]);
    expect(passable(doors, 'hold-hatch')).toBe(false);
    run(doors, layout, 0.5, { ...hiding, flags: new Set(['ramp']) });
    expect(passable(doors, 'hold-hatch')).toBe(true);
  });

  it('open the corridor’s blast door for an Imperial at the foot of the stair, and deny a Rebel out of armour there', () => {
    const doors = createDoors(layout);
    expect(run(doors, layout, 0.5, { near: [rebel(10, -22, { y: 0 })] })).toEqual([{ type: 'denied', door: 'bay327-corr' }]);
    expect(run(doors, layout, 0.5, { near: [trooper(10, -22, { y: 0 })] })).toEqual([{ type: 'open', door: 'bay327-corr' }]);
    expect(passable(doors, 'bay327-corr')).toBe(true);
  });

  // The game’s first walk out of the bay takes one of these two ways for a
  // Rebel, so they are pinned here: no flag opens an Imperial-only door.
  it('let a Rebel through the corridor’s blast door in armour, or out of it once a scomp link unlocks it, and never for a flag', () => {
    const disguised = createDoors(layout);
    expect(run(disguised, layout, 0.5, { near: [rebel(10, -22, { y: 0, disguised: true })] })).toEqual([{ type: 'open', door: 'bay327-corr' }]);
    expect(passable(disguised, 'bay327-corr')).toBe(true);

    const doors = createDoors(layout);
    const plain = { near: [rebel(10, -22, { y: 0 })], flags: new Set(['ramp', 'scomp', 'side:imperial', 'imperial', 'bay327-corr']) };
    // `ramp` is DS1’s own flag and rightly opens the Falcon’s hatch, so only this door’s events count
    const here = (events) => events.filter((e) => e.door === 'bay327-corr');
    expect(here(run(doors, layout, 0.5, plain))).toEqual([{ type: 'denied', door: 'bay327-corr' }]);
    expect(passable(doors, 'bay327-corr')).toBe(false);
    expect(unlock(doors, layout, 'bay327-corr', { flag: 'ramp' })).toBe(false);
    expect(unlock(doors, layout, 'bay327-corr', { scomp: true })).toBe(true);
    expect(here(run(doors, layout, 0.5, plain))).toEqual([{ type: 'open', door: 'bay327-corr' }]);
    expect(passable(doors, 'bay327-corr')).toBe(true);
  });

  it('open Docking Control’s door for someone on its landing, not for someone on the deck 6 m under it', () => {
    const doors = createDoors(layout);
    expect(run(doors, layout, 1, { near: [trooper(22, -22.6, { y: 0 })] })).toEqual([]);
    expect(passable(doors, 'bay327-ctl')).toBe(false);
    run(doors, layout, 0.5, { near: [trooper(22, -22.6, { y: 6 })] });
    expect(passable(doors, 'bay327-ctl')).toBe(true);
  });

  it('leave someone on the deck under Docking Control’s shut door to the walker', () => {
    const doors = createDoors(layout);
    const under = { x: 22, z: -23.9, y: 0, h: 1.8, r: 0.35 };
    clearDoorway(doors, layout, [under]);
    expect(under).toEqual({ x: 22, z: -23.9, y: 0, h: 1.8, r: 0.35 });
  });
});
