import { Color } from 'three';
import { describe, expect, it } from 'vitest';
import { LONG_SIDE, MODES, MOST_PIXELS, QUALITIES, TILE, bufferScale, bufferSize, crowded, relight, stillTiles } from './viewerRules';

describe('the size the viewer draws at', () => {
  it('is the screen’s own at native', () => {
    expect(bufferSize(0, 1440, 900, 2)).toEqual([2880, 1800]);
    expect(bufferSize(0, 1024, 768, 1)).toEqual([1024, 768]);
  });

  it('is 3,840 or 7,680 on the long side for 4K and 8K, whichever way up the screen is', () => {
    expect(QUALITIES).toEqual([0, 3840, 7680]);
    expect(bufferSize(3840, 1920, 1080, 1)).toEqual([3840, 2160]);
    expect(bufferSize(7680, 1920, 1080, 2)).toEqual([7680, 4320]);
    expect(bufferSize(3840, 768, 1024, 2)).toEqual([2880, 3840]);
  });

  it('never passes 8K on a side or 8K’s pixels, on a huge screen or a square one', () => {
    expect(Math.max(...bufferSize(0, 5120, 1440, 3))).toBe(LONG_SIDE);
    const [w, h] = bufferSize(7680, 2000, 2000, 1);
    expect(w * h).toBeLessThanOrEqual(MOST_PIXELS);
    expect(w).toBe(5760);
    expect(bufferScale(7680, 1920, 1080, 1)).toBe(4);
  });
});

describe('the lighting choices', () => {
  const lamp = (i = 0) => ({ intensity: 2, color: new Color(0xffffff), i });

  it('names three outside and three inside', () => {
    expect(MODES.outside).toEqual(['Cinematic', 'Studio', 'Eclipse']);
    expect(MODES.inside).toEqual(['Original', 'Bright', 'Alert']);
  });

  it('leaves the lamps as built on the first of each', () => {
    for (const inside of [false, true]) {
      const l = relight(lamp(), 0, 0, inside);
      expect(l.intensity).toBe(2);
      expect(l.color.getHex()).toBe(0xffffff);
    }
  });

  it('lights the hull evenly in the studio and from behind in an eclipse', () => {
    const studio = [0, 1, 2, 3].map((i) => relight(lamp(), i, 1, false).intensity);
    expect(studio).toEqual([3.2, 1.49, 1.25, 1.45]);
    const eclipse = [0, 1, 2, 3].map((i) => relight(lamp(), i, 2, false));
    // (the key all but gone, the rim behind the ship the brightest and warm)
    expect(eclipse[2].intensity).toBeGreaterThan(5 * eclipse[0].intensity);
    expect(eclipse[2].color.r).toBeGreaterThan(eclipse[2].color.b);
    expect(eclipse[0].color.b).toBeGreaterThan(eclipse[0].color.r);
  });

  it('brightens the cabin by its own lamps, and on alert dims the two fills and turns the rest red', () => {
    const bright = relight(lamp(), 3, 1, true);
    expect(bright.intensity).toBeCloseTo(2.9, 6);
    expect(bright.color.b).toBeGreaterThan(bright.color.r);
    const fill = relight(lamp(), 1, 2, true);
    const practical = relight(lamp(), 2, 2, true);
    expect(fill.intensity).toBeCloseTo(1.04, 6);
    expect(practical.intensity).toBeCloseTo(2.6, 6);
    expect(practical.color.getHex()).toBe(0xff3116);
  });
});

describe('which hotspots show', () => {
  it('hides one behind the camera, past the far plane or off the picture', () => {
    expect(crowded(700, 400, 0.5, 1440, 900, [])).toBe(false);
    expect(crowded(700, 400, 1.2, 1440, 900, [])).toBe(true);
    expect(crowded(700, 400, -0.1, 1440, 900, [])).toBe(true);
    expect(crowded(10, 400, 0.5, 1440, 900, [])).toBe(true);
    expect(crowded(1410, 400, 0.5, 1440, 900, [])).toBe(true);
  });

  it('keeps them out from under the header and the camera rail', () => {
    expect(crowded(700, 60, 0.5, 1440, 900, [])).toBe(true);
    expect(crowded(700, 820, 0.5, 1440, 900, [])).toBe(true);
    expect(crowded(700, 800, 0.5, 1440, 900, [])).toBe(false);
  });

  it('shows the first of two that would overlap', () => {
    expect(crowded(700, 400, 0.5, 1440, 900, [[720, 410]])).toBe(true);
    expect(crowded(700, 400, 0.5, 1440, 900, [[760, 400]])).toBe(false);
  });
});

describe('a saved still', () => {
  it('is 16:9, in one tile at 4K and four at 8K, none past what one draw holds', () => {
    expect(stillTiles(3840)).toEqual({ w: 3840, h: 2160, tiles: [[0, 0]] });
    const big = stillTiles(7680);
    expect([big.w, big.h]).toEqual([7680, 4320]);
    expect(big.tiles).toEqual([[0, 0], [3840, 0], [0, 2160], [3840, 2160]]);
    expect(TILE).toEqual([3840, 2160]);
  });
});
