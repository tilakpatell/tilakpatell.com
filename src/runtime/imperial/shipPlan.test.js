import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { hullOf } from '../../data/hulls';
import { HARDPOINTS } from '../../lib/three/destroyerTurrets';
import { BRIDGE_AT } from './bow';
import { CONTROL } from './control';
import { GUNNERY } from './gunnery';
import { RAIL } from './deckKit';
import { FITTINGS } from './deckFittings';
import { HULL, LIFTS, boxOf, PEOPLE, ROOMS, SIZES, UNPLACED, halfBeam, inHull, rideSeconds, roomInHull, wayBetween } from './shipPlan';

describe('the people who walk the ship', () => {
  it('stands Vader at 2.02 m and Piett at 1.73 m, each with his own eye and stride, both at a walking pace', () => {
    expect(PEOPLE.vader.height).toBe(2.02);
    expect(PEOPLE.piett.height).toBe(1.73);
    expect(PEOPLE.vader.eye).toBeGreaterThan(PEOPLE.piett.eye);
    expect(PEOPLE.vader.eye).toBeCloseTo(1.89, 2);
    expect(PEOPLE.piett.eye).toBeCloseTo(1.62, 2);
    expect(PEOPLE.vader.stride).toBeGreaterThan(PEOPLE.piett.stride);
    for (const p of Object.values(PEOPLE)) expect(p.walk).toBe(1.4);
  });
  it('matches Vader’s own model: the owner’s rig is 2.02 m from its feet to its helmet', () => {
    const b = readFileSync('public/models/seven-forms/vader.glb');
    const json = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
    const tops = json.accessors.filter((a) => a.type === 'VEC3' && a.max && a.min && a.max[1] < 10).map((a) => a.max[1]);
    expect(Math.max(...tops)).toBeCloseTo(PEOPLE.vader.height, 1);
  });
});

describe('what a person meets', () => {
  it('clears a door, reaches a rail, sits a seat', () => {
    expect(SIZES.door.clear).toBeGreaterThan(PEOPLE.vader.height);
    expect(SIZES.door.clear).toBeLessThan(2.3);
    expect(SIZES.rail).toBeCloseTo(1.1);
    expect(SIZES.seat).toBeCloseTo(0.5);
    expect(SIZES.stair).toBeLessThanOrEqual(0.19);
    // the added rooms are built to them: their rails, their seats' width
    expect(RAIL).toBe(SIZES.rail);
    expect(FITTINGS.seat.size).toEqual(['x', 0.56]);
  });
  it('fits every room over the tallest of them, and a viewport’s sill under the shortest’s eye', () => {
    for (const [id, r] of Object.entries(ROOMS)) expect(r.size[1], id).toBeGreaterThan(PEOPLE.vader.height + 0.9);
    expect(GUNNERY.slit.sill).toBeLessThan(PEOPLE.piett.eye);
    expect(GUNNERY.slit.head).toBeGreaterThan(PEOPLE.vader.eye);
    expect(CONTROL.sill).toBeLessThan(PEOPLE.piett.eye);
    expect(CONTROL.head).toBeGreaterThan(PEOPLE.vader.eye);
  });
});

