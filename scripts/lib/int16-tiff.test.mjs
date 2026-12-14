import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { heights } from './int16-tiff.mjs';

// A little-endian classic TIFF, one strip a row, of signed 16-bit values.
function tiff(width, height, value) {
  const data = Buffer.alloc(width * height * 2);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.writeInt16LE(value(x, y), (y * width + x) * 2);
  const entries = [
    [256, 4, 1, width],
    [257, 4, 1, height],
    [258, 3, 1, 16],
    [259, 3, 1, 1],
    [277, 3, 1, 1],
    [278, 4, 1, height],
    [273, 4, 1, 8],
  ];
  const ifd = Buffer.alloc(2 + entries.length * 12 + 4);
  ifd.writeUInt16LE(entries.length, 0);
  entries.forEach(([tag, type, count, v], i) => {
    ifd.writeUInt16LE(tag, 2 + i * 12);
    ifd.writeUInt16LE(type, 4 + i * 12);
    ifd.writeUInt32LE(count, 6 + i * 12);
    if (type === 3) ifd.writeUInt16LE(v, 10 + i * 12);
    else ifd.writeUInt32LE(v, 10 + i * 12);
  });
  const head = Buffer.alloc(8);
  head.write('II', 0, 'latin1');
  head.writeUInt16LE(42, 2);
  head.writeUInt32LE(8 + data.length, 4);
  const path = join(mkdtempSync(join(tmpdir(), 'tiff-')), 'h.tif');
  writeFileSync(path, Buffer.concat([head, data, ifd]));
  return path;
}

describe('a signed 16-bit elevation TIFF', () => {
  it('keeps heights under zero, which an unsigned read clips', () => {
    const h = heights(tiff(8, 4, (x) => (x < 4 ? -3000 : 5000)), 8);
    expect([...h.slice(0, 8)]).toEqual([-3000, -3000, -3000, -3000, 5000, 5000, 5000, 5000]);
  });

  it('averages whole texels down and never brings a file up', () => {
    const path = tiff(8, 4, (x, y) => (x % 2 ? 100 : 300) + y * 0);
    expect([...heights(path, 4)]).toEqual(new Array(8).fill(200));
    expect(() => heights(path, 16)).toThrow(/not brought up/);
  });

  it('leaves a gap in the survey level with the mean, not a pit', () => {
    const h = heights(tiff(4, 2, (x, y) => (x === 0 && y === 0 ? -32768 : 60)), 4);
    expect(Math.min(...h)).toBe(60);
  });
});
