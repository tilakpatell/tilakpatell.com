import { describe, expect, it } from 'vitest';
import { DS_SURFACE, DS_TRENCH, deepenTrench, detailWeights, polarFade, wallAt } from './deathStarLook';

describe('his trench, deepened', () => {
  it('is his model’s own: 0.43 units wide on the galaxy’s station, and Ultra makes it as deep as the trench run’s for its width', () => {
    expect(DS_TRENCH.width * 34).toBeCloseTo(0.43, 2);
    expect((DS_TRENCH.rimR - DS_TRENCH.modelFloorR) * 34).toBeCloseTo(0.25, 2);
    const depth = DS_TRENCH.rimR - DS_TRENCH.floorR;
    expect(depth / DS_TRENCH.width).toBeCloseTo(7.1 / 6.6, 6);
    expect(depth).toBeGreaterThan(1.8 * (DS_TRENCH.rimR - DS_TRENCH.modelFloorR));
    // his lit windows are painted on the floor's rows
    expect(DS_TRENCH.windows[0]).toBeGreaterThan(DS_TRENCH.south[1] - 0.0002);
    expect(DS_TRENCH.windows[1]).toBeLessThan(DS_TRENCH.north[1] + 0.0002);
  });

  it('takes the floor and the walls’ feet down along their radius, and leaves the rims and the hull', () => {
    const at = (latDeg, lon, r) => {
      const la = (latDeg * Math.PI) / 180;
      return [Math.cos(la) * Math.cos(lon) * r, Math.cos(la) * Math.sin(lon) * r, Math.sin(la) * r];
    };
    const pts = [at(0.367, 1, 0.99205), at(-0.367, 2, 0.99205), at(0.364, 1, 0.99935), at(-0.364, 3, 0.9994), at(10, 0, 0.9995), at(80, 0, 0.991)];
    const p = new Float32Array(pts.flat());
    const before = Float32Array.from(p);
    expect(deepenTrench(p)).toBe(2);
    for (const i of [0, 1]) {
      const r = Math.hypot(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
      expect(r).toBeCloseTo(DS_TRENCH.floorR, 5);
      // along its own radius: the same direction
      const r0 = Math.hypot(before[i * 3], before[i * 3 + 1], before[i * 3 + 2]);
      for (let k = 0; k < 3; k++) expect(p[i * 3 + k] / r).toBeCloseTo(before[i * 3 + k] / r0, 5);
    }
    expect([...p.slice(6)]).toEqual([...before.slice(6)]);
  });

  it('knows a wall’s row, and how far down it', () => {
    expect(wallAt(0.4902)).toEqual({ wall: -1, k: 0 });
    expect(wallAt(0.4926).wall).toBe(-1);
    expect(wallAt(0.4926).k).toBeCloseTo(1, 6);
    expect(wallAt(0.4977).wall).toBe(1);
    expect(wallAt(0.4977).k).toBeCloseTo(0.5, 6);
    expect(wallAt(0.4945).wall).toBe(0); // (the floor)
    expect(wallAt(0.4895).wall).toBe(0); // (the hull by the rim)
  });
});

describe('the station’s side of the layered material', () => {
  it('lays the plating on High and Ultra, at 4K, and leaves Mid and Low as his file is', () => {
    expect(DS_SURFACE.levels.ultra.size).toBe('4k');
    expect(DS_SURFACE.levels.high.size).toBe('4k');
    expect(DS_SURFACE.levels.mid).toBeNull();
    expect(DS_SURFACE.levels.low).toBeNull();
    expect(detailWeights('mid', 0)).toEqual({ fine: 0, coarse: 0 });
    expect(detailWeights('low', 0)).toEqual({ fine: 0, coarse: 0 });
  });

  it('repeats round the map a whole number of times, so the seam at u 0 closes', () => {
    for (const r of Object.values(DS_SURFACE.detail.repeat)) for (const n of r) expect(Number.isInteger(n)).toBe(true);
    // the tiles square on the hull: twice the repeats round as from pole to pole
    expect(DS_SURFACE.detail.repeat.fine[0]).toBe(2 * DS_SURFACE.detail.repeat.fine[1]);
  });

  it('the fine tile is sharper than a 4K screen’s pixel from the chase camera at the hull', () => {
    const r = 34;
    const tile = (2 * Math.PI * r) / DS_SURFACE.detail.repeat.fine[0];
    const texel = tile / 4096;
    const pixel = (2 * 1.1 * Math.tan((17 * Math.PI) / 180)) / 2160;
    expect(texel).toBeLessThan(pixel);
  });

  it('fades each octave out by the camera’s distance, the fine first', () => {
    for (const level of ['ultra', 'high']) {
      expect(detailWeights(level, 0.02)).toEqual({ fine: 1, coarse: 1 });
      const mid = detailWeights(level, 0.8);
      expect(mid.fine).toBe(0);
      expect(mid.coarse).toBeGreaterThan(0.9);
      expect(detailWeights(level, 6)).toEqual({ fine: 0, coarse: 0 });
    }
  });

  it('takes the detail off toward the poles, where the map squeezes it', () => {
    expect(polarFade(0.5)).toBe(1);
    expect(polarFade(0.02)).toBe(0);
    expect(polarFade(0.98)).toBe(0);
    expect(polarFade(0.15)).toBeGreaterThan(0);
    expect(polarFade(0.15)).toBeLessThan(1);
  });
});
