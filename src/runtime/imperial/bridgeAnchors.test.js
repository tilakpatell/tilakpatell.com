// The bridge’s anchors: the places other rooms, the hull and the people are fixed to. Each is held
// here at its number, so a change to one is made in this one tested place, with whatever leans on it.
import { describe, expect, it } from 'vitest';
import { BRIDGE_CREW, ENTRANCE, REPEATER } from './bridge';
import * as PLAN_OF from './bridgePlan';
import { BRIDGE_AT, CLEAR } from './bow';
import { ROOMS, boxOf } from './shipPlan';
import { JOINS } from './shipWalk';
import { START } from './people';
import { TOUR_DECK } from './deckStations';
import { STAIRS } from './bridgeArch';
import { PAD as PALPATINE_PAD, PLAN, bridgeFloor, clearOfPad } from './bridgePlan';

describe('the bridge’s anchors', () => {
  it('is the one plan’s: the room, the hull and the people read their anchors from bridgePlan.js', () => {
    expect(ENTRANCE).toBe(PLAN_OF.ENTRANCE);
    expect(REPEATER).toBe(PLAN_OF.REPEATER);
    expect(BRIDGE_CREW).toBe(PLAN_OF.BRIDGE_CREW);
    expect(BRIDGE_AT).toBe(PLAN_OF.BRIDGE_AT);
    expect(CLEAR).toBe(PLAN_OF.CLEAR);
    expect(ROOMS.bridge.size).toEqual(PLAN_OF.BRIDGE_ROOM.size);
    expect([START.piett.x, START.piett.z]).toEqual([PLAN_OF.PIETT_POST.x, PLAN_OF.PIETT_POST.z]);
  });
  it('keeps its door where the passage’s door meets it', () => {
    expect(ENTRANCE).toEqual({ plane: 9.09, travel: 1.5, half: 1.43, height: 3.12 });
    const door = JOINS.find((j) => j.id === 'bridge-aft');
    expect(door.a).toMatchObject({ room: 'bridge', x: 0, z: 8.05, plane: ENTRANCE.plane, out: 1 });
    expect(door.b).toMatchObject({ room: 'corridor', x: 0, z: -17.3, plane: -17.99, out: -1 });
  });
  it('keeps the repeater at the head of the walk, and the command station a pace behind it', () => {
    expect(REPEATER).toEqual({ x: 0.74, z: -6.55, width: 0.62, top: 1.32 });
    expect(TOUR_DECK.stations.command).toEqual({ room: 'bridge', x: 0, z: -4.4, yaw: 0 });
  });
  it('keeps where the two people start and where the watch stands', () => {
    expect(START.vader).toMatchObject({ room: 'bridge', x: 0, z: 5.48, yaw: 0 });
    expect(START.piett).toMatchObject({ room: 'bridge', x: -1.6, z: -6.9, yaw: 0 });
    expect(BRIDGE_CREW.map((c) => [c.id, ...c.at])).toEqual([
      ['watch-walk', 0.52, 5.6], ['pit-port', -4.7, 2.4], ['pit-starboard', 4.7, -0.4], ['door-port', -2.4, 7.6], ['door-starboard', 2.4, 7.6],
    ]);
  });
  it('keeps the room where the hull’s own windows are', () => {
    expect(BRIDGE_AT).toEqual([0, 285, 498.5]);
    expect(CLEAR).toBe(-3.6);
    expect(boxOf(ROOMS.bridge)).toEqual({ x: 0, y: 285, z: 497.25, w: 24, h: 4.3, d: 21.5 });
  });
  it('holds the arch’s plan to the room’s own numbers, not to itself', () => {
    expect(PLAN.piett.at).toEqual([START.piett.x, START.piett.z]);
    expect(PLAN.repeater.at).toEqual([REPEATER.x, REPEATER.z]);
    // (bridge.js keeps its repeater’s foot as half its width and 0.2 m, by 0.42 m fore and aft)
    expect(PLAN.repeater.half).toEqual([REPEATER.width / 2 + 0.2, 0.42]);
    expect(PLAN.bounds[3]).toBe(JOINS.find((j) => j.id === 'bridge-aft').a.z);
    expect(ENTRANCE.plane).toBeGreaterThan(PLAN.bounds[3]);
    // (the room’s box in the hull runs from its windows at −12 to its door at +9.5: the hull’s 7.91 is inside it)
    expect(PLAN.hull).toBeLessThan(ROOMS.bridge.size[0] / 2);
  });
  it('puts no one of the watch on a stair', () => {
    for (const c of BRIDGE_CREW) for (const st of STAIRS) {
      const on = Math.abs(c.at[0] - st.x) < st.width / 2 + 0.3 && c.at[1] > st.foot - 0.3 && c.at[1] < st.top + 0.3;
      expect(on, `${c.id} on ${st.id}`).toBe(false);
    }
  });
  it('stands the Emperor’s dais clear of all of them', () => {
    const people = [START.vader, START.piett, TOUR_DECK.stations.command, ...BRIDGE_CREW.filter((c) => !c.y).map((c) => ({ x: c.at[0], z: c.at[1] }))];
    for (const p of people) expect(clearOfPad(p.x, p.z), JSON.stringify(p)).toBe(true);
    for (const p of [START.vader, START.piett, TOUR_DECK.stations.command]) expect(bridgeFloor(p.x, p.z)).toBe(true);
    const [x, , z] = PALPATINE_PAD.at;
    expect(Math.hypot(x - REPEATER.x, z - REPEATER.z)).toBeGreaterThan(PALPATINE_PAD.radius + REPEATER.width);
  });
});
