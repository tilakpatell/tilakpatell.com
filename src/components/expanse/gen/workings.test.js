import { describe, expect, it } from 'vitest';
import { PRINTED } from './fixtures/fingerprint';
import { MOON_PARK } from './moonLanes';
import { UNIVERSE } from './seed';
import { makeSector } from './sector';
import { addBodies } from './systems';
import { WORKINGS, workingsOf } from './workings';

const moons = PRINTED.flatMap(([sx, sz]) => addBodies(makeSector(UNIVERSE, sx, sz)).systems.flatMap((s) => s.planets.flatMap((p) => p.moonList)));
const mined = moons.filter((m) => m.mined);
const len = (v) => Math.hypot(v[0], v[1], v[2]);

describe('a mined-out moon’s workings', () => {
  it('are a mined moon’s alone, the same every time, from a stream of their own', () => {
    expect(mined.length).toBeGreaterThan(50);
    expect(workingsOf(moons.find((m) => !m.mined))).toBeNull();
    expect(workingsOf(null)).toBeNull();
    const m = mined[0];
    expect(workingsOf(m)).toEqual(workingsOf({ ...m }));
    expect(workingsOf(m)).not.toEqual(workingsOf(mined[1]));
    // (the moon's own fields are read, never drawn from: only its seed)
    expect(workingsOf({ mined: true, seed: m.seed })).toEqual(workingsOf(m));
  });
  it('stand their rigs on the skin, in camps, a few to each', () => {
    for (const m of mined) {
      const w = workingsOf(m);
      expect(w.camps.length).toBeGreaterThanOrEqual(WORKINGS.camps[0]);
      expect(w.camps.length).toBeLessThanOrEqual(WORKINGS.camps[1]);
      expect(w.rigs.length).toBeGreaterThanOrEqual(w.camps.length * WORKINGS.rigs[0]);
      expect(w.rigs.length).toBeLessThanOrEqual(w.camps.length * WORKINGS.rigs[1]);
      for (const r of w.rigs) {
        expect(len(r.up)).toBeCloseTo(1, 9);
        expect(r.tall).toBeGreaterThanOrEqual(WORKINGS.tall[0]);
        expect(r.tall).toBeLessThanOrEqual(WORKINGS.tall[1]);
        // (within its camp's spread, and off its middle)
        const c = w.camps[r.camp];
        const near = Math.acos(Math.min(1, c.up[0] * r.up[0] + c.up[1] * r.up[1] + c.up[2] * r.up[2]));
        expect(near).toBeLessThanOrEqual(WORKINGS.spread + 1e-9);
        expect(near).toBeGreaterThan(WORKINGS.spread * 0.5);
        expect(['tower', 'derrick']).toContain(r.kind);
        // (and clear of every other rig of its camp: further apart than the widest pad, 0.45 of the tallest rig)
        for (const o of w.rigs) if (o !== r && o.camp === r.camp) expect(Math.acos(Math.min(1, o.up[0] * r.up[0] + o.up[1] * r.up[1] + o.up[2] * r.up[2]))).toBeGreaterThan(0.45 * WORKINGS.tall[1]);
      }
    }
  });
  it('cut a pit at each camp’s middle, with its tanks between the pit and the rigs', () => {
    const dot = (a, b) => Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
    let towers = 0;
    let derricks = 0;
    for (const m of mined) {
      const w = workingsOf(m);
      for (const c of w.camps) {
        expect(c.pit).toBeGreaterThanOrEqual(WORKINGS.pit[0]);
        expect(c.pit).toBeLessThanOrEqual(WORKINGS.pit[1]);
        expect(c.tanks.length).toBeGreaterThanOrEqual(WORKINGS.tanks[0]);
        expect(c.tanks.length).toBeLessThanOrEqual(WORKINGS.tanks[1]);
        for (const t of c.tanks) {
          expect(len(t.up)).toBeCloseTo(1, 9);
          // (clear of the pit's rim, and inside the nearest a rig stands)
          expect(dot(t.up, c.up) - t.size).toBeGreaterThan(c.pit);
          expect(dot(t.up, c.up)).toBeLessThan(0.7 * WORKINGS.spread);
        }
      }
      towers += w.rigs.filter((r) => r.kind === 'tower').length;
      derricks += w.rigs.filter((r) => r.kind === 'derrick').length;
    }
    expect(derricks / (towers + derricks)).toBeGreaterThan(0.4);
    expect(derricks / (towers + derricks)).toBeLessThan(0.6);
  });
  it('keep the tailings and the hulks in a thin ring clear of the skin and inside the moon’s park', () => {
    let lamps = 0;
    let rigs = 0;
    for (const m of mined) {
      const w = workingsOf(m);
      expect(len(w.ring.axis)).toBeCloseTo(1, 9);
      expect(w.ring.inner).toBeGreaterThan(1 + WORKINGS.tall[1]);
      expect(w.ring.outer).toBeLessThan(MOON_PARK.reach - 0.2);
      expect(w.tailings.length).toBeGreaterThanOrEqual(WORKINGS.tailings[0]);
      expect(w.tailings.length).toBeLessThanOrEqual(WORKINGS.tailings[1]);
      expect(w.hulks.length).toBeLessThanOrEqual(WORKINGS.hulks[1]);
      for (const p of [...w.tailings, ...w.hulks]) {
        const up = p.at[0] * w.ring.axis[0] + p.at[1] * w.ring.axis[1] + p.at[2] * w.ring.axis[2];
        expect(Math.abs(up)).toBeLessThanOrEqual(WORKINGS.ring.thick + 1e-9);
        const out = Math.sqrt(len(p.at) ** 2 - up ** 2);
        expect(out).toBeGreaterThanOrEqual(w.ring.inner - 1e-9);
        expect(out).toBeLessThanOrEqual(w.ring.outer + 1e-9);
      }
      rigs += w.rigs.length;
      lamps += w.rigs.filter((r) => r.lamp).length;
    }
    // (most lamps still burn, not all)
    expect(lamps / rigs).toBeGreaterThan(0.45);
    expect(lamps / rigs).toBeLessThan(0.75);
  });
});
