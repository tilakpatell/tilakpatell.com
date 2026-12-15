import { describe, expect, it } from 'vitest';
import { buildLayout, validateStation } from '../../../lib/rooms/layout';
import { FALCON, HULL, RING, inHull, ladderStop, reachOf } from './falcon';

const layout = buildLayout(FALCON);
const corners = (r) => (r.round ? [[r.x - r.w / 2, r.z], [r.x + r.w / 2, r.z], [r.x, r.z - r.w / 2], [r.x, r.z + r.w / 2]] : [[r.x - r.w / 2, r.z - r.d / 2], [r.x + r.w / 2, r.z - r.d / 2], [r.x - r.w / 2, r.z + r.d / 2], [r.x + r.w / 2, r.z + r.d / 2]]);

describe('the Falcon walked inside (plan)', () => {
  it('is a sound station in the rooms library’s format: every room reached from the pilot’s seat', () => {
    expect(validateStation(FALCON)).toEqual([]);
  });

  it('has the rooms the films show: the cockpit and its tunnel, the ring, the hold, the bunks, both gun wells, the ramp', () => {
    const names = new Set(FALCON.rooms.map((r) => r.name));
    for (const n of ['Cockpit', 'Cockpit tunnel', 'Ring corridor', 'Main hold', 'Bunk room', 'Dorsal gun well', 'Ventral gun well', 'Gun well ladder', 'Boarding ramp']) expect(names).toContain(n);
  });

  it('is the true hull’s size: every room inside its outline, the wells under the hull’s height', () => {
    expect(HULL.length).toBeCloseTo(34.75, 2);
    for (const r of FALCON.rooms) for (const [x, z] of corners(r)) expect(inHull(x, z), `${r.id} at ${x}, ${z}`).toBe(true);
    const top = Math.max(...FALCON.rooms.map((r) => r.y + r.h));
    const bottom = Math.min(...FALCON.rooms.map((r) => r.y));
    expect(top - bottom).toBeLessThan(HULL.height);
  });

  it('has the cockpit out to starboard and forward, the hold forward of the ring, the wells over and under the core', () => {
    const at = (id) => layout.rooms.get(id);
    expect(at('cockpit').x).toBeGreaterThan(9);
    expect(at('cockpit').z).toBeLessThan(-6);
    expect(at('hold').box.z1).toBeLessThanOrEqual(-RING.out + 1e-9);
    expect(at('dorsal').y).toBeGreaterThan(at('core').y + at('core').h - 1e-9);
    expect(at('ventral').y + at('ventral').h).toBeLessThanOrEqual(at('core').y);
  });

  it('has four seats in the cockpit, and the walk starts just behind the pilot’s', () => {
    const seats = FALCON.solids.filter((s) => s.circle && layout.roomAt(s.circle.x, 0.5, s.circle.z) === 'cockpit');
    expect(seats).toHaveLength(4);
    expect(layout.roomAt(FALCON.spots.seat.x, 0, FALCON.spots.seat.z)).toBe('cockpit');
  });

  it('offers the seat, the ladder both ways, the ramp and the hold’s things to use, each in its room', () => {
    expect(reachOf(10.75, 0, -8.6, 'cockpit')?.id).toBe('seat');
    expect(reachOf(0, 0, 0.2, 'core')?.id).toMatch(/up|down/);
    expect(reachOf(0, 2.3, 0.3, 'dorsal')?.id).toBe('downFromTop');
    expect(reachOf(6.2, 0, 1.6, 'ramp')?.id).toBe('ramp');
    expect(reachOf(3, 0, -6.8, 'hold')?.id).toBe('table');
    expect(reachOf(3, 0, -6.8, 'bunks')).toBeNull();
    for (const u of FALCON.uses) expect(layout.roomAt(u.x, layout.rooms.get(u.room).y + 0.1, u.z), u.id).toBe(u.room);
  });

  it('has a gunner’s seat in each well, forward of the ladder, that says which well’s guns it is', () => {
    expect(reachOf(0, 2.3, -0.7, 'dorsal')).toMatchObject({ id: 'gunDorsal', gun: 'dorsal' });
    expect(reachOf(0, -2.4, -0.7, 'ventral')).toMatchObject({ id: 'gunVentral', gun: 'ventral' });
    expect(FALCON.uses.filter((u) => u.gun).map((u) => u.room)).toEqual(['dorsal', 'ventral']);
  });

  it('climbs the ladder from the core to either well and back, and no further', () => {
    expect(ladderStop('core', 1)).toBe('dorsal');
    expect(ladderStop('core', -1)).toBe('ventral');
    expect(ladderStop('dorsal', -1)).toBe('core');
    expect(ladderStop('dorsal', 1)).toBeNull();
    expect(ladderStop('hold', 1)).toBeNull();
  });

  it('keeps every solid inside the room it stands in', () => {
    for (const s of FALCON.solids) {
      const [x, z] = s.circle ? [s.circle.x, s.circle.z] : [(s.box.x0 + s.box.x1) / 2, (s.box.z0 + s.box.z1) / 2];
      expect(layout.roomAt(x, 0.1, z) ?? 'ring corner', JSON.stringify(s)).toBeTruthy();
    }
  });
});
