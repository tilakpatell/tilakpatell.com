import { describe, expect, it } from 'vitest';
import { pack } from './astra-cover-pack.mjs';

describe('a PBR set packed for Astra’s cover', () => {
  const size = 2;
  const color = Uint8Array.from([10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120]);
  const normal = Uint8Array.from([128, 200, 255, 128, 100, 255, 90, 128, 255, 128, 128, 255]);
  it('puts the height in the colour’s alpha and gloss, 1 less roughness, beside the normal', () => {
    const p = pack({ size, color, height: Uint8Array.from([0, 85, 170, 255]), normal, roughness: Uint8Array.from([255, 204, 51, 0]) });
    expect([...p.colour]).toEqual([10, 20, 30, 0, 40, 50, 60, 85, 70, 80, 90, 170, 100, 110, 120, 255]);
    expect([...p.surface]).toEqual([128, 200, 0, 128, 100, 51, 90, 128, 204, 128, 128, 255]);
  });
  it('turns a y-down normal map over, and stands in mid-height, a flat normal and a matte gloss', () => {
    expect([...pack({ size, color, normal, directx: true }).surface].filter((_, i) => i % 3 === 1)).toEqual([55, 155, 127, 127]);
    const bare = pack({ size, color });
    expect([...bare.colour].filter((_, i) => i % 4 === 3)).toEqual([128, 128, 128, 128]);
    expect([...bare.surface].slice(0, 3)).toEqual([128, 128, 204]);
  });
});
