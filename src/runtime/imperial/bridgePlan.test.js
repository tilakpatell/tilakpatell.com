// The bridge’s one plan: every number the room, its arch, the Emperor’s holocomm and the tactical
// plot read, held here once (./bridgePlan.js).
import { describe, expect, it } from 'vitest';
import {
  BRIDGE_AT, BRIDGE_CREW, BRIDGE_ROOM, CLEAR, ENTRANCE, PAD, PIETT_POST, PLAN, PLOT_TABLE, REPEATER, VIEWPORTS,
  bridgeFloor, bridgeWalkClear, clearOfPad, inPit, onDeck, padClearances, pitEdge, toSegment,
} from './bridgePlan';
import { HOLO_TABLE } from './capital/holoRules';
import { HOLO, HOLO_FOOT, palpatineNear } from './palpatineRules';

describe('the holocomm dais’s place on the bridge', () => {
  const [x, , z] = PAD.at;
  it('stands port of the command walk, forward of the port pit, on the room’s own floor', () => {
    expect(x).toBe(-3.4);
    expect(z).toBe(-5.3);
    expect(PAD.radius).toBe(0.85);
    expect(bridgeFloor(x, z)).toBe(true);
    expect(inPit(x, z)).toBe(false);
  });
  it('keeps clear of the walk, the pit, the repeater, the admiral, the holotable and the hull', () => {
    const c = padClearances();
    // the walk: |x| < 1.06, the dais’s inboard rim at x −2.55
    expect(c.walk).toBeCloseTo(3.4 - 0.85 - 1.06, 6);
    // the pit’s angled forward edge, z = −4.8 + (|x| − 1.2)·1.3/2.7: 1.405 m off it, less the radius
    expect(c.pit).toBeCloseTo(1.405 - 0.85, 2);
    expect(c.pit).toBeGreaterThan(0.5);
    expect(c.repeater).toBeGreaterThan(2.5);
    expect(c.piett).toBeGreaterThan(1.2);
    expect(c.holotable).toBeGreaterThan(4);
    // the hull: hypot(3.4, 5.3) + 0.85 = 7.15 against 7.91
    expect(c.hull).toBeCloseTo(7.91 - Math.hypot(3.4, 5.3) - 0.85, 6);
    for (const [what, metres] of Object.entries(c)) expect(metres, what).toBeGreaterThan(0.5);
  });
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
  it('takes the dais’s foot and a margin off the floor, and nothing more', () => {
    expect(bridgeWalkClear(x, z)).toBe(false);
    expect(bridgeWalkClear(x + 0.9, z)).toBe(false);
    expect(clearOfPad(x + 1.06, z)).toBe(true);
    expect(bridgeWalkClear(-5.3, -4.2)).toBe(bridgeFloor(-5.3, -4.2));
    expect(bridgeWalkClear(0, 0)).toBe(true);
  });
});

describe('where one stands to face the dais', () => {
  const { x, z, yaw } = PAD.stand;
  const [ax, , az] = PAD.at;
  it('faces its centre in the room’s convention: yaw 0 looks down −z, +yaw turns to port', () => {
    const fwd = [-Math.sin(yaw), -Math.cos(yaw)];
    const to = [ax - x, az - z], d = Math.hypot(...to);
    expect(fwd[0]).toBeCloseTo(to[0] / d, 9);
    expect(fwd[1]).toBeCloseTo(to[1] / d, 9);
    expect(yaw).toBeCloseTo(Math.atan2(x - ax, z - az), 12);
    // the dais is to port and a little aft of the stand: a turn of a right angle and a little more
    expect(yaw).toBeGreaterThan(Math.PI / 2);
    expect(yaw).toBeLessThan((3 * Math.PI) / 4);
  });
  it('is clear floor for half a metre round, so a kneeling foot stays off the pit’s lip and the dais', () => {
    for (let k = 0; k <= 4; k++) {
      const r = (k / 4) * 0.5;
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * Math.PI * 2;
        expect(bridgeWalkClear(x + Math.cos(a) * r, z + Math.sin(a) * r), `${r} m at ${a.toFixed(2)}`).toBe(true);
      }
    }
  });
  it('is within the dais’s reach, a pace off its rim, and clear of the admiral', () => {
    const d = Math.hypot(ax - x, az - z);
    expect(d).toBeLessThan(PAD.reach);
    expect(d - PAD.radius).toBeGreaterThan(0.5);
    expect(d - PAD.radius).toBeLessThan(0.9);
    // (both lanes’ sums: 1.25 m from Piett’s post for the kneel, half a metre of clear floor round it)
    expect(Math.hypot(x - PLAN.piett.at[0], z - PLAN.piett.at[1])).toBeGreaterThan(1.25);
    expect(Math.hypot(x - PLAN.piett.at[0], z - PLAN.piett.at[1])).toBeCloseTo(1.315, 3);
    expect(d - PAD.radius).toBeCloseTo(0.78, 2);
  });
});


describe('the one stand, the one reach', () => {
  const { x, z, yaw } = PAD.stand;
  it('is (−1.8, −5.6), the stand that passes both lanes’ tests, called from 2.15 m', () => {
    expect([x, z]).toEqual([-1.8, -5.6]);
    expect(PAD.reach).toBe(2.15);
    // 0.98 m from the port pit’s lip at its nearest
    const lip = Math.min(...PLAN.outline.map((p, i, ring) => toSegment(Math.abs(x), z, p, ring[(i + 1) % ring.length])));
    expect(lip).toBeCloseTo(0.98, 2);
    expect(palpatineNear('bridge', x, z, yaw, true)).toBe('palpatine');
  });
  it('is offered from the command deck alone, never from inside a crew pit', () => {
    expect(onDeck(x, z)).toBe(true);
    // the pad’s centre is 1.4 m from the lip and the reach 2.15: the pit lies within reach of it
    const inside = [-3.4, -3.5];
    expect(Math.hypot(inside[0] - PAD.at[0], inside[1] - PAD.at[2])).toBeLessThan(PAD.reach);
    expect(inPit(...inside)).toBe(true);
    expect(onDeck(...inside)).toBe(false);
    // facing the pad from in the pit, within reach: nothing offered
    expect(palpatineNear('bridge', inside[0], inside[1], 0, true)).toBeNull();
    expect(onDeck(Number.NaN, 0)).toBe(false);
  });
  it('mounts the hologram on the lens’s top, its feet HOLO.base over it, not over the deck', () => {
    expect(PAD.mount).toBe(0.17);
    expect(HOLO.base).toBe(0.28);
    expect(HOLO_FOOT).toBeCloseTo(PAD.mount + HOLO.base, 12);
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
    expect(VIEWPORTS).toMatchObject({ radius: 9, bays: 9, sill: 0.86, header: 3.68, struts: { radius: 8.86, lean: 0.44 } });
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
