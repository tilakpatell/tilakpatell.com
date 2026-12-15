import { describe, expect, it } from 'vitest';
import { LOOSEST, MARGIN, ONE_CODE, TENTH, floorOf, judge, measure, passLine, worstOf } from './line.mjs';

const picture = (w, h, fn) => {
  const data = new Uint8Array(w * h * 3);
  for (let i = 0; i < w * h; i++) data.set(fn(i), i * 3);
  return { data, width: w, height: h, channels: 3 };
};

describe('two pictures of one frame', () => {
  it('are no distance apart when they are the same', () => {
    const a = picture(8, 4, (i) => [i, 2 * i, 255 - i]);
    expect(measure(a, a)).toMatchObject({ psnr: Infinity, off: 0, worst: 0 });
  });
  it('name the worst pixel, whichever channel it is in', () => {
    const a = picture(4, 4, () => [10, 10, 10]);
    const b = picture(4, 4, (i) => (i === 5 ? [10, 10, 90] : [11, 10, 10]));
    expect(worstOf(a, b)).toBe(80);
    const m = measure(a, b);
    expect(m.worst).toBe(80);
    expect(m.off).toBeCloseTo(1 / 16);
  });
  it('one code value everywhere is the line’s own PSNR', () => {
    const a = picture(8, 8, () => [100, 100, 100]);
    const b = picture(8, 8, () => [101, 101, 101]);
    expect(measure(a, b).psnr).toBeCloseTo(ONE_CODE, 9);
  });
  it('will not compare two sizes', () => {
    expect(() => worstOf(picture(2, 2, () => [0, 0, 0]), picture(2, 3, () => [0, 0, 0]))).toThrow(/two sizes/);
  });
});

describe('the noise floor and the line', () => {
  it('takes the worst of each number over the pairs', () => {
    expect(floorOf([{ psnr: 60, off: 0, worst: 2 }, { psnr: 44, off: 0.004, worst: 31 }, { psnr: Infinity, off: 0, worst: 0 }])).toEqual({ psnr: 44, off: 0.004, worst: 31 });
    expect(floorOf([])).toEqual({ psnr: Infinity, off: 0, worst: 0 });
  });
  it('is one code value where the reference repeats itself exactly', () => {
    expect(passLine({ psnr: Infinity, off: 0, worst: 0 })).toEqual({ psnr: ONE_CODE, off: TENTH });
  });
  it('widens by what a noisy reference measured, never past gpu-parity’s bar', () => {
    const line = passLine({ psnr: 41, off: 0.003, worst: 40 });
    expect(line.psnr).toBeCloseTo(41 - MARGIN);
    expect(line.off).toBeCloseTo(0.006);
    expect(passLine({ psnr: 20, off: 0.4, worst: 255 })).toEqual({ ...LOOSEST });
  });
  it('is never stricter than the reference is with itself', () => {
    for (const floor of [{ psnr: Infinity, off: 0 }, { psnr: 70, off: 0 }, { psnr: 49, off: 0.0002 }, { psnr: 36, off: 0.008 }]) expect(judge(floor, passLine(floor))).toBe(true);
  });
  it('fails a picture under the line on either count', () => {
    const line = passLine({ psnr: Infinity, off: 0, worst: 0 });
    expect(judge({ psnr: 50, off: 0.0005 }, line)).toBe(true);
    expect(judge({ psnr: 47, off: 0 }, line)).toBe(false);
    expect(judge({ psnr: 60, off: 0.002 }, line)).toBe(false);
  });
});
