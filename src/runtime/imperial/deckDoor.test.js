import { describe, expect, it } from 'vitest';
import { DOOR, across, apron, cut, eased, planeOf, slide, stepOpen, wants, widen } from './deckDoor';

// a room's aft door: its walked floor ends at 8.05, its leaves stand at 9.09
const aft = { room: 'bridge', x: 0, z: 8.05, plane: 9.09, out: 1 };
// the far room's forward door: its walked floor ends at −17.3, its leaves at −18.02
const fore = { room: 'corridor', x: 0, z: -17.3, plane: -18.02, out: -1 };

describe('a door on the decks', () => {
  it('opens over its seconds and shuts over the same, never past either end', () => {
    expect(stepOpen(0, true, DOOR.opens / 2)).toBeCloseTo(0.5);
    expect(stepOpen(0.5, true, DOOR.opens)).toBe(1);
    expect(stepOpen(1, false, DOOR.opens / 4)).toBeCloseTo(0.75);
    expect(stepOpen(0.1, false, 1)).toBe(0);
    expect(eased(0)).toBe(0);
    expect(eased(1)).toBe(1);
    expect(eased(0.5)).toBeCloseTo(0.5);
    expect(eased(0.1)).toBeLessThan(0.1);
  });

  it('opens for the one walked within reach of its middle, and not from across the room', () => {
    expect(wants(aft, 0, 7)).toBe(true);
    expect(wants(aft, 0.6, 8.05)).toBe(true);
    expect(wants(aft, 0, 5)).toBe(false);
    expect(wants(aft, 3.5, 8)).toBe(false);
    // a walker at full walk covers less than the reach while it opens: it is open before he is at it
    expect(1.4 * DOOR.opens).toBeLessThan(DOOR.reach - (planeOf(aft) - aft.z));
  });

  it('walks its own floor up to the plane, inside its width, and nowhere else', () => {
    expect(apron(aft, 1.2, 0, 8.5)).toBe(true);
    expect(apron(aft, 1.2, 0, 9.09)).toBe(true);
    expect(apron(aft, 1.2, 0, 9.2)).toBe(false);
    expect(apron(aft, 1.2, 1.5, 8.5)).toBe(false);
    expect(apron(aft, 1.2, 0, 7.5)).toBe(false);
    expect(apron(fore, 1.2, 0.3, -17.8)).toBe(true);
    expect(apron(fore, 1.2, 0.3, -17.2)).toBe(false);
    expect(widen([-7.67, 7.67, -7.86, 8.05], aft)).toEqual([-7.67, 7.67, -7.86, 9.09]);
    expect(widen([-1.65, 1.65, -17.3, 17.3], fore)).toEqual([-1.65, 1.65, -18.02, 17.3]);
  });

  it('finds the far room at the same place: its plane is the near one’s', () => {
    const [dx, dy, dz] = across(aft, fore);
    expect([dx, dy]).toEqual([0, 0]);
    expect(planeOf(aft) + dz).toBeCloseTo(planeOf(fore));
    // a point a metre past the near plane is a metre inside the far room; one short of it, outside
    expect(10.09 + dz).toBeCloseTo(-17.02);
    expect(8.09 + dz).toBeCloseTo(-19.02);
    // and a deck that stands higher in its room's own metres (flight control's, in the hangar's) is met level
    expect(across({ x: 0, z: 1, out: 1 }, { x: 0, z: 2, out: -1, y: 9.4 })[1]).toBe(9.4);
  });

  it('cuts what stands on the near side of the far door, and keeps the far room', () => {
    const { normal, constant } = cut(fore);
    const side = ([x, y, z]) => normal[0] * x + normal[1] * y + normal[2] * z + constant;
    // the far room's inside, from its walked edge on, is kept
    expect(side([0, 1.5, -17.3])).toBeGreaterThan(0);
    expect(side([0, 1.5, -10])).toBeGreaterThan(0);
    // its own leaves (−17.93 … −18.02) and the wall behind them (−18.0 … −18.2) are cut
    expect(side([0, 1.5, -17.95])).toBeLessThan(0);
    expect(side([0, 1.5, -18.1])).toBeLessThan(0);
    // the same for a door the walker leaves by toward +z
    const aftCut = cut(aft);
    expect(aftCut.normal[2] * 7 + aftCut.constant).toBeGreaterThan(0);
    expect(aftCut.normal[2] * 9.05 + aftCut.constant).toBeLessThan(0);
  });

  it('slides each leaf its own way along x, from where it was built', () => {
    const port = { group: { position: { x: 0 } }, dir: -1, travel: 1.5 };
    const starboard = { group: { position: { x: 0 } }, dir: 1, travel: 1.5 };
    slide([port, starboard], 1);
    expect(port.group.position.x).toBe(-1.5);
    expect(starboard.group.position.x).toBe(1.5);
    slide([port, starboard], 0);
    expect(port.group.position.x).toBe(-0);
    slide(undefined, 1);
  });
});
