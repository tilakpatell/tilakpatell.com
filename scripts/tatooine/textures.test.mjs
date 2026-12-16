import { describe, expect, it } from 'vitest';
import { MATERIALS, filesOf, metresOf } from './textures.mjs';

describe('Tatooine’s surfaces', () => {
  it('makes every map of every material at the three levels’ sizes', () => {
    for (const name of Object.keys(MATERIALS)) {
      const files = filesOf(name).map((f) => f.file);
      for (const map of ['color', 'normal', 'arm', 'height']) {
        expect(files).toContain(`${map}.webp`);
        expect(files).toContain(`${map}.2k.webp`);
        expect(files).toContain(`${map}.1k.webp`);
      }
    }
  });
  it('gives an 8K colour and normal only where a set asks for it', () => {
    expect(filesOf('sand').map((f) => f.file)).toContain('color.8k.webp');
    expect(filesOf('adobe').map((f) => f.file)).not.toContain('color.8k.webp');
  });
  it('covers sand, sandstone, adobe plaster and weathered metal', () => {
    for (const name of ['sand', 'sandstone', 'adobe', 'paintedmetal', 'baremetal']) expect(MATERIALS[name]).toBeTruthy();
  });
  it('reads a scan’s size in metres from its millimetres', () => {
    expect(metresOf({ dimensions: [2000, 2000] })).toBe(2);
    expect(metresOf({ dimensions: [1500, 3000] })).toBe(3);
    expect(metresOf({})).toBe(null);
  });
});
