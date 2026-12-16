import { describe, expect, it } from 'vitest';
import { RUSH_GLSL, SHIP_EDGE, rushUniforms, shipStill } from './rush';

describe('the rush holds the ship still', () => {
  it('takes none of the rush on the hull, all of it past its disc, and eases between', () => {
    expect(shipStill(0)).toBe(0);
    expect(shipStill(SHIP_EDGE[0])).toBe(0);
    expect(shipStill(SHIP_EDGE[1])).toBe(1);
    expect(shipStill(3)).toBe(1);
    const mid = shipStill((SHIP_EDGE[0] + SHIP_EDGE[1]) / 2);
    expect(mid).toBeCloseTo(0.5, 6);
  });
  it('is the shader’s: the smear scaled by it, and no read of it taken off the hull', () => {
    expect(RUSH_GLSL).toContain('uniform vec3 uShip;');
    expect(RUSH_GLSL).toContain('* shipStill(uv);');
    expect(RUSH_GLSL).toContain('* shipStill(at);');
    expect(RUSH_GLSL).toContain(`smoothstep(${SHIP_EDGE[0]}, ${SHIP_EDGE[1]}, d)`);
    // (no ship, no disc: the rush as it was)
    expect(rushUniforms().uShip.value.z).toBe(0);
  });
});
