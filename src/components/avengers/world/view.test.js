import { describe, expect, it } from 'vitest';
import { EYES, TILT, eyesOf, tilt } from './view';
import { cameraMove } from './rules';

describe('the compound through his eyes', () => {
  it('keeps the camera over his head behind him, as it was', () => {
    expect(TILT.third).toEqual([0.05, 0.9]);
    expect(tilt(false, -2)).toBe(0.05);
    expect(tilt(false, 0.4)).toBe(0.4);
    expect(tilt(false, 2)).toBe(0.9);
  });

  it('looks up as well as down through them', () => {
    expect(tilt(true, -2)).toBe(TILT.first[0]);
    expect(tilt(true, 2)).toBe(TILT.first[1]);
    // (a level look is inside both, so a change of view never jumps it)
    expect(tilt(true, EYES.level)).toBe(EYES.level);
    expect(tilt(false, EYES.level)).toBe(EYES.level);
    // up past 45° and down past it
    expect(EYES.level - TILT.first[0]).toBeGreaterThan(0.8);
    expect(EYES.level - TILT.first[1]).toBeLessThan(-0.8);
  });

  it('puts the camera at his eyes, looking the way forward goes', () => {
    const h = { x: 3, y: 2, z: -4 };
    for (const yaw of [0, 0.7, 2.4, -1.9]) {
      const e = eyesOf(h, yaw, EYES.level);
      expect(e.pos).toEqual([3, 2 + EYES.up, -4]);
      // a level look, the way W takes him (the camera sits the other side)
      const mv = cameraMove(yaw, 1, 0);
      expect(e.look[1]).toBeCloseTo(e.pos[1]);
      const d = Math.hypot(e.look[0] - e.pos[0], e.look[2] - e.pos[2]);
      expect((e.look[0] - e.pos[0]) / d).toBeCloseTo(mv.x);
      expect((e.look[2] - e.pos[2]) / d).toBeCloseTo(mv.z);
    }
  });

  it('looks down when the camera would be up over him, and up under', () => {
    const h = { x: 0, y: 0, z: 0 };
    expect(eyesOf(h, 0, 0.9).look[1]).toBeLessThan(EYES.up);
    expect(eyesOf(h, 0, -0.6).look[1]).toBeGreaterThan(EYES.up);
  });
});
