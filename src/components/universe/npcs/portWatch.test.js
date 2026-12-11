import { describe, expect, it, vi } from 'vitest';
import { NPCS } from './index';
import { addVisitor, onWatch, portWatch, watchPose } from './portWatch';
import { createBrains } from '../npcRules';

const port = { id: 'oasis', what: 'station', at: [200, 0, 0], reach: 20 };
const ship = { x: 130, y: 80, z: 0, heading: 0, speed: 0 };
const patrol = NPCS.customs;
const world = { you: ship, stations: [], solids: [], hunters: [] };

describe('a named visitor on the approaches to a port', () => {
  it('keeps the same watch at the same time independent of where the pilot is looking', () => {
    const a = portWatch(patrol, ship, [port], 11, []);
    const b = portWatch(patrol, { ...ship, heading: 2 }, [port], 11, []);
    expect(a).not.toBeNull();
    expect(b).toEqual(a);
    const p = watchPose(a, 11);
    const later = watchPose(a, 12);
    expect(p.at).not.toEqual(later.at);
    expect(Math.hypot(p.vel.x, p.vel.y, p.vel.z)).toBeCloseTo(a.speed);
    expect(Math.hypot(p.at.x - port.at[0], p.at.z - port.at[2])).toBeCloseTo(port.reach + 12);
    expect(onWatch(NPCS.vader)).toBe(false);
  });

  it('declines a distant port, a blocked circuit and an arrival already next to the player', () => {
    const a = portWatch(patrol, ship, [port], 11, []);
    expect(portWatch(patrol, { x: 2000, y: 0, z: 0 }, [port], 11, [])).toBeNull();
    expect(portWatch(patrol, watchPose(a, 11).at, [port], 11, [])).toBeNull();
    expect(portWatch(patrol, ship, [port], 11, [{ at: [232, 8, 0], r: 4 }])).toBeNull();
  });

  it('assigns civilian visitors a port and keeps the nemesis on its intercept', () => {
    const npcs = { add: vi.fn(() => 42) };
    const spot = vi.fn(() => ship);
    expect(addVisitor(npcs, NPCS.mike, ship, [], 11, [], spot)).toBeNull();
    expect(spot).not.toHaveBeenCalled();
    expect(addVisitor(npcs, NPCS.squanchy, ship, [port], 11, [], spot)).toBe(42);
    const [, at, options] = npcs.add.mock.calls[0];
    expect(options.established).toBe(true);
    expect(at).toEqual(watchPose(options.route, 11).at);
    expect(addVisitor(npcs, NPCS.vader, ship, [], 11, [], spot)).toBe(42);
    expect(npcs.add).toHaveBeenLastCalledWith(NPCS.vader, ship);
  });

  it('lets a pilot pass without an introduction and releases the visitor when the port recedes', () => {
    const route = portWatch(patrol, ship, [port], 11, []);
    const b = createBrains();
    b.add(patrol, watchPose(route, 11).at, { route });
    const events = b.update(11, { ...world, you: { x: -1000, y: 0, z: 0 }, spaceT: 22 }).events;
    expect(events.map((e) => e.type)).toEqual(['gone']);
    expect(b.live).toHaveLength(0);
  });

  it('brings a merchant in to the same port to trade, even outside the hand-made stations', () => {
    const route = portWatch(NPCS.lando, ship, [port], 11, []);
    const b = createBrains();
    b.add(NPCS.lando, watchPose(route, 11).at, { route });
    const you = { ...ship, ...watchPose(route, 12).at };
    b.update(1 / 60, { ...world, you, spaceT: 12 });
    const trader = b.live[0];
    expect(trader.mind.by?.id).toBe(port.id);
    expect(Math.hypot(trader.mind.park.x - port.at[0], trader.mind.park.y - port.at[1], trader.mind.park.z - port.at[2])).toBeCloseTo(port.reach + 3);
  });

  it('continues the patrol silently until the pilot is near, then starts the ordinary inspection', () => {
    const route = portWatch(patrol, ship, [port], 11, []);
    const b = createBrains();
    b.add(patrol, watchPose(route, 11).at, { route });
    let result = b.update(1, { ...world, spaceT: 12 });
    expect(b.live[0].pos).toEqual(watchPose(route, 12).at);
    expect(result.events).toEqual([]);
    expect(b.live[0].met).toBe(false);
    const you = { ...ship, ...watchPose(route, 13).at };
    result = b.update(1, { ...world, you, spaceT: 13 });
    expect(b.live[0].met).toBe(true);
    expect(b.live[0].route).toBeNull();
    expect(result.events.some((e) => e.type === 'say' && e.key === 'seen')).toBe(true);
  });
});
