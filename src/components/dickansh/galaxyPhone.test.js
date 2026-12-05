import { describe, expect, it } from 'vitest';
import { LIFT } from './galaxyPhone';

// How far apart two faces must be, at `z` from the eye, for a 24-bit depth
// buffer between `near` and `far` to tell them apart: one step of it.
const depthStep = (z, near, far) => (z * z * (far - near)) / (far * near * 2 ** 24);
// the phone's size on the universe's map (universe/phone.js's PHONE.scale:
// said again here, since one world doesn't reach into another's files)
const PHONE = { scale: 45 };
// the universe's camera in flight (universe/scene.js)
const NEAR = 0.08;
const FAR = 45000;

describe('the phone’s faces', () => {
  it('stand off the body by more than the depth buffer can lose, from as far as it is read', () => {
    // (600 units off, the phone is still a hand tall on the screen)
    const step = depthStep(600, NEAR, FAR);
    for (const [name, lift] of Object.entries(LIFT)) expect(lift * PHONE.scale, name).toBeGreaterThan(step * 1.25);
    expect(LIFT.screen * PHONE.scale).toBeGreaterThan(step * 2);
  });

  it('stay under the case: the screen inside its rim, the print and the flash inside the back plate', () => {
    // (the rim's lip is 0.03 of a width proud of the glass, the plate 0.03 off the back)
    expect(LIFT.screen).toBeLessThan(0.03);
    expect(LIFT.print).toBeLessThan(0.03);
    expect(LIFT.flash).toBeLessThan(0.03);
  });
});
