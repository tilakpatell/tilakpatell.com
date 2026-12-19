// The bridge’s one plan: every number the room, its arch and the tactical plot read, held here
// once (./bridgePlan.js). The bridge is the films’ command bridge alone: no holocomm stands on it.
import { describe, expect, it } from 'vitest';
import * as plan from './bridgePlan';
import {
  BRIDGE_AT, BRIDGE_CREW, BRIDGE_ROOM, CLEAR, ENTRANCE, PIETT_POST, PLAN, PLOT_TABLE, REPEATER, VIEWPORTS,
  bridgeFloor, inPit, pitEdge, toSegment,
} from './bridgePlan';
import { HOLO_TABLE } from './capital/holoRules';

describe('the pits and the walked floor', () => {
  it('reads the pit’s edge as the room draws it', () => {
    expect(pitEdge(1.2)).toBeCloseTo(-4.8);
    expect(pitEdge(3.9)).toBeCloseTo(-3.5);
    expect(pitEdge(5.4)).toBeCloseTo(-1.7);
    expect(inPit(3, 0)).toBe(true);
    expect(inPit(-3, 0)).toBe(true);
    expect(inPit(3, -4.5)).toBe(false);
    expect(inPit(0.5, 0)).toBe(false);
  });
  it('agrees with the room’s floor and its repeater’s foot', () => {
    expect(bridgeFloor(0, 5)).toBe(true);
    expect(bridgeFloor(3, 0)).toBe(false);
    expect(bridgeFloor(0, -8)).toBe(false);
    expect(bridgeFloor(REPEATER.x, REPEATER.z)).toBe(false);
    expect(bridgeFloor(6.5, 3)).toBe(true);
  });
  it('leaves the deck forward of the port pit open floor, where the dais stood', () => {
    // (the old dais’s middle and its stand: the films’ bridge has nothing there)
    expect(bridgeFloor(-3.4, -5.3)).toBe(true);
    expect(bridgeFloor(-1.8, -5.6)).toBe(true);
  });
  it('measures a point’s distance from a segment', () => {
    expect(toSegment(0, 1, [-1, 0], [1, 0])).toBeCloseTo(1, 12);
    expect(toSegment(3, 0, [-1, 0], [1, 0])).toBeCloseTo(2, 12);
  });
  it('keeps no holocomm on the bridge: no dais, no pad, no call made from it', () => {
    for (const gone of ['PAD', 'clearOfPad', 'bridgeWalkClear', 'padClearances', 'onDeck']) expect(plan[gone], gone).toBeUndefined();
  });
});

describe('the room’s anchors, in the plan', () => {
  it('keeps the hull’s numbers for the room', () => {
    expect(BRIDGE_AT).toEqual([0, 285, 498.5]);
    expect(CLEAR).toBe(-3.6);
    expect(BRIDGE_ROOM).toEqual({ size: [24, 4.3, 21.5], z: -1.25 });
  });
  it('keeps the repeater, the door, Piett’s post and the watch where the room has them', () => {
    expect(REPEATER).toEqual({ x: 0.74, z: -6.55, width: 0.62, top: 1.32 });
    expect(ENTRANCE).toEqual({ plane: 9.09, travel: 1.5, half: 1.43, height: 3.12 });
    expect(PIETT_POST).toEqual({ x: -1.6, z: -6.9, radius: 0.3 });
    expect(PLAN.repeater).toEqual({ at: [REPEATER.x, REPEATER.z], half: [REPEATER.width / 2 + 0.2, 0.42] });
    expect(PLAN.piett.at).toEqual([PIETT_POST.x, PIETT_POST.z]);
    expect(BRIDGE_CREW.map((c) => c.id)).toEqual(['watch-walk', 'pit-port', 'pit-starboard', 'door-port', 'door-starboard']);
    // the pits’ watch on the pits’ floor, inside them; the rest on the deck
    for (const c of BRIDGE_CREW) expect(inPit(...c.at), c.id).toBe(c.y === PLAN.pit.floor);
  });
  it('is where the tactical plot stands, and the plot reads it', () => {
    expect(PLOT_TABLE.at).toEqual([2.55, 0, -6.0]);
    expect(HOLO_TABLE.at).toBe(PLOT_TABLE.at);
    expect([HOLO_TABLE.radius, HOLO_TABLE.clearance]).toEqual([PLOT_TABLE.radius, PLOT_TABLE.clearance]);
    expect(PLAN.plot).toEqual({ at: [2.55, -6.0], radius: 0.7 });
  });
  it('lays the viewports’ nine bays and their struts out as the room draws them', () => {
    expect(VIEWPORTS).toMatchObject({ radius: 9, bays: 9, sill: 0.86, header: 3.68, taper: 0.44, middle: 2.26, glass: 2.26, struts: { radius: 8.745, foot: 1.04, head: 3.62 } });
    // (a strut leans as the frame between two bays does: the glass’s taper twice across its height)
    expect(VIEWPORTS.struts.slope).toBeCloseTo((2 * VIEWPORTS.taper) / VIEWPORTS.glass, 12);
    expect(VIEWPORTS.step).toBeCloseTo((16 * Math.PI) / 180, 12);
    // (the struts stand on the glass’s side of the walk, inside the bays’ circle)
    expect(VIEWPORTS.struts.radius).toBeLessThan(VIEWPORTS.radius);
    expect(VIEWPORTS.struts.radius).toBeGreaterThan(PLAN.hull);
  });
  it('closes each pit’s outline, its forward rim the room’s angled lip', () => {
    expect(PLAN.outline).toEqual([[1.2, -4.8], [3.9, -3.5], [5.4, -1.7], [5.4, 6.5], [1.2, 6.5]]);
    for (const [ax, z] of PLAN.outline.slice(0, 3)) expect(pitEdge(ax)).toBeCloseTo(z, 9);
    expect(Object.isFrozen(PLAN.outline[0])).toBe(true);
  });
});
