import { describe, expect, it } from 'vitest';
import { homeInteriorOf, homeThingsOf } from '../../homePlan';
import experience, { MUSEUM, ROLES, museumOf } from '../experience';
import { DOCENT, WATCH, shownTo, startTour, stepTour, tourOf, yawTo } from './tour';

const plan = homeInteriorOf('experience');
const boxOf = (id) => {
  const r = plan.rooms.find((x) => x.id === id);
  return { x0: r.x - r.w / 2, x1: r.x + r.w / 2, z0: r.z - r.d / 2, z1: r.z + r.d / 2, h: r.h };
};
const M = museumOf({ hall: boxOf('hall'), rotunda: boxOf('rotunda'), instruments: boxOf('instruments') });
const DT = 1 / 30;

describe('the hall of roles’ plan', () => {
  it('is a hall at least twice the old floor (14 by 32 m), no longer than it was, with two wings', () => {
    const { w, d } = experience.hall;
    expect(w * d).toBeGreaterThanOrEqual(2 * 14 * 32);
    expect(d).toBeLessThanOrEqual(32);
    expect(plan.rooms.map((r) => r.id)).toEqual(['bay', 'lobby', 'hall', 'screen', 'rotunda', 'instruments']);
  });

  it('gives each role an alcove, left and right in turn, the oldest by the lobby', () => {
    expect(M.alcoves).toHaveLength(ROLES);
    const H = boxOf('hall');
    M.alcoves.forEach((a, i) => {
      expect(a.slot).toBe(`role${i}`);
      expect(a.sx).toBe(i % 2 ? 1 : -1);
      if (i >= 2) expect(a.zc).toBeLessThan(M.alcoves[i - 2].zc);
      // (its dais in the aisle, clear of the colonnade, the wall and the partitions either side)
      expect(Math.abs(a.x) - a.r).toBeGreaterThan(MUSEUM.aisle + MUSEUM.column);
      expect(Math.abs(a.x) + a.r).toBeLessThan(H.x1 - 1.3);
      expect(a.r).toBeLessThan(MUSEUM.bay / 2 - MUSEUM.wall);
    });
  });

  it('keeps the way from the lobby’s door to the screen’s straight and clear', () => {
    const { solids, props } = homeThingsOf('experience', plan);
    for (const s of solids.filter((x) => x.room === 'hall')) {
      const near = s.box ? Math.min(Math.abs(s.box.x0), Math.abs(s.box.x1)) * (s.box.x0 < 0 && s.box.x1 > 0 ? 0 : 1) : Math.abs(s.circle.x) - s.circle.r;
      expect(near).toBeGreaterThan(4);
    }
    for (const p of props.filter((x) => x.room === 'hall')) expect(Math.abs(p.x)).toBeGreaterThan(5);
  });

  it('stands the rotunda’s columns clear of its doorway', () => {
    const R = boxOf('rotunda');
    for (const c of M.rotunda.columns) if (c.x < R.x0 + 3) expect(Math.abs(c.z - M.rotunda.z)).toBeGreaterThan(2);
  });
});

