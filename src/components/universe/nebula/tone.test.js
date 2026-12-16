import { describe, expect, it } from 'vitest';
import { NATURAL } from './tone';
import { CLOUD_FRAG } from './shaders';

describe("the nebulae's look as the eye takes it", () => {
  it('keeps a share of the gas’s light and colour, never more than it had, never none', () => {
    expect(NATURAL).toEqual({ light: 0.55, sat: 0.6 });
    for (const v of Object.values(NATURAL)) {
      expect(v).toBeGreaterThan(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('lays it over every cloud the frame shows: the painting alone, and the march mixed with it', () => {
    expect(CLOUD_FRAG).toContain('vec4 nebNatural(vec4 c)');
    expect(CLOUD_FRAG).toContain('gl_FragColor = nebNatural(painted);');
    expect(CLOUD_FRAG).toContain('gl_FragColor = nebNatural(mix(marched, painted, far));');
    // (once: a slot's own march is read back into the mix, never toned twice)
    expect(CLOUD_FRAG.match(/= nebNatural\(/g)).toHaveLength(2);
  });
});
