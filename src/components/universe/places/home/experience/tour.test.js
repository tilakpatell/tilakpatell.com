import { describe, expect, it } from 'vitest';
import experience, { ROLES, museum } from '../experience';
import { MU, NB, ROOMS, toDock } from '../station/experience/plan';
import { DOCENT, WATCH, shownTo, startTour, stepTour, tourOf, yawTo } from './tour';

// (the nave in the dock’s frame: his box turned half round)
const [hx0, , hz0] = toDock([NB.x1, 0, NB.z1]);
const [hx1, , hz1] = toDock([NB.x0, 0, NB.z0]);
const H = { x0: hx0, x1: hx1, z0: hz0, z1: hz1 };
const M = museum();
const DT = 1 / 30;

describe('the hall of roles’ plan', () => {
  it('is his nave, 32 by 32 m under 10, with the rotunda and the instrument room off its crossing', () => {
    expect(experience.hall).toMatchObject({ kind: 'gallery', w: 32, d: 32, h: 10 });
    expect(ROOMS.map((r) => r.id)).toEqual(['bay', 'lobby', 'hall', 'rotunda', 'instruments', 'screen']);
  });

  it('gives each role an alcove, his west and east in turn, the oldest by the lobby', () => {
    expect(M.alcoves).toHaveLength(ROLES);
    M.alcoves.forEach((a, i) => {
      // (his west is the dock’s +x: the station is turned half round)
      expect(a.sx).toBe(i % 2 ? -1 : 1);
      if (i >= 2) expect(a.zc).toBeLessThan(M.alcoves[i - 2].zc);
      // (its dais in the aisle, clear of the colonnade and the wall)
      expect(Math.abs(a.x) - MU.daisR).toBeGreaterThan(MU.col + MU.colR);
      expect(Math.abs(a.x) + MU.daisR).toBeLessThan(H.x1 - 1.3);
    });
    expect(M.crossing.z0).toBeCloseTo(H.z0, 6);
    expect(M.crossing.z1 - M.crossing.z0).toBeCloseTo(8, 6);
  });
});

describe('the docent’s round', () => {
  const stops = tourOf(M);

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
      expect(Math.abs(s.x)).toBeLessThan(MU.col - MU.colR - 0.5);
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
