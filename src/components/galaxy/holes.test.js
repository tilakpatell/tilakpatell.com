import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { HOLES, HOLE_ROOM, holeIn, holeOf, outOf } from './holes';
import { LANDMARKS } from './landmarks';
import { SPACE_LEVELS, placesOf } from './places';
import { CEILING, EDGE } from './space';
import { SYSTEMS, arrival, hazardsOf, reachOf, systemById } from './systems';
import { HOLE_DRIVE, captured, fallAt, pullAt, startFall, wellOf } from '../universe/shared/holes';

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const seeded = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

describe('the galaxy’s black holes', () => {
  it('are the atlas’s, each hung in the system beside it, and each falls out of the other', () => {
    const marked = LANDMARKS.filter((l) => l.kind === 'blackhole').map((l) => l.id);
    expect(HOLES.map((h) => h.id).sort()).toEqual([...marked].sort());
    for (const h of HOLES) {
      const sys = systemById(h.sys);
      const mark = LANDMARKS.find((l) => l.id === h.id);
      const hole = holeIn(sys);
      expect(hole.id).toBe(h.id);
      expect(hole.name).toBe(mark.name);
      expect(holeOf(h.out).out).toBe(h.id);
      expect(mark.sys).toBe(h.sys);
      // (the system it's in is beside it on the atlas: within a grid square)
      expect(Math.hypot(sys.pos[0] - mark.pos[0], sys.pos[1] - mark.pos[1])).toBeLessThan(1);
    }
    expect(holeIn(systemById('tatooine'))).toBeNull();
    expect(holeOf('nowhere')).toBeNull();
  });

  it('pull by the universe map’s own rules at their own size', () => {
    for (const h of HOLES) {
      const { well, r, at, axis } = holeOf(h.id);
      // (the map's well, maw.js's, at its size: none of its numbers the galaxy's own)
      expect(well).toEqual(wellOf({ id: h.id, at, r, axis }));
      expect(well.far).toBe(true);
      // drawn in past its reach's edge, never harder than the map's Maw draws you short of its point of no return
      expect(pullAt(at[0] + well.reach + 1, at[1], at[2], well)).toBeNull();
      const g = pullAt(at[0] + well.capture + 1, at[1], at[2], well);
      expect(g.v[0]).toBeLessThan(0);
      expect(g.k).toBeLessThan(1);
      expect(captured(at[0] + well.capture - 1, at[1], at[2], well)).toBe(true);
      // and the fall round it ends at the edge of its own shadow
      const f = startFall([at[0] + well.capture, at[1], at[2]], undefined, well);
      expect(dist(fallAt(f, well.spiral).at, at)).toBeCloseTo(r * well.edge, 4);
    }
  });

  it('turn their disks as they’re drawn: the pull goes round the way the disk does', () => {
    for (const h of HOLES) {
      const hole = holeOf(h.id);
      const n = new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(...hole.tilt));
      expect(hole.axis[0]).toBeCloseTo(n.x, 9);
      expect(hole.axis[1]).toBeCloseTo(n.y, 9);
      expect(hole.axis[2]).toBeCloseTo(n.z, 9);
      expect(hole.well.n).toEqual(hole.axis);
    }
  });

  it('are solid as the map’s Maw is: swallowing, the drive down past the point of no return, parked at in the edge of the pull', () => {
    for (const h of HOLES) {
      const { solid, well, r } = holeOf(h.id);
      expect(solid).toMatchObject({ id: h.id, swallow: true, goal: true, hole: true });
      expect(solid.r).toBe(r * 1.5);
      expect(solid.drive).toBe(r * HOLE_DRIVE);
      expect(solid.drive).toBeGreaterThan(well.capture);
      expect(solid.reach).toBeGreaterThan(solid.drive);
      expect(solid.reach).toBeLessThan(well.reach);
      // (where the autopilot leaves you it barely has you: under a twentieth of its pull at its point of no return)
      expect(pullAt(solid.at[0] + solid.reach + 6, solid.at[1], solid.at[2], well).k).toBeLessThan(0.05);
    }
  });

  it('hang with all of their pull inside the system, under its ceiling, and clear of everything else in it', () => {
    for (const h of HOLES) {
      const sys = systemById(h.sys);
      const { at, well } = holeOf(h.id);
      expect(Math.hypot(at[0], at[2]) + well.reach).toBeLessThan(EDGE - 200);
      expect(Math.abs(at[1])).toBeLessThan(CEILING - 200);
      expect(Math.hypot(...at) - well.reach).toBeGreaterThan(reachOf(sys) * 2);
      for (const p of placesOf(sys)) expect(dist(p.at, at), p.id).toBeGreaterThan(p.reach + well.reach + HOLE_ROOM);
      for (const z of [...hazardsOf(sys), ...(SPACE_LEVELS[sys.id] ? [SPACE_LEVELS[sys.id]] : [])]) expect(dist(z.at, at)).toBeGreaterThan(z.r + well.reach + HOLE_ROOM);
      for (const p of sys.pieces) if (p.at) expect(dist(p.at, at), p.type).toBeGreaterThan(well.reach + HOLE_ROOM);
    }
  });

  it('never have you on coming out of hyperspace, from anywhere', () => {
    const rand = seeded(7);
    for (const h of HOLES) {
      const sys = systemById(h.sys);
      const { at, well } = holeOf(h.id);
      for (const from of [null, ...SYSTEMS.filter((s) => s.id !== sys.id)])
        for (let i = 0; i < 4; i++) {
          const a = arrival(sys, from, rand, 16 / 9);
          expect(dist([a.x, a.y, a.z], at), from?.id ?? 'first').toBeGreaterThan(well.reach + 40);
        }
    }
  });

  it('let a fall out of the other past their pull, facing the planet', () => {
    for (const h of HOLES) {
      const hole = holeOf(h.id);
      const o = outOf(hole);
      expect(dist([o.x, o.y, o.z], hole.at)).toBeCloseTo(hole.well.reach + 10, 6);
      expect(pullAt(o.x, o.y, o.z, hole.well)).toBeNull();
      // (its nose, ship.js's forward, on the planet)
      const l = Math.hypot(o.x, o.z);
      expect(-Math.sin(o.heading)).toBeCloseTo(-o.x / l, 9);
      expect(-Math.cos(o.heading)).toBeCloseTo(-o.z / l, 9);
      expect(l).toBeLessThan(Math.hypot(hole.at[0], hole.at[2]));
    }
  });
});
