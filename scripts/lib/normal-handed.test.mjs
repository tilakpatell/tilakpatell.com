import { describe, expect, it } from 'vitest';
import { flipGreen, handedness } from './normal-handed.mjs';

// a normal map of bumps, written with green up the picture (OpenGL's, glTF's)
function bumps(width) {
  const h = (r, c) => Math.sin(r / 5) * Math.cos(c / 7) * 3 + Math.sin((r + c) / 3);
  const rgb = new Uint8Array(width * width * 3);
  for (let r = 0; r < width; r++) {
    for (let c = 0; c < width; c++) {
      const hx = (h(r, c + 1) - h(r, c - 1)) / 2; // slope to the right
      const hUp = (h(r - 1, c) - h(r + 1, c)) / 2; // slope up the picture
      const len = Math.hypot(hx, hUp, 1);
      const i = (r * width + c) * 3;
      rgb[i] = Math.round((-hx / len + 1) * 127.5);
      rgb[i + 1] = Math.round((-hUp / len + 1) * 127.5);
      rgb[i + 2] = Math.round((1 / len + 1) * 127.5);
    }
  }
  return rgb;
}

describe('handedness', () => {
  it('reads a map written green up as up', () => {
    const got = handedness(bumps(64), 64);
    expect(got.green).toBe('up');
    expect(got.gl).toBeLessThan(got.dx);
  });

  it('reads the same map with its green turned round as down', () => {
    expect(handedness(flipGreen(bumps(64)), 64).green).toBe('down');
  });

  it('says nothing of a flat map', () => {
    const flat = new Uint8Array(32 * 32 * 3).fill(128);
    for (let i = 2; i < flat.length; i += 3) flat[i] = 255;
    expect(handedness(flat, 32)).toMatchObject({ green: null, squares: 0 });
  });
});

describe('flipGreen', () => {
  it('turns only the green round', () => {
    expect([...flipGreen(new Uint8Array([10, 20, 30, 40, 250, 60]))]).toEqual([10, 235, 30, 40, 5, 60]);
  });
});
