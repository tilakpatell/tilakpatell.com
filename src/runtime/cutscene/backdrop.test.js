import { describe, expect, it } from 'vitest';
import { cover, coverFov, yuvToRgb } from './backdrop';

// a pixel's three bytes through the shader's sums: ((yuv − offset) × scale), then the rows
const toRgb = ({ rows, offset, scale }, [y, u, v]) => {
  const c = [y, u, v].map((b, i) => (b / 255 - offset[i]) * scale[i]);
  return rows.map((r) => r[0] * c[0] + r[1] * c[1] + r[2] * c[2]);
};
const near = (a, b, digits = 3) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], digits));

// BT.709 in limited range, the other way: what ffmpeg writes for an sRGB pixel
const encode709 = ([r, g, b]) => {
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return [16 + 219 * y, 128 + 224 * ((b - y) / 1.8556), 128 + 224 * ((r - y) / 1.5748)];
};

describe('the backdrop’s colour', () => {
  it('reads a frame that names no matrix as BT.709 in limited range', () => {
    const m = yuvToRgb({});
    near(toRgb(m, [16, 128, 128]), [0, 0, 0]);
    near(toRgb(m, [235, 128, 128]), [1, 1, 1]);
    for (const rgb of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.8, 0.55, 0.3], [0.2, 0.3, 0.45]]) near(toRgb(m, encode709(rgb)), rgb);
    expect(yuvToRgb(null)).toEqual(m);
  });

  it('reads BT.601 and full range where the frame says so', () => {
    const m = yuvToRgb({ matrix: 'smpte170m', fullRange: true });
    near(toRgb(m, [255, 128, 128]), [1, 1, 1]);
    near(toRgb(m, [0, 128, 128]), [0, 0, 0]);
    // red in BT.601: y 0.299, cb −0.169, cr 0.5
    near(toRgb(m, [0.299 * 255, 128 - 0.168736 * 255, 128 + 0.5 * 255]), [1, 0, 0], 2);
    expect(yuvToRgb({ matrix: 'bt470bg' })).toEqual(yuvToRgb({ matrix: 'smpte170m' }));
  });
});

describe('the backdrop’s cover', () => {
  const film = { width: 1920, height: 1080 };

  it('shows the whole frame on a screen of its own shape', () => {
    expect(cover(film, { width: 1280, height: 720 })).toEqual([1, 1]);
  });

  it('covers a wider screen by its width, a taller one by its height', () => {
    const [sx, sy] = cover(film, { width: 2560, height: 1080 });
    expect(sx).toBe(1);
    expect(sy).toBeCloseTo((16 / 9) / (2560 / 1080), 9);
    const [tx, ty] = cover(film, { width: 1024, height: 768 });
    expect(tx).toBeCloseTo((1024 / 768) / (16 / 9), 9);
    expect(ty).toBe(1);
  });

  it('narrows the field of view as the frame’s top and bottom are cut', () => {
    expect(coverFov(52, 1)).toBeCloseTo(52, 9);
    const fov = coverFov(52, 0.75);
    expect(Math.tan((fov * Math.PI) / 360)).toBeCloseTo(0.75 * Math.tan((52 * Math.PI) / 360), 9);
  });
});
