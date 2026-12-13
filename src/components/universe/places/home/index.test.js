import { describe, expect, it } from 'vitest';
import { buildLayout, validateStation } from '../../../../lib/rooms/layout';
import { UNIVERSES } from '../../universes';
import { createNav, route } from '../../../../lib/rooms/nav';
import { HOME_KINDS, homeInteriorOf, homeThingsOf, planOf } from '../homePlan';
import { STATIONS, stationOf } from './index';

const HOMES = UNIVERSES.filter((u) => u.kind === 'core').map((u) => u.id);

describe('the home stations, a file each', () => {
  it('has a file for each station round the sun, under its own id, and for nothing else', () => {
    expect(Object.keys(STATIONS).sort()).toEqual([...HOMES].sort());
    for (const id of HOMES) expect(STATIONS[id].id, id).toBe(id);
    expect(stationOf('starwars')).toBeNull();
    expect(stationOf('toString')).toBeNull();
  });

  it.each(HOMES)('gives %s a hall centred on the spine, of a kind the plan knows, and its things', (id) => {
    const s = STATIONS[id];
    expect([...HOME_KINDS, ...(s.kinds ?? [])]).toContain(s.hall.kind);
    // (even metres, so its walls and its middle fall on whole ones, the spine down x = 0)
    expect(s.hall.w % 2 === 0 && s.hall.d % 2 === 0, `${id}’s hall isn’t in even metres`).toBe(true);
    expect(s.hall.h).toBeGreaterThanOrEqual(5);
    expect(typeof s.things).toBe('function');
    expect(Object.isFrozen(s)).toBe(true);
  });

  it.each(HOMES)('lays %s out as a station the rooms library takes: no room over another, every room reached', (id) => {
    const plan = homeInteriorOf(id);
    expect(validateStation(plan)).toEqual([]);
    const layout = buildLayout(plan);
    // (every room of its own a kind the plan names, and every thing in a room that is there)
    for (const r of layout.rooms.values()) expect(plan.kinds, `${id} ${r.id}`).toContain(r.kind);
    const { props, panels, spots } = homeThingsOf(id, plan);
    for (const t of [...props, ...panels, ...spots]) expect(layout.rooms.has(t.room), `${id} ${t.id ?? t.piece} in ${t.room}`).toBe(true);
  });
});

describe('a station’s wings', () => {
  // a made-up station with a lounge off its hall’s east wall and a store off the lounge, laid as a real one is
  const station = {
    id: 'home',
    hall: { kind: 'atrium', w: 16, d: 16, h: 7 },
    kinds: ['lounge', 'store'],
    wings({ room, door, at }) {
      room('lounge', 'lounge', 'The lounge', at.hall.x1, at.hall.z0, 8, 8, 5);
      door('hall-lounge', 'hall', 'lounge', at.hall.x1, at.hall.z0 + 4, { axis: 'z' });
      room('store', 'store', 'The store', at.hall.x1, at.hall.z0 + 8, 8, 8, 4, { name: 'The back store' });
      door('lounge-store', 'lounge', 'store', at.hall.x1 + 4, at.hall.z0 + 8, { w: 3 });
    },
    things({ B, panel }) {
      panel('about', 'lounge', 'e', (B.lounge.z0 + B.lounge.z1) / 2, { w: 3, h: 2 });
    },
  };

  it('are laid after the spine, of the station’s own kinds, as a station the rooms library takes', () => {
    const plan = planOf(station);
    expect(validateStation(plan)).toEqual([]);
    const layout = buildLayout(plan);
    expect([...layout.rooms.keys()]).toEqual(['bay', 'lobby', 'hall', 'screen', 'lounge', 'store']);
    expect(plan.kinds).toEqual([...HOME_KINDS, 'lounge', 'store']);
    expect(layout.rooms.get('lounge').box).toEqual({ x0: 8, x1: 16, z0: -24, z1: -16 });
    expect(layout.rooms.get('store').name).toBe('The back store');
    // (a wing’s door is a person’s by default, the width it asks for where it asks; across x or along z as it says)
    expect(layout.doors.get('hall-lounge')).toMatchObject({ axis: 'z', w: 2, x: 8, z: -20 });
    expect(layout.doors.get('lounge-store')).toMatchObject({ axis: 'x', w: 3 });
  });

  it('can be walked to from the bay, and hold the station’s things', () => {
    const plan = planOf(station);
    const layout = buildLayout(plan);
    const nav = createNav(layout);
    const pad = plan.starts.rebel;
    const way = route(nav, { x: pad.x + 11, z: pad.z, room: 'bay' }, { x: 12, z: -12, room: 'store' });
    expect(way?.at(-1)).toMatchObject({ room: 'store' });
    const { panels, spots } = homeThingsOf('home', plan, station);
    const about = panels.find((p) => p.id === 'lounge-about');
    expect(about.room).toBe('lounge');
    expect(about.x).toBeLessThan(16);
    expect(about.x).toBeGreaterThan(14);
    expect(spots.find((x) => x.id === 'lounge-about')).toMatchObject({ kind: 'read', room: 'lounge' });
  });

  it('are refused where one lies over the spine', () => {
    const over = { ...station, wings: ({ room, door, at }) => (room('lounge', 'lounge', 'The lounge', at.hall.x1 - 4, at.hall.z0, 8, 8, 5), door('hall-lounge', 'hall', 'lounge', at.hall.x1 - 4, at.hall.z0 + 4, { axis: 'z' })) };
    expect(validateStation(planOf(over))).not.toEqual([]);
  });
});
