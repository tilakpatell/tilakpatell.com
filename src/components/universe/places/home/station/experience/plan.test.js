import { describe, expect, it } from 'vitest';
import { AT, BERTH, CROSS, DOORS, HANGAR, HB, HULL, IB, LB, NB, POCKETS, RB, RDOME, ROOMS, SB, SHELLS, TURN, alcove, fromDock, roomOf, solidsOf, toDock, walkMask } from './plan';
import { BERTH as HOME } from '../home/plan';

describe('the Experience station, stood in the dock', () => {
  it('is turned half round as Home is: its mouth at the dock’s far end, his rooms behind its back wall as he put them', () => {
    expect(TURN).toBe(Math.PI);
    expect(AT).toEqual([0, 0, 0]);
    expect(toDock([0, 0, HB.z0])).toEqual([0, 0, 104]);
    for (const p of [[1, 2, 3], [-30, 0, 38.4], [12, 8, -60]]) expect(fromDock(toDock(p))).toEqual(p);
    // (his boxes: the lobby, the nave, the rotunda, the instrument room and the screen room)
    expect([LB, NB, RB, IB, SB].map((b) => [b.x0, b.x1, b.z0, b.z1, b.h])).toEqual([
      [-6, 6, 1.2, 9.2, 5],
      [-16, 16, 10.4, 42.4, 10],
      [17.2, 37.2, 28.4, 48.4, 9],
      [-31.2, -17.2, 32.4, 44.4, 6],
      [-8, 8, 43.6, 55.6, 9],
    ]);
    expect(Object.keys(SHELLS)).toEqual(['hangar', 'lobby', 'nave', 'rotunda', 'instr', 'screen']);
  });

  it('builds the bay for a ship its true size, the same bay as Home’s', () => {
    const bay = ROOMS[0];
    expect([bay.id, bay.x0, bay.z0, bay.w, bay.d, bay.h]).toEqual(['bay', -36, 0, 72, 104, 24]);
    expect([HANGAR.door.half * 2, HANGAR.door.h]).toEqual([50, 16]);
    expect(BERTH).toEqual(HOME);
  });

  it('sets six alcoves, three a side, the oldest by the lobby, each 8 m along the nave', () => {
    const a = [0, 1, 2, 3, 4, 5].map(alcove);
    expect(a.map((x) => x.side)).toEqual(['west', 'east', 'west', 'east', 'west', 'east']);
    a.forEach((x, i) => expect(x.z0).toBeCloseTo([10.4, 10.4, 18.4, 18.4, 26.4, 26.4][i], 9));
    for (const x of a) expect(x.z1 - x.z0).toBeCloseTo(8, 9);
    expect(a[5].z1).toBeLessThan(CROSS[1]);
  });

  it('joins every room through an arch on a wall both rooms’ boxes share, lower than either room', () => {
    const box = (id) => {
      const r = ROOMS.find((q) => q.id === id);
      return { x0: r.x0, x1: r.x0 + r.w, z0: r.z0, z1: r.z0 + r.d, h: r.h };
    };
    expect(ROOMS.map((r) => r.id)).toEqual(['bay', 'lobby', 'hall', 'rotunda', 'instruments', 'screen']);
    for (const d of DOORS) {
      expect(d.kind).toBe('arch');
      const [a, b] = [box(d.a), box(d.b)];
      const on = (q) => (d.axis === 'z' ? [q.x0, q.x1].some((x) => Math.abs(x - d.x) < 1e-9) : [q.z0, q.z1].some((z) => Math.abs(z - d.z) < 1e-9));
      expect(on(a) && on(b), d.id).toBe(true);
      expect(d.h, d.id).toBeLessThan(Math.min(a.h, b.h));
    }
    // (no two rooms’ boxes overlap)
    for (const p of ROOMS) for (const q of ROOMS) if (p.id < q.id) expect(p.x0 + p.w <= q.x0 + 1e-9 || q.x0 + q.w <= p.x0 + 1e-9 || p.z0 + p.d <= q.z0 + 1e-9 || q.z0 + q.d <= p.z0 + 1e-9, `${p.id} ${q.id}`).toBe(true);
  });

  it('fills the walls’ own thickness inside the rooms’ boxes, but for the doorways', () => {
    for (const p of POCKETS) expect(p.box.x1 > p.box.x0 && p.box.z1 > p.box.z0, p.room).toBe(true);
    const rotunda = POCKETS.filter((p) => p.room === 'rotunda').map((p) => p.box);
    expect(rotunda).toHaveLength(2);
    expect(rotunda.reduce((s, b) => s + (b.z1 - b.z0), 0)).toBeCloseTo(20 - 4, 9);
  });

  it('hands his blocks to the walker each in its room, and keeps the walker off the rotunda’s plinth', () => {
    const s = solidsOf([[0, 0, -66, 4], [-11, 0, 14.4, 2.55], [27.2, 0, 38.4, 1], [-24.2, 0, 38.4, 1], [0, 0, 50, 1]]);
    expect(s.map((x) => x.room)).toEqual(['bay', 'hall', 'rotunda', 'instruments', 'screen']);
    expect([roomOf('nave'), roomOf('instr'), roomOf('hangar')]).toEqual(['hall', 'instruments', 'bay']);
    expect(walkMask(RDOME.x, RDOME.z)).toBe(false);
    expect(walkMask(RDOME.x - RDOME.ring + 1, RDOME.z)).toBe(true);
    expect(walkMask(0, 20)).toBe(true);
  });

  it('meets the map with a hull round every room, open where the bay is and through its mouth', () => {
    const [room, slot] = HULL.open;
    expect([room.x1 - room.x0, room.y1 - room.y0, room.z1 - room.z0]).toEqual([72, 24, 104]);
    expect([slot.x1 - slot.x0, slot.y1 - slot.y0]).toEqual([50, 16]);
    expect(HULL.solid).toHaveLength(ROOMS.length);
  });
});
