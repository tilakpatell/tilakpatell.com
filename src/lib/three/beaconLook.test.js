import { describe, expect, it } from 'vitest';
import { BEACON, BEACON_GLSL } from './beaconLook';

describe('a beacon, and the one picked throbbing', () => {
  it('keeps the Star Wars galaxy’s numbers (galaxy/sky.js’s beacons, as they were drawn before they were shared)', () => {
    expect(BEACON.pulse).toEqual({ least: 0.45, swing: 0.2, rate: 6 });
    expect(BEACON.spikes).toEqual([0.5, 0.8]);
    expect(BEACON.core).toEqual([1.6, 1.4]);
  });

  it('writes them into its GLSL as floats, in the sums the galaxy drew', () => {
    for (const sum of [
      'float beaconPulse(float focus, float t, float live)',
      '1.0 + focus * (0.45 + 0.2 * sin(t * 6.0) * live)',
      'vec3 beaconLight(vec2 q, vec3 color, float focus)',
      'smoothstep(0.2, 0.05, r)',
      'exp(-r * 5.5) * 0.9',
      '(exp(-abs(q.x) * 30.0) + exp(-abs(q.y) * 30.0)) * (1.0 - r) * (0.5 + focus * 0.8)',
      'vec3(1.6 + focus * 1.4) * core',
      'smoothstep(1.0, 0.75, r)',
    ])
      expect(BEACON_GLSL).toContain(sum);
    // (an int where a float is meant fails to link on a strict driver)
    expect(BEACON_GLSL).not.toMatch(/[^.\d]\d+\s*\*\s*[a-z]|sin\(t \* \d+\)/);
  });
});
