import { describe, expect, it } from 'vitest';
import { DAYS, SPIN_CYCLE, TILT_MOST, spinAngle, spinAxis, spinOf, spinQuat } from './spin';

const TAU = 2 * Math.PI;
const IDS = Array.from({ length: 400 }, (_, i) => `E:${i % 7},${i % 5}:${i}:${i % 3}`);
// a vector turned by a quaternion
const turn = ([x, y, z], [qx, qy, qz, qw]) => {
  const ix = qw * x + qy * z - qz * y;
  const iy = qw * y + qz * x - qx * z;
  const iz = qw * z + qx * y - qy * x;
  const iw = -qx * x - qy * y - qz * z;
  return [ix * qw + iw * -qx + iy * -qz - iz * -qy, iy * qw + iw * -qy + iz * -qx - ix * -qz, iz * qw + iw * -qz + ix * -qy - iy * -qx];
};
const close = (a, b, eps = 1e-9) => a.every((v, i) => Math.abs(v - b[i]) < eps);

describe('a world’s spin', () => {
  it('is the same for the same id, and differs between ids', () => {
    expect(spinOf('marvel')).toEqual(spinOf('marvel'));
    const days = new Set(IDS.map((id) => spinOf(id).turns));
    const tilts = new Set(IDS.map((id) => spinOf(id).tilt.toFixed(4)));
    expect(days.size).toBeGreaterThan(40);
    expect(tilts.size).toBeGreaterThan(300);
    // (ids one character apart are not neighbours)
    expect(spinOf('E:1,0:0:1').phase).not.toBeCloseTo(spinOf('E:1,0:0:2').phase, 3);
  });

  it('turns every world: whole turns a cycle, a day inside its kind’s range', () => {
    for (const kind of Object.keys(DAYS)) {
      for (const id of IDS) {
        const s = spinOf(id, { kind });
        expect(Number.isInteger(s.turns)).toBe(true);
        expect(s.turns).not.toBe(0);
        const day = SPIN_CYCLE / Math.abs(s.turns);
        expect(day).toBeGreaterThan(DAYS[kind][0] * 0.98);
        expect(day).toBeLessThan(DAYS[kind][1] * 1.02);
        expect(s.tilt).toBeGreaterThanOrEqual(0);
        expect(s.tilt).toBeLessThanOrEqual(TILT_MOST);
      }
    }
  });

  it('gives a giant a shorter day than a moon, a few worlds a backward turn, most little lean', () => {
    const mean = (kind) => IDS.reduce((a, id) => a + SPIN_CYCLE / Math.abs(spinOf(id, { kind }).turns), 0) / IDS.length;
    expect(mean('gas')).toBeLessThan(mean('planet'));
    expect(mean('planet')).toBeLessThan(mean('moon'));
    const back = IDS.filter((id) => spinOf(id).turns < 0).length;
    expect(back).toBeGreaterThan(IDS.length / 20);
    expect(back).toBeLessThan(IDS.length / 4);
    const upright = IDS.filter((id) => spinOf(id).tilt < TILT_MOST / 2).length;
    expect(upright).toBeGreaterThan(IDS.length / 2);
  });

  it('keeps what it is given', () => {
    const s = spinOf('x', { day: 128, tilt: 0, retro: false });
    expect(s.turns).toBe(512);
    expect(s.tilt).toBe(0);
    expect(spinOf('x', { retro: true }).turns).toBeLessThan(0);
  });

  it('meets its own start at the cycle’s end, and keeps its precision far along the clock', () => {
    const s = spinOf('gaming');
    expect(spinAngle(s, SPIN_CYCLE)).toBeCloseTo(spinAngle(s, 0), 12);
    // (today’s clock is about 1.8 × 10^9 s: one second on is still one second’s turn)
    const t = 1_796_000_000;
    const step = spinAngle(s, t + 1) - spinAngle(s, t);
    const want = (TAU * s.turns) / SPIN_CYCLE;
    expect(Math.abs((((step - want) % TAU) + TAU + Math.PI) % TAU - Math.PI)).toBeLessThan(1e-6);
  });

  it('leans its axis by its tilt from the normal, whichever way the normal points', () => {
    for (const normal of [[0, 1, 0], [0, -1, 0], [1, 0, 0], [0.6, 0, 0.8], [0.48, 0.6, 0.64]]) {
      for (const id of IDS.slice(0, 40)) {
        const s = spinOf(id);
        const a = spinAxis(s, normal);
        expect(Math.hypot(...a)).toBeCloseTo(1, 9);
        expect(a[0] * normal[0] + a[1] * normal[1] + a[2] * normal[2]).toBeCloseTo(Math.cos(s.tilt), 9);
      }
    }
    expect(close(spinAxis(spinOf('x', { tilt: 0 }), [0, 1, 0]), [0, 1, 0])).toBe(true);
  });

  it('as a quaternion: +y lands on the axis, and the turn is about it', () => {
    for (const id of IDS.slice(0, 40)) {
      const s = spinOf(id);
      const axis = spinAxis(s, [0, 1, 0]);
      const q0 = spinQuat(s, 0, [0, 1, 0], []);
      expect(Math.hypot(...q0)).toBeCloseTo(1, 9);
      expect(close(turn([0, 1, 0], q0), axis)).toBe(true);
      const q1 = spinQuat(s, 1.3, [0, 1, 0], []);
      // (the pole stays put, a point on the equator goes 1.3 radians round)
      expect(close(turn([0, 1, 0], q1), axis)).toBe(true);
      const a = turn([1, 0, 0], q0);
      const b = turn([1, 0, 0], q1);
      expect(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]).toBeCloseTo(Math.cos(1.3), 9);
    }
    // straight down is half a turn, never a NaN
    const down = spinQuat(spinOf('x', { tilt: 0 }), 0.4, [0, -1, 0], []);
    expect(down.every(Number.isFinite)).toBe(true);
    expect(close(turn([0, 1, 0], down), [0, -1, 0])).toBe(true);
  });

  it('writes into the array it is handed, so a frame makes none', () => {
    const out = [0, 0, 0, 1];
    expect(spinQuat(spinOf('x'), 0.2, [0, 1, 0], out)).toBe(out);
  });
});
