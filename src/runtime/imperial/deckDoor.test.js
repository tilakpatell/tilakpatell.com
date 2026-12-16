import { describe, expect, it } from 'vitest';
import { DOOR, apron, cut, eased, frameOf, headingOf, planeOf, slide, stepOpen, through, wants, widen } from './deckDoor';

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
    expect(widen([-7.67, 7.67, -7.86, 8.05], aft, 1.2)).toEqual([-7.67, 7.67, -7.86, 9.09]);
    expect(widen([-1.65, 1.65, -17.3, 17.3], fore, 1.2)).toEqual([-1.65, 1.65, -18.02, 17.3]);
  });

  it('finds the far room at the same place: its plane is the near one’s', () => {
    const way = through(aft, fore);
    expect(way.turn).toBeCloseTo(0);
    const near = (p) => way.point(p).map((v) => Math.round(v * 1e6) / 1e6);
    expect(near([0.4, 1.6, planeOf(aft)])).toEqual([0.4, 1.6, planeOf(fore)]);
    // a point a metre past the near plane is a metre inside the far room; one short of it, outside
    expect(near([0.4, 1.6, 10.09])[2]).toBeCloseTo(-17.02);
    expect(near([0.4, 1.6, 8.09])[2]).toBeCloseTo(-19.02);
    // and a deck that stands higher in its room's own metres (flight control's, in the hangar's) is met level
    expect(through({ x: 0, z: 1, out: 1 }, { x: 0, z: 2, out: -1, y: 9.4 }).point([0, 1.6, 1])[1]).toBeCloseTo(11);
  });

  it('takes a door in a side wall into a room that faces another way, turning the heading with it', () => {
    // the passage's west hatch (out along −x) into a room whose door looks along 3π/8 from its middle
    const hatch = { room: 'corridor', mid: [-1.9, 4.5], dir: [-1, 0], edge: 0.25 };
    const a = (3 * Math.PI) / 8;
    const door = { room: 'training', mid: [8.31 * Math.cos(a), 8.31 * Math.sin(a)], dir: [Math.cos(a), Math.sin(a)], edge: 0.36 };
    const way = through(hatch, door);
    // walking out west (yaw π/2) is walking in against the room's door, toward its middle
    const yaw = Math.PI / 2 + way.turn;
    // (a yaw looks along (−sin, −cos) on the deck: here against the door's way out)
    expect(-Math.sin(yaw)).toBeCloseTo(-door.dir[0]);
    expect(-Math.cos(yaw)).toBeCloseTo(-door.dir[1]);
    expect(headingOf([-1, 0])).toBeCloseTo(Math.PI / 2);
    // the hatch's middle is the door's; a metre out of the hatch is a metre in toward the room's middle
    const mid = way.point([-1.9, 1.6, 4.5]);
    expect(mid[0]).toBeCloseTo(door.mid[0]);
    expect(mid[2]).toBeCloseTo(door.mid[1]);
    const inside = way.point([-2.9, 1.6, 4.5]);
    expect(Math.hypot(inside[0], inside[2])).toBeCloseTo(7.31);
    // and the walker's right stays his right: half a metre aft (+z, the right of a walker going west)
    const right = way.point([-1.9, 1.6, 4.0]);
    const f = frameOf(door);
    const back = [right[0] - door.mid[0], right[2] - door.mid[1]];
    expect(back[0] * -f.right[0] + back[1] * -f.right[1]).toBeCloseTo(0.5);
    // there and back is where it started
    const home = through(door, hatch).point(way.point([-2.5, 1.6, 4.8]));
    expect(home[0]).toBeCloseTo(-2.5);
    expect(home[2]).toBeCloseTo(4.8);
    // its floor is walked up to the plane, and the room's bounds take it in
    expect(apron(hatch, 0.8, -1.8, 4.5)).toBe(true);
    expect(apron(hatch, 0.8, -1.5, 4.5)).toBe(false);
    expect(apron(hatch, 0.8, -1.8, 5.5)).toBe(false);
    expect(widen([-1.65, 1.65, -17.3, 17.3], hatch, 0.8)).toEqual([-1.9, 1.65, -17.3, 17.3]);
  });

  it('cuts what stands on the near side of the far door, and keeps the far room', () => {
    const { normal, constant } = cut(fore);
    expect(normal[0] === 0 && normal[1] === 0).toBe(true);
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
    // a hatch's leaves run along z
    const aft2 = { group: { position: { x: 0, z: 0 } }, dir: 1, travel: 0.8, axis: 'z' };
    slide([aft2], 1);
    expect(aft2.group.position).toEqual({ x: 0, z: 0.8 });
  });
});
