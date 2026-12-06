import { describe, expect, it } from 'vitest';
import { camRoom } from './camRoom';

// Bespin's dining room: the corridor in (z 5 to 14) and the round room
const corridor = [0, 9.5, 2.6, 4.5, 0, 4.5];
const dining = [0, -3, 11, 11, 0, 7, true];
const rooms = [corridor, dining];

describe('the room an inside camera keeps in', () => {
  it('is yours while the camera is in it with you', () => {
    expect(camRoom(rooms, { x: 0, z: 10, y: 0 }, { x: 0, z: 13 })).toBe(corridor);
    expect(camRoom(rooms, { x: 0, z: -2, y: 0 }, { x: 0, z: 2 })).toBe(dining);
  });

  it('is the one behind you through a doorway, so the camera follows you in', () => {
    // (a step into the dining room, the camera still back in the corridor)
    expect(camRoom(rooms, { x: 0, z: 4.6, y: 0 }, { x: 0, z: 8.4 })).toBe(corridor);
    // (and out again, facing the corridor: the camera back in the room)
    expect(camRoom(rooms, { x: 0, z: 5.3, y: 0 }, { x: 0, z: 2.3 })).toBe(dining);
  });

  it('is yours when a wall stands between, and when the camera would be in no room at all', () => {
    expect(camRoom(rooms, { x: 0, z: 4.6, y: 0 }, { x: 0, z: 8.4 }, () => false)).toBe(dining);
    expect(camRoom(rooms, { x: 9, z: -3, y: 0 }, { x: 13, z: -3 })).toBe(dining);
  });

  it('keeps to your floor: a pit under the hall is not the hall', () => {
    const hall = [0, 3, 11, 13.2, 0, 7];
    const pit = [0, -3, 7.2, 8.2, -6, -0.4];
    expect(camRoom([hall, pit], { x: 0, z: 0, y: 0 }, { x: 0, z: -4 })).toBe(hall);
    expect(camRoom([hall, pit], { x: 0, z: 0, y: -6 }, { x: 0, z: -4 })).toBe(pit);
  });

  it('is none for a zone without rooms, or with you and the camera outside them all', () => {
    expect(camRoom(undefined, { x: 0, z: 0, y: 0 }, { x: 0, z: 3 })).toBe(null);
    expect(camRoom(rooms, { x: 40, z: 40, y: 0 }, { x: 40, z: 43 })).toBe(null);
  });
});
