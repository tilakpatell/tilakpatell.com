import { describe, expect, it } from 'vitest';
import { AO_GAMMA, occlusion } from './finish';

describe('the hold’s baked shade', () => {
  it('gives each vertex one grey from its byte, lifted so open plate stays bright', () => {
    const c = occlusion(Uint8Array.of(255, 0, 128), 0, 3);
    expect([...c.subarray(0, 3)]).toEqual([255, 255, 255]);
    expect([...c.subarray(3, 6)]).toEqual([0, 0, 0]);
    expect(c[6]).toBe(Math.floor(255 * (128 / 255) ** AO_GAMMA));
    expect(c[6]).toBeGreaterThan(128);
    expect(c[6]).toBe(c[7]);
    expect(c[7]).toBe(c[8]);
  });

  it('reads on from where the last finish stopped, and leaves a vertex past the bake unshaded', () => {
    const ao = Uint8Array.of(10, 20, 30, 40);
    expect(occlusion(ao, 2, 2)[0]).toBe(occlusion(Uint8Array.of(30), 0, 1)[0]);
    expect([...occlusion(ao, 3, 2).subarray(3)]).toEqual([255, 255, 255]);
  });
});
