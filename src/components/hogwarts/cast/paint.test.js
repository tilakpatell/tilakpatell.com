import { describe, expect, it } from 'vitest';
import { colours } from './paint';

// a picture two texels by two: white and red on top, green and black beneath
const pixels = Uint8Array.from([255, 255, 255, 255, 255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 0, 255]);
const at = (c, i) => [...c.slice(i * 3, i * 3 + 3)].map((v) => Math.round(v * 1000) / 1000);

describe('a far figure’s paint as a colour at each vertex', () => {
  it('reads the texel under each vertex, v down the picture', () => {
    const c = colours([0.25, 0.25, 0.75, 0.25, 0.25, 0.75, 0.75, 0.75], pixels, 2, 2);
    expect(at(c, 0)).toEqual([1, 1, 1]);
    expect(at(c, 1)).toEqual([1, 0, 0]);
    expect(at(c, 2)).toEqual([0, 1, 0]);
    expect(at(c, 3)).toEqual([0, 0, 0]);
  });
  it('gives linear light: a mid grey of the picture is a fifth, not a half', () => {
    const c = colours([0.5, 0.5], Uint8Array.from([128, 128, 128, 255]), 1, 1);
    expect(c[0]).toBeGreaterThan(0.2);
    expect(c[0]).toBeLessThan(0.23);
  });
  it('wraps a uv outside the picture and holds its far edge', () => {
    const c = colours([1.25, -0.75, 1, 1], pixels, 2, 2);
    expect(at(c, 0)).toEqual([1, 1, 1]);
    expect(at(c, 1)).toEqual([1, 1, 1]);
  });
});
