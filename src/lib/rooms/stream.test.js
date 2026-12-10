import { describe, expect, it } from 'vitest';
import { buildLayout } from './layout';
import { FAR, NEAR, plan } from './stream';

// The plan's own tests, on tiny stations. The Death Star's stream keeps its
// own on the first Death Star (deathstar/inside/scene/stream.test.js): a
// library imports no world.
const room = (id, x, z, w, d, o = {}) => ({ id, kind: 'corridor', name: id, section: 's', x, z, w, d, y: 0, h: 3, ...o });
const door = (id, a, b, x, z, axis, o = {}) => ({ id, a, b, x, z, axis, w: 2, h: 2.4, kind: 'slide', ...o });
const station = (rooms, doors = [], lifts = []) => {
  const at = { room: rooms[0].id, x: rooms[0].x, z: rooms[0].z, yaw: 0 };
  return { id: 't', name: 'Test', era: 'anh', sections: { s: 'Test' }, rooms, doors, lifts, starts: { rebel: at, imperial: at }, spots: {} };
};
// a row of seven rooms west to east, a door between each pair (the second an arch)
const row = () => {
  const ids = ['r0', 'r1', 'r2', 'r3', 'r4', 'r5', 'r6'];
  return buildLayout(
    station(
      ids.map((id, i) => room(id, i * 10, 0, 10, 6)),
      ids.slice(1).map((id, i) => door(`d${i}`, ids[i], id, i * 10 + 5, 0, 'z', i === 1 ? { kind: 'arch' } : {})),
    ),
  );
};
const shut = () => false;
const all = () => true;
const sorted = (set) => [...set].sort();

describe("a station's rooms, planned round where you stand", () => {
  it('builds here and every room within two doors, shut or open', () => {
    expect(NEAR).toBe(2);
    expect(sorted(plan(row(), 'r3', shut).build)).toEqual(['r1', 'r2', 'r3', 'r4', 'r5']);
  });

  it('shows only here behind shut doors, and the room through each open one', () => {
    const layout = row();
    expect(sorted(plan(layout, 'r4', shut).show)).toEqual(['r4']);
    expect(sorted(plan(layout, 'r4', (id) => id === 'd3').show)).toEqual(['r3', 'r4']);
  });

  it('sees one room on past an open arch', () => {
    // r0 → r1 by a door, r1 → r2 by the arch: from r0, both open, r2 is in sight; from r4, r2 is not
    const layout = row();
    expect(sorted(plan(layout, 'r0', all).show)).toEqual(['r0', 'r1', 'r2']);
    expect(plan(layout, 'r4', all).show.has('r2')).toBe(false);
  });

  it('frees what was built more than four doors away, and keeps what is between', () => {
    expect(FAR).toBe(4);
    const { free } = plan(row(), 'r6', shut, ['r0', 'r1', 'r2', 'r3', 'r6']);
    expect(sorted(free)).toEqual(['r0', 'r1']);
  });

  it('plans nothing for a room the layout lacks', () => {
    const { build, show, free } = plan(row(), 'nowhere', all);
    expect([build.size, show.size, free.size]).toEqual([0, 0, 0]);
  });
});
