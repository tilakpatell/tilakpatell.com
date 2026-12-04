import { describe, expect, it } from 'vitest';
import { createSky } from './sky';
import { light } from '../rules/clock';

describe('the sky’s moon', () => {
  it('stays where a scene holds it while the day’s light is set over and over, and goes back to the clock’s after', () => {
    const sky = createSky();
    const clock = () => sky.uniforms.moonDir.value.toArray();
    sky.set(light(21.5));
    const own = clock();
    const held = [-0.23, 0.38, -0.9];
    sky.holdMoon(held);
    const at = clock();
    // (the arrival’s glide: the day’s light set ten times a second, and the moon never moved)
    for (let i = 0; i < 20; i++) {
      sky.set(light(21.5 + i / 600));
      expect(clock()).toEqual(at);
    }
    expect(at[0]).toBeLessThan(0);
    sky.holdMoon(null);
    sky.set(light(21.5));
    expect(clock()).toEqual(own);
    sky.dispose();
  });
});
