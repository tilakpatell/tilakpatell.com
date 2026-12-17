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
  it('has the landing’s pan and gully: salt crust and its damp margin, mudstone', () => {
    for (const name of ['saltcrust', 'saltmargin', 'mudstone', 'bedded', 'badlands', 'lag', 'pavement']) expect(MATERIALS[name]).toBeTruthy();
    expect(MATERIALS.saltmargin.damp).toBeLessThan(1);
  });
  it('tones a scan: full saturation keeps it, none makes it grey', async () => {
    const { toneMatrix } = await import('./textures.mjs');
    expect(toneMatrix({ sat: 1 })).toEqual([[1, 0, 0], [0, 1, 0], [0, 0, 1]]);
    const grey = toneMatrix({ sat: 0 });
    for (const row of grey) expect(row.reduce((a, b) => a + b, 0)).toBeCloseTo(1);
  });
  it('gives the ground underfoot an 8K and a 16-bit height', () => {
    for (const name of ['sand', 'lag', 'pavement', 'mudstone']) {
      const files = filesOf(name).map((f) => f.file);
      expect(files).toContain('color.8k.webp');
      expect(files).toContain('height.16.png');
    }
  });
  it('reads a scan’s size in metres from its millimetres', () => {
    expect(metresOf({ dimensions: [2000, 2000] })).toBe(2);
    expect(metresOf({ dimensions: [1500, 3000] })).toBe(3);
    expect(metresOf({})).toBe(null);
  });
});