describe('the docent’s round', () => {
  const stops = tourOf(M);
  const H = boxOf('hall');

  it('stops before each alcove in turn, oldest first, facing its diorama, then the crossing', () => {
    expect(stops).toHaveLength(ROLES + 1);
    M.alcoves.forEach((a, i) => {
      expect(Math.sign(stops[i].x)).toBe(a.sx);
      expect([stops[i].fx, stops[i].fz]).toEqual([a.x, a.z]);
    });
  });

  it('goes the whole round and comes back to the first, keeping to the nave and never hurrying', () => {
    const s = startTour(stops);
    const seen = new Set([0]);
    let laps = 0;
    for (let n = 0; n < 60 * 240 && laps < 1; n++) {
      const before = { x: s.x, z: s.z, i: s.i };
      stepTour(s, DT, stops);
      expect(Math.hypot(s.x - before.x, s.z - before.z)).toBeLessThanOrEqual(DOCENT.speed * DT + 1e-9);
      expect(Math.abs(s.x)).toBeLessThan(MUSEUM.aisle - MUSEUM.column - 0.5);
      expect(s.z).toBeGreaterThan(H.z0 + 1);
      expect(s.z).toBeLessThan(H.z1 - 1);
      if (s.phase === 'wait') seen.add(s.i);
      if (before.i === stops.length - 1 && s.i === 0) laps++;
    }
    expect(laps).toBe(1);
    expect(seen.size).toBe(stops.length);
  });

  it('faces what it shows while it waits', () => {
    const s = startTour(stops);
    for (let n = 0; n < 60; n++) stepTour(s, DT, stops);
    expect(s.phase).toBe('wait');
    expect(s.yaw).toBeCloseTo(yawTo(stops[0].fx - s.x, stops[0].fz - s.z), 5);
  });

  it('stops and turns to you when you come near, and goes on when you leave', () => {
    const s = startTour(stops);
    for (let n = 0; n < 30 * 9; n++) stepTour(s, DT, stops);
    expect(s.phase).toBe('go');
    const me = { x: s.x + 1.5, z: s.z + 0.5 };
    const at = { x: s.x, z: s.z };
    for (let n = 0; n < 90; n++) stepTour(s, DT, stops, me);
    expect(s.phase).toBe('greet');
    expect([s.x, s.z]).toEqual([at.x, at.z]);
    expect(s.yaw).toBeCloseTo(yawTo(me.x - s.x, me.z - s.z), 3);
    for (let n = 0; n < 60; n++) stepTour(s, DT, stops, { x: 0, z: H.z1 - 1 });
    expect(Math.hypot(s.x - at.x, s.z - at.z)).toBeGreaterThan(0.5);
  });

  it('never rolls up to you: you standing on its way, it waits', () => {
    const s = startTour(stops);
    const me = { x: (stops[0].x + stops[1].x) / 2, z: (stops[0].z + stops[1].z) / 2 };
    for (let n = 0; n < 30 * 40; n++) {
      stepTour(s, DT, stops, me);
      expect(Math.hypot(me.x - s.x, me.z - s.z)).toBeGreaterThan(DOCENT.clear);
    }
  });

  it('says which alcove it is showing you: at its stop, you in the hall and within sight of it', () => {
    const s = startTour(stops);
    const near = { x: s.x + 3.5, z: s.z, room: 'hall' };
    expect(shownTo(s, stops, near)).toBe(0);
    // (not you: too far off, in another room, or nobody walking)
    expect(shownTo(s, stops, { x: s.x + WATCH + 0.5, z: s.z, room: 'hall' })).toBe(-1);
    expect(shownTo(s, stops, { ...near, room: 'rotunda' })).toBe(-1);
    expect(shownTo(s, stops, null)).toBe(-1);
    // (close enough that it turns to you, at its stop: still shown)
    for (let n = 0; n < 30; n++) stepTour(s, DT, stops, { x: s.x + 1.5, z: s.z, room: 'hall' });
    expect(s.phase).toBe('greet');
    expect(shownTo(s, stops, { x: s.x + 1.5, z: s.z, room: 'hall' })).toBe(0);
    // (on its way between two: nothing)
    const t = startTour(stops);
    for (let n = 0; n < 30 * 9; n++) stepTour(t, DT, stops);
    expect(t.phase).toBe('go');
    expect(shownTo(t, stops, { x: t.x + 3, z: t.z, room: 'hall' })).toBe(-1);
  });

  it('shows you three alcoves in a few minutes if you walk along a few steps behind it', () => {
    const s = startTour(stops);
    const shown = new Set();
    let secs = 0;
    for (; secs < 240 && shown.size < 3; secs += DT) {
      // (you keep 4 m off, on the spine’s side of it)
      const me = { x: s.x - Math.sign(s.x || 1) * 4, z: s.z, room: 'hall' };
      stepTour(s, DT, stops, me);
      const i = shownTo(s, stops, me);
      if (i >= 0) shown.add(i);
    }
    expect(shown.size).toBe(3);
    expect(secs).toBeLessThan(120);
  });
});
