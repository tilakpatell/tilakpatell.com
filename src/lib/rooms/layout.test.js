import { describe, expect, it } from 'vitest';
import { ROOM_KINDS, buildLayout, offTags, validateStation } from './layout';

// The layout's own tests, on tiny stations. The first Death Star's, on its
// stations, stay beside them (deathstar/inside/rules/layout.test.js): a
// library imports no world.
const room = (id, x, z, w, d, o = {}) => ({ id, kind: 'corridor', name: id, section: 's', x, z, w, d, y: 0, h: 3, ...o });
const station = (rooms, doors = [], o = {}) => {
  const at = { room: rooms[0].id, x: rooms[0].x, z: rooms[0].z, yaw: 0 };
  return { id: 't', name: 'Test', era: 'anh', sections: { s: 'Test' }, rooms, doors, lifts: [], starts: { rebel: at, imperial: at }, spots: {}, ...o };
};
// two rooms either side of a wall along z = 0, a 1.2 m door in it at x = 0
const PAIR = () => station([room('south', 0, 3, 6, 6), room('north', 0, -3, 6, 6)], [{ id: 'gap', a: 'south', b: 'north', x: 0, z: 0, axis: 'x', w: 1.2, h: 2.2, kind: 'slide' }]);

describe('the room kinds', () => {
  it('are a list of names, a hangar, a corridor and a lift among them', () => {
    expect(ROOM_KINDS).toEqual(expect.arrayContaining(['hangar', 'corridor', 'lift', 'lobby']));
    expect(new Set(ROOM_KINDS).size).toBe(ROOM_KINDS.length);
  });
});

describe('a layout', () => {
  const layout = buildLayout(PAIR());

  it('has every room, with its box, and every door, on the floor it stands on', () => {
    expect([...layout.rooms.keys()].sort()).toEqual(['north', 'south']);
    expect(layout.rooms.get('south').box).toEqual({ x0: -3, x1: 3, z0: 0, z1: 6 });
    expect(layout.rooms.get('south').doors).toEqual(['gap']);
    expect(layout.doors.get('gap').y).toBe(0);
  });

  it('cuts the wall at the doorway: the doorway is a segment of its own, as wide as the door', () => {
    const cut = layout.walls.filter((s) => s.door === 'gap');
    expect(cut.length).toBeGreaterThan(0);
    for (const s of cut) expect(Math.hypot(s.x1 - s.x0, s.z1 - s.z0)).toBeCloseTo(1.2, 6);
  });

  it('says which room a point is in, and none outside every room or under its floor', () => {
    expect(layout.roomAt(0, 0, 3)).toBe('south');
    expect(layout.roomAt(0, 0, -3)).toBe('north');
    expect(layout.roomAt(50, 0, 0)).toBeNull();
    expect(layout.roomAt(0, -0.45, 3)).toBe('south');
    expect(layout.roomAt(0, -0.55, 3)).toBeNull();
  });

  it('gives the floor under a point, and none over a void', () => {
    expect(layout.floorAt('south', 1, 4)).toBe(0);
    const brink = buildLayout(station([room('brink', 0, 0, 10, 10, { kind: 'shaft', floors: [{ x: 0, z: -2.5, w: 10, d: 5, y: 0 }] })]));
    expect(brink.floorAt('brink', 0, -2)).toBe(0);
    expect(brink.floorAt('brink', 0, 2)).toBeNull();
  });
});

describe('a floor with a tag', () => {
  const layout = buildLayout(station([room('span', 0, 0, 10, 10, { kind: 'chasm', floors: [{ x: 0, z: -4, w: 10, d: 2, y: 0 }, { x: 0, z: 4, w: 10, d: 2, y: 0 }, { x: 0, z: 0, w: 2, d: 6, y: 0, tag: 'bridge' }] })]));

  it('is off until a flag of its name switches it on', () => {
    expect([...offTags(layout, new Set())]).toEqual(['bridge']);
    expect([...offTags(layout, ['bridge'])]).toEqual([]);
  });

  it('is not there while it is off', () => {
    expect(layout.floorAt('span', 0, 0)).toBe(0);
    expect(layout.floorAt('span', 0, 0, offTags(layout, []))).toBeNull();
  });
});

describe('validating a station', () => {
  it('finds nothing wrong with two rooms and the door between them', () => {
    expect(validateStation(PAIR())).toEqual([]);
  });

  it('names a room nothing leads to, and only that', () => {
    const s = PAIR();
    s.rooms.push(room('nowhere', 90, 90, 4, 4));
    expect(validateStation(s)).toEqual([expect.stringContaining('nowhere')]);
  });

  it('names two rooms that overlap', () => {
    const errors = validateStation(station([room('west-room', 0, 0, 10, 10), room('east-room', 4, 0, 10, 10)]));
    expect(errors.some((e) => e.includes('west-room') && e.includes('east-room') && e.includes('overlap'))).toBe(true);
  });

  it('names a door moved off its wall', () => {
    const s = PAIR();
    s.doors[0].z = 1;
    expect(validateStation(s).some((e) => e.includes('gap'))).toBe(true);
  });

  it('names a room of a kind it doesn’t know', () => {
    const s = PAIR();
    s.rooms[1].kind = 'ballroom';
    expect(validateStation(s)).toEqual([expect.stringContaining('north')]);
  });

  it('takes a station’s own kinds in place of the list when it gives them', () => {
    const s = PAIR();
    s.rooms[1].kind = 'ballroom';
    expect(validateStation({ ...s, kinds: ['corridor', 'ballroom'] })).toEqual([]);
    expect(validateStation({ ...s, kinds: ['ballroom'] })).toEqual([expect.stringContaining('south')]);
  });

  it('counts a lift as a way in', () => {
    const s = station([room('low', 0, 0, 10, 10), room('high', 0, 0, 10, 10, { y: 3 }), room('car-low', 6.5, 0, 3, 3, { kind: 'lift' }), room('car-high', 6.5, 0, 3, 3, { kind: 'lift', y: 3 })]);
    s.doors = [
      { id: 'door-low', a: 'low', b: 'car-low', x: 5, z: 0, axis: 'z', w: 1, h: 2.4, kind: 'slide' },
      { id: 'door-high', a: 'high', b: 'car-high', x: 5, z: 0, axis: 'z', w: 1, h: 2.4, kind: 'slide' },
    ];
    s.lifts = [{ id: 'up', stops: ['car-low', 'car-high'] }];
    expect(validateStation(s)).toEqual([]);
    s.lifts = [];
    const errors = validateStation(s);
    expect(errors.some((e) => e.includes('high'))).toBe(true);
  });
});
