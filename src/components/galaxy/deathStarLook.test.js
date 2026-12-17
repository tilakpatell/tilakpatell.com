import { describe, expect, it } from 'vitest';
import { trenchBand, trenchOf } from '../universe/shared/space';
import { DS_SEGMENTS, DS_SURFACE, DS_TRENCH, SLACK, detailWeights, polarFade, reshapeTrench, trenchShape, wallAt } from './deathStarLook';

describe('his trench, cut to the one the ship flies', () => {
  const R = 34; // (the galaxy's station: its hull's rim radius drawn at 34)
  const station = { at: [1, 0, 0], r: R, trench: { segments: DS_SEGMENTS } };
  const shape = trenchShape(DS_SEGMENTS);
  const toUnits = (x) => (x / DS_TRENCH.rimR) * R;

  it('is a little wider and deeper than the trench run’s model, so that covers it up close', () => {
    const run = trenchOf(station);
    const width = 2 * Math.sin(shape.halfLat) * toUnits(shape.rimR);
    const depth = toUnits(shape.rimR - shape.floorR);
    expect(width).toBeCloseTo(run.width * SLACK.width, 2);
    expect(depth).toBeCloseTo(run.depth * SLACK.depth, 6);
    expect(run.width).toBeCloseTo(1.68, 2);
    expect(run.depth).toBeCloseTo(2.47, 2);
  });

  it('holds everything the ship can reach: the band inside the walls, the band’s floor above his', () => {
    const band = trenchBand(station);
    const halfUnits = Math.sin(shape.halfLat) * toUnits(shape.rimR);
    expect(band.half).toBeLessThan(halfUnits);
    // (the ship's floor is its middle's: its own radius, 0.15, above it)
    expect(band.floor).toBeGreaterThan(toUnits(shape.floorR));
  });

  it('moves his rims, walls and floor to the shape, each at its own longitude, and leaves the hull', () => {
    const at = (latDeg, lon, r) => {
      const la = (latDeg * Math.PI) / 180;
      return [Math.cos(la) * Math.cos(lon) * r, Math.cos(la) * Math.sin(lon) * r, Math.sin(la) * r];
    };
    const pts = [at(0.367, 1, 0.99205), at(-0.367, 2, 0.99205), at(0.364, 1, 0.99935), at(-0.364, 3, 0.9994), at(10, 0, 0.9995), at(80, 0, 0.991)];
    const p = new Float32Array(pts.flat());
    const before = Float32Array.from(p);
    expect(reshapeTrench(p, shape)).toBe(4);
    const latOf = (i) => Math.asin(p[i * 3 + 2] / Math.hypot(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]));
    const lonOf = (q, i) => Math.atan2(q[i * 3 + 1], q[i * 3]);
    const rOf = (i) => Math.hypot(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
    for (const i of [0, 1, 2, 3]) {
      expect(Math.abs(latOf(i))).toBeCloseTo(shape.halfLat, 5);
      expect(Math.sign(latOf(i))).toBe(Math.sign(before[i * 3 + 2]));
      expect(lonOf(p, i)).toBeCloseTo(lonOf(before, i), 5);
    }
    expect(rOf(0)).toBeCloseTo(shape.floorR, 5);
    expect(rOf(1)).toBeCloseTo(shape.floorR, 5);
    expect(rOf(2)).toBeCloseTo(0.99935, 5);
    expect([...p.slice(12)]).toEqual([...before.slice(12)]);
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
