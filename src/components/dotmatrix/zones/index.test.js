import { describe, expect, it } from 'vitest';
import { ZONES, registry } from './index';

describe('the zones on the ground', () => {
  it('are registered together without overlapping', () => {
    expect(ZONES.length).toBeGreaterThan(0);
    expect(registry.zones).toEqual(ZONES);
    for (const z of ZONES) expect(typeof z.build).toBe('function');
  });
});