describe('the rooms inside the hull', () => {
  it('measures the hull as the fleet does: 1,600 m, a wedge to its full beam at the stern', () => {
    expect(HULL.length).toBe(hullOf('destroyer').metres);
    expect(halfBeam(-800)).toBe(0);
    expect(halfBeam(800)).toBe(485);
    expect(inHull([0, 0, 0])).toBe(true);
    expect(inHull([400, 0, -700])).toBe(false);
    expect(inHull([0, 400, 0])).toBe(false);
  });
  it.each(Object.keys(ROOMS))('%s: stands wholly inside the hull’s volume', (id) => {
    expect(roomInHull(id)).toBe(true);
  });
  it('puts the bridge in the tower’s head, the gunnery room in a turret’s stack and the hangar over the ventral bay', () => {
    expect(ROOMS.bridge.at).toEqual([...BRIDGE_AT]);
    expect(ROOMS.gunnery.at[0]).toBe(HARDPOINTS['port-1'][0]);
    // (the model's aperture runs z −200 … −25)
    expect(ROOMS.hangar.at[2]).toBeGreaterThan(-200);
    expect(ROOMS.hangar.at[2]).toBeLessThan(-25);
    expect(ROOMS.hangar.at[1]).toBeLessThan(0);
    // flight control's deck is 9.4 m over the flight deck, behind the hangar's aft wall
    expect(ROOMS.control.at[1] - ROOMS.hangar.at[1]).toBeCloseTo(CONTROL.floor);
    expect(ROOMS.control.at[2]).toBeGreaterThan(ROOMS.hangar.at[2] + 30);
  });
  it('keeps the rooms the owner made at the sizes he made them, and lets no two rooms share space', () => {
    expect(ROOMS.bridge.made).toBe('owner');
    expect(ROOMS.corridor.size).toEqual([4.8, 3.6, 36.5]);
    expect(ROOMS.hangar.made).toBe('owner');
    const ids = Object.keys(ROOMS);
    const apart = (p, q) => {
      const a = boxOf(p), b = boxOf(q);
      return Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.z - b.z) >= (a.d + b.d) / 2 || a.y + a.h <= b.y || b.y + b.h <= a.y;
    };
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) expect(apart(ROOMS[ids[i]], ROOMS[ids[j]]), `${ids[i]} and ${ids[j]}`).toBe(true);
  });
  it('sets the Emperor’s holocomm chamber off the passage’s starboard wall, opposite the training room, door to its hatch', () => {
    const h = ROOMS.holocomm, c = ROOMS.corridor, t = ROOMS.training;
    expect(h.size).toEqual([12, 6.8, 12]);
    expect(h.deck).toBe('command');
    expect(h.made).toBe('site');
    expect(roomInHull('holocomm')).toBe(true);
    // its landing on the passage's deck, its pit 0.9 m under it, its box reaching down to the pit
    expect(h.at[1]).toBe(c.at[1]);
    expect(boxOf(h).y).toBeCloseTo(c.at[1] - 0.9);
    // its door's line on the hatch 4.5 m aft of the passage's middle, the training room's opposite it
    expect(h.at[2] - c.at[2]).toBeCloseTo(4.5);
    expect(t.at[2] - c.at[2]).toBeCloseTo(4.5);
    expect(h.at[0]).toBeGreaterThan(c.at[0]);
    expect(t.at[0]).toBeLessThan(c.at[0]);
    // its 12 m hall 0.9 m off the passage's starboard wall: the vestibule (x −6.9 … −6.0 in the
    // chamber's frame) fills that gap, its outer face against the wall
    const hb = boxOf(h), cb = boxOf(c);
    expect(h.at[0] - 6.9).toBeCloseTo(c.at[0] + 2.4, 5);
    expect(hb.x - hb.w / 2 - (cb.x + cb.w / 2)).toBeCloseTo(0.9, 5);
    const apart = (p, q) => Math.abs(p.x - q.x) >= (p.w + q.w) / 2 || Math.abs(p.z - q.z) >= (p.d + q.d) / 2 || p.y + p.h <= q.y || q.y + q.h <= p.y;
    for (const id of ['corridor', 'training', 'bridge']) expect(apart(hb, boxOf(ROOMS[id])), id).toBe(true);
  });
  it('names the rooms that have no true place yet', () => {
    expect(Object.keys(UNPLACED).sort()).toEqual(['cockpit', 'deck']);
    for (const id of Object.keys(UNPLACED)) expect(ROOMS[id]).toBeUndefined();
  });
});

describe('the way between rooms', () => {
  it('runs one car down the tower and along the spine, with a lobby at each room’s own door', () => {
    expect(LIFTS.tower.stops.map((s) => s.deck)).toEqual(['command', 'battery', 'control', 'flight']);
    for (const s of LIFTS.tower.stops) expect(inHull(s.at), s.deck).toBe(true);
    expect(rideSeconds('tower', 'command', 'command')).toBe(0);
    expect(rideSeconds('tower', 'command', 'nowhere')).toBe(Infinity);
    // 337 m down and about 607 m forward, at 18 m/s
    expect(rideSeconds('tower', 'command', 'flight')).toBeGreaterThan(50);
    expect(rideSeconds('tower', 'command', 'flight')).toBeLessThan(62);
  });
  it('takes anyone from the bridge to the guns in under two minutes door to door, and to the hangar in two and a half', () => {
    for (const to of ['gunnery', 'control']) {
      const way = wayBetween('bridge', to, PEOPLE.piett);
      expect(way.seconds, to).toBeLessThan(120);
      expect(way.walk, to).toBeLessThan(110);
    }
    // (the flight deck's lobby is at its passage's aft door: the owner's 36.5 m passage is walked to the hangar)
    const hangar = wayBetween('bridge', 'hangar', PEOPLE.piett);
    expect(hangar.seconds).toBeLessThan(150);
    expect(hangar.walk).toBeLessThan(150);
    expect(wayBetween('gunnery', 'hangar').seconds).toBeLessThan(150);
  });
  it('walks one deck without a lift', () => {
    expect(wayBetween('bridge', 'corridor')).toMatchObject({ ride: 0 });
    // (flight control is a deck of its own, 9.4 m over the flight deck and 30 m forward of its lobby: the lift's shortest ride)
    const up = wayBetween('hangar', 'control');
    expect(up.ride).toBeGreaterThanOrEqual(4);
    expect(up.ride).toBeLessThan(7);
    expect(up.seconds).toBeLessThan(60);
    expect(wayBetween('bridge', 'nowhere')).toBe(null);
  });
});
