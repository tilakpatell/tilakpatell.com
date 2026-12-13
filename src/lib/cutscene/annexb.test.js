import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { accessUnits } from './annexb.js';

const fixture = () => new Uint8Array(readFileSync(new URL('./fixtures/three.h264', import.meta.url)));

describe('accessUnits', () => {
  it('splits the fixture into its three frames, the first a key', () => {
    const bytes = fixture();
    const units = accessUnits(bytes);
    expect(units).toHaveLength(3);
    expect(units.map((u) => u.key)).toEqual([true, false, false]);
    expect(units[0].offset).toBe(0);
    // the units tile the stream: each begins where the one before ends
    expect(units[1].offset).toBe(units[0].length);
    expect(units[2].offset + units[2].length).toBe(bytes.length);
  });

  it('starts each unit on its delimiter, three-byte or four-byte start code alike', () => {
    const bytes = fixture();
    for (const u of accessUnits(bytes)) {
      const at = u.offset;
      const code = bytes[at + 2] === 1 ? at + 3 : at + 4;
      expect(bytes[code] & 0x1f).toBe(9);
    }
  });

  it('finds no units in bytes with no delimiter', () => {
    expect(accessUnits(new Uint8Array([0, 0, 1, 0x65, 1, 2, 3]))).toEqual([]);
    expect(accessUnits(new Uint8Array(0))).toEqual([]);
  });

  it('marks a unit a key only when it holds an IDR slice', () => {
    const au = [0, 0, 0, 1, 0x09, 0xf0];
    const idr = [0, 0, 1, 0x65, 0x88];
    const non = [0, 0, 1, 0x41, 0x9a];
    const units = accessUnits(new Uint8Array([...au, ...idr, ...au, ...non]));
    expect(units).toEqual([
      { offset: 0, length: 11, key: true },
      { offset: 11, length: 11, key: false },
    ]);
  });
});
