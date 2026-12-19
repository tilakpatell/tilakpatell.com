import { describe, expect, it } from 'vitest';
import { eye, held, joints, played, shake, strides, verdict } from './character.mjs';

const Q = [0, 0, 0, 1];
const turned = (deg) => [0, Math.sin((deg * Math.PI) / 360), 0, Math.cos((deg * Math.PI) / 360)];
const frame = (t, { x = 0, v = 0, planted = true, soleAt = [0, 0, 0], sole = 0, bones = { Hips: Q }, pre = {}, weights = { walk: 1 }, rate = 1, call = null, one = null, cam = [0, 2, -3], ground = 0 } = {}) => ({
  t,
  body: { at: [x, 0, 0], velocity: [v, 0, 0], grounded: true },
  gait: { rate, call },
  figure: { bones, pre, weights, one, soles: { left: { at: soleAt, planted, sole }, right: { at: soleAt, planted, sole } } },
  camera: { at: cam, ground },
});

describe('the character’s proof', () => {
  it('measures a planted foot’s slip and sole', () => {
    const fr = [frame(0, { soleAt: [0, 0, 0] }), frame(16, { soleAt: [0.01, 0, 0], sole: 0.004 }), frame(33, { planted: false, soleAt: [1, 0, 0] })];
    expect(held(fr)).toEqual({ slipCm: 1, soleCm: 0.4, plants: 2 });
  });

  it('measures the drawn stride against the speed at each steady pace', () => {
    const clips = { walk: { speed: 1.4 }, run: { speed: 3.5 } };
    const s = strides([frame(0, { v: 1.4, rate: 1 }), frame(16, { v: 3.4, weights: { run: 1 }, rate: 0.9 })], clips);
    expect(s.walk.mostErr).toBe(0);
    expect(s.run.mostErr).toBeCloseTo(0.0735, 3);
    expect(s.sprint).toBeNull();
  });

  it('tells a joint’s own turn from what the holding adds', () => {
    const fr = [frame(0, { bones: { LeftLeg: Q }, pre: { LeftLeg: Q } }), frame(16, { bones: { LeftLeg: turned(20) }, pre: { LeftLeg: turned(15) } })];
    const j = joints(fr);
    expect(j.mostDeg).toBe(20);
    expect(j.addedDeg).toBe(5);
  });

  it('finds the eye under the ground, the one-shots, and a jolt', () => {
    expect(eye([frame(0, { cam: [0, 0.2, 0] }), frame(16, { cam: [0, -0.1, 0] })])).toEqual({ leastM: -0.1, under: 1 });
    expect(played([frame(0, { call: 'turnLeft', one: 'turnLeft' }), frame(16, { one: 'turnLeft' })])).toEqual({ calls: ['turnLeft at 0 ms'], ones: ['turnLeft at 0 ms'] });
    expect(shake([frame(0), frame(16, { cam: [0, 2.05, -3] }), frame(33)]).mostCm).toBeCloseTo(10, 6);
  });

  it('says the breaks', () => {
    const v = verdict({ held: { slipCm: 3, soleCm: 0.2 }, strides: { walk: { mostErr: 0.05 } }, joints: { addedDeg: 2 }, eye: { under: 0 } });
    expect(v).toEqual(['a planted foot slipped 3 cm', "the walk's stride 5% off"]);
  });
});
