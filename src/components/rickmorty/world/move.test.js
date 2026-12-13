import { describe, expect, it } from 'vitest';
import { MOVE, approach, moveGroups, rateFor, steerMorty } from './move';

const DT = 1 / 60;
const run = (h, move, secs, dt = DT) => {
  for (let t = 0; t < secs - 1e-9; t += dt) h = { ...h, ...steerMorty(h, move, dt) };
  return h;
};
const still = { vx: 0, vz: 0, face: 0 };

describe('approach', () => {
  it('moves towards the target by at most rate·dt, and lands on it when that’s enough', () => {
    const v = approach(0, 0, 3, 4, 1);
    expect(v.vx).toBeCloseTo(0.6, 12);
    expect(v.vz).toBeCloseTo(0.8, 12);
    expect(approach(0, 0, 3, 4, 5)).toEqual({ vx: 3, vz: 4 });
    expect(approach(1, 1, 1, 1, 0.5)).toEqual({ vx: 1, vz: 1 });
  });
  it('never comes out faster than the faster of where it was and where it’s going', () => {
    for (const [vx, vz, tx, tz] of [[3, 0, -3, 0], [0, 7, 7, 0], [2, 2, -1, 3]]) {
      const v = approach(vx, vz, tx, tz, 0.7);
      expect(Math.hypot(v.vx, v.vz)).toBeLessThanOrEqual(Math.max(Math.hypot(vx, vz), Math.hypot(tx, tz)) + 1e-12);
    }
  });
});

describe('Morty’s feet', () => {
  it('gets to a walk in under a sixth of a second, and a run in under a third', () => {
    const walk = run(still, { x: 1, z: 0, top: 3.6 }, 0.15);
    expect(Math.hypot(walk.vx, walk.vz)).toBeCloseTo(3.6, 6);
    const full = run(still, { x: 1, z: 0, top: 7 }, 0.3);
    expect(Math.hypot(full.vx, full.vz)).toBeCloseTo(7, 6);
  });
  it('stops from a run quicker than he gets to one', () => {
    const stop = run({ vx: 7, vz: 0, face: 0 }, { x: 0, z: 0, top: 3.6 }, 7 / MOVE.decel + DT);
    expect(stop.vx).toBe(0);
    expect(MOVE.decel).toBeGreaterThan(MOVE.accel);
  });
  it('steers less in the air', () => {
    expect(rateFor({ vx: 0, vz: 0, tx: 3, tz: 0, air: true })).toBeCloseTo(MOVE.accel * MOVE.air);
    expect(rateFor({ vx: 3, vz: 0, tx: 0, tz: 0, air: true })).toBeCloseTo(MOVE.decel * MOVE.air);
    const air = run(still, { x: 1, z: 0, top: 3.6, air: true }, 0.05);
    const ground = run(still, { x: 1, z: 0, top: 3.6 }, 0.05);
    expect(air.vx).toBeLessThan(ground.vx);
  });
  it('turns on the spot for a sharp reversal: brakes, and faces the new way at once', () => {
    const h = { vx: 7, vz: 0, face: 0 };
    expect(rateFor({ vx: 7, vz: 0, tx: -7, tz: 0, air: false })).toBe(MOVE.decel);
    const n = steerMorty(h, { x: -1, z: 0, top: 7 }, DT);
    expect(Math.abs(Math.cos(n.face) - -1)).toBeLessThan(1e-9);
    expect(n.vx).toBeCloseTo(7 - MOVE.decel * DT, 9);
  });
  it('eases round a gentle turn, never past where he’s turning to', () => {
    let h = { vx: 0, vz: 0, face: 0 };
    const want = Math.PI / 2; // (x 0, z −1: his facing's −z)
    let before = Math.abs(want - h.face);
    for (let i = 0; i < 30; i++) {
      h = { ...h, ...steerMorty(h, { x: 0, z: -1, top: 3.6 }, DT) };
      const left = Math.abs(want - h.face);
      expect(left).toBeLessThanOrEqual(before + 1e-12);
      before = left;
    }
    expect(before).toBeLessThan(0.05);
  });
  it('lets go of a stick under its dead zone, and keeps his facing', () => {
    const n = steerMorty({ vx: 0.01, vz: 0, face: 1 }, { x: 0.01, z: 0, top: 3.6 }, DT);
    expect(n).toEqual({ vx: 0, vz: 0, face: 1 });
  });
  it('has its numbers on ?debug, and they take', () => {
    const [group] = moveGroups();
    const accel = group.items.find((i) => i.key === 'accel');
    const was = MOVE.accel;
    accel.set(30);
    expect(MOVE.accel).toBe(30);
    accel.set(was);
    expect(group.items.map((i) => i.key)).toEqual(['accel', 'decel', 'air', 'turn']);
  });
});
