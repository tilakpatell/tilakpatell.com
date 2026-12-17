import { describe, expect, it } from 'vitest';
import { insideRows, outsideFit } from './insides.mjs';

const plan = {
  rooms: [
    { id: 'bay', name: 'Hangar bay', x: 0, z: 14, w: 40, d: 28, y: 0, h: 14 },
    { id: 'lobby', name: 'Lift lobby', x: 0, z: -4, w: 12, d: 8, y: 0, h: 2 },
  ],
  doors: [{ id: 'bay-lobby', w: 4, h: 3 }],
};
const things = { props: [{ piece: 'case', room: 'lobby', size: 1.7 }], panels: [{ id: 'bay-sign', w: 18, h: 4.5 }] };
const where = { room: () => 'homePlan.js:68', door: () => 'homePlan.js:54', prop: () => 'experience.js:10', panel: () => 'homeWords' };

describe('insideRows', () => {
  const rows = insideRows('Experience', plan, things, where);
  const byThing = Object.fromEntries(rows.map((r) => [r.thing, r]));
  it('holds every room to the room class (a hangar bay to a hangar), its height to a ceiling', () => {
    expect(byThing['room: Hangar bay'].proposed).toBe('hangar');
    expect(byThing['room: Lift lobby'].is).toBe('room');
    expect(byThing['room: Hangar bay'].size).toEqual([40, 14, 28]);
    expect(byThing['ceiling: Lift lobby'].proposed).toBe('ceiling');
    expect(byThing['ceiling: Lift lobby'].metres).toBe(2);
  });
  it('holds every door’s height to the door class and its width apart', () => {
    expect(byThing['door: bay-lobby'].is).toBe('door');
    expect(byThing['door: bay-lobby'].metres).toBe(3);
    expect(byThing['door width: bay-lobby'].proposed).toBe('doorWidth');
  });
  it('holds a doorway its plan calls an arch to the arch classes, not to a person’s door', () => {
    const rows = insideRows('Projects', { rooms: [], doors: [{ id: 'prom-bayA', w: 8.6, h: 4.1, kind: 'arch' }] }, { props: [], panels: [] }, where);
    const t = Object.fromEntries(rows.map((r) => [r.thing, r]));
    expect(t['arch: prom-bayA'].proposed).toBe('arch');
    expect(t['arch width: prom-bayA'].proposed).toBe('archWidth');
    expect(t['door: prom-bayA']).toBeUndefined();
  });
  it('holds props and panels as furnishings, at their stated metres', () => {
    expect(byThing['prop: case (lobby)'].metres).toBe(1.7);
    expect(byThing['panel: bay-sign'].size).toEqual([18, 4.5, 0]);
  });
  it('names the station and where each was read on every row', () => {
    for (const r of rows) {
      expect(r.station).toBe('Experience');
      expect(r.where).toBeTruthy();
      expect(r.how).toBeTruthy();
    }
  });
  it('counts the same prop once a room, with how many', () => {
    const two = insideRows('X', { rooms: [], doors: [] }, { props: [things.props[0], things.props[0]], panels: [] }, where);
    expect(two).toHaveLength(1);
    expect(two[0].thing).toBe('prop: case (lobby) ×2');
  });
});

describe('outsideFit', () => {
  it('lays the rooms out to their footprint and height, against a hull', () => {
    const f = outsideFit(plan.rooms, { across: 100, along: 100, high: 30 });
    expect(f.footprint).toEqual({ x: 40, z: 36, y: 14 });
    expect(f.fits).toBe(true);
    expect(outsideFit(plan.rooms, { across: 30, along: 100, high: 30 }).fits).toBe(false);
  });
  it('refuses rooms given by their corners, not their middles', () => {
    expect(() => outsideFit([{ x0: 0, z0: 0, w: 4, d: 4, h: 3 }], { across: 9, along: 9, high: 9 })).toThrow(/middles/);
  });
  it('turns a footprint either way to fit, as a plan can stand turned in its hull', () => {
    expect(outsideFit(plan.rooms, { across: 36, along: 40, high: 14 }).fits).toBe(true);
  });
});
