import { describe, expect, it } from 'vitest';
import { GRADE, createArrivalGrade } from './grade';

function fakes() {
  const calls = [];
  const grounds = { grade: (g) => calls.push(g) };
  const house = { uniforms: { uLookBounce: { value: { x: 1.5, y: 0.5, z: 0.6 } } } };
  return { calls, grounds, house };
}

describe('the arrival night grade', () => {
  it('puts the mood on once as the ride begins, and takes it all off once it is over', () => {
    const { calls, grounds, house } = fakes();
    const grade = createArrivalGrade({ grounds, house });
    expect(grade.active).toBe(false);
    grade.on();
    grade.on();
    expect(calls).toEqual([{ tint: GRADE.tint, moonlit: GRADE.moonlit, exposure: GRADE.exposure }]);
    expect(house.uniforms.uLookBounce.value.y).toBeCloseTo(0.5 * GRADE.bounce);
    grade.off();
    grade.off();
    expect(calls).toEqual([{ tint: GRADE.tint, moonlit: GRADE.moonlit, exposure: GRADE.exposure }, {}]);
    expect(house.uniforms.uLookBounce.value.y).toBe(0.5);
    expect(grade.active).toBe(false);
  });

  it('off before on changes nothing', () => {
    const { calls, grounds, house } = fakes();
    createArrivalGrade({ grounds, house }).off();
    expect(calls).toEqual([]);
    expect(house.uniforms.uLookBounce.value.y).toBe(0.5);
  });

  it('leans the shade off violet toward warm, and keeps the night a night', () => {
    const [r, g, b] = GRADE.tint;
    expect(r).toBeGreaterThan(b);
    expect(g).toBeGreaterThan(b);
    expect(GRADE.moonlit).toBeGreaterThan(0.2);
    expect(GRADE.moonlit).toBeLessThan(1);
    expect(GRADE.exposure).toBeLessThanOrEqual(1);
  });

  it('works without a house or a grounds (a test world)', () => {
    const grade = createArrivalGrade();
    expect(() => {
      grade.on();
      grade.off();
    }).not.toThrow();
  });
});
