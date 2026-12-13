import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { WAVE_SIZE, waveField, waveMap } from './waveMap';

describe('the sea’s waves', () => {
  it('is one RGBA tile of 256, the same every time, its normals pointing up', () => {
    const a = waveField();
    expect(a.size).toBe(WAVE_SIZE);
    expect(a.data.length).toBe(WAVE_SIZE * WAVE_SIZE * 4);
    expect(waveField().data).toEqual(a.data);
    // (z, the normal's upright part, always the largest: a gentle sea)
    for (let i = 0; i < a.data.length; i += 4) expect(a.data[i + 2]).toBeGreaterThan(Math.max(Math.abs(a.data[i] - 128), Math.abs(a.data[i + 1] - 128)) + 128);
  });

  it('wraps with no seam: each edge runs on into the opposite one as smoothly as the tile inside', () => {
    const { size, data } = waveField();
    const at = (x, y, c) => data[(((y + size) % size) * size + ((x + size) % size)) * 4 + c];
    let inside = 0;
    let across = 0;
    for (let y = 0; y < size; y++)
      for (let c = 0; c < 4; c++) {
        inside = Math.max(inside, Math.abs(at(1, y, c) - at(0, y, c)));
        across = Math.max(across, Math.abs(at(0, y, c) - at(size - 1, y, c)));
      }
    expect(across).toBeLessThanOrEqual(inside + 2);
  });

  it('has crests to break white, and calm between', () => {
    const { data } = waveField();
    let high = 0;
    let low = 0;
    for (let i = 3; i < data.length; i += 4) (data[i] > 200 ? high++ : data[i] < 80 ? low++ : 0);
    expect(high).toBeGreaterThan(0);
    expect(low).toBeGreaterThan(high);
  });

  it('is the page’s one texture, repeating, mipmapped and filtered for a grazing view', () => {
    const t = waveMap();
    expect(waveMap()).toBe(t);
    expect(t.wrapS).toBe(THREE.RepeatWrapping);
    expect(t.wrapT).toBe(THREE.RepeatWrapping);
    expect(t.generateMipmaps).toBe(true);
    expect(t.minFilter).toBe(THREE.LinearMipmapLinearFilter);
    expect(t.anisotropy).toBe(4);
  });
});
