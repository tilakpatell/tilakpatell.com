import { describe, expect, it } from 'vitest';
import { lightAt } from './sky';
import { SHADOW_SPAN, shadowFocus, shadowsFor, snapTo, texelOf } from './sunlight';

describe('lightAt', () => {
  it('warms the low key and keeps sky bounce in the midday shade', () => {
    const noon = lightAt(0.5);
    const sunset = lightAt(0.74);
    expect(sunset.key).toBe(sunset.sun);
    expect(sunset.keyColor.b / sunset.keyColor.r).toBeLessThan(noon.keyColor.b / noon.keyColor.r);
    expect(noon.hemiSky.b).toBeGreaterThan(noon.hemiSky.r);
    expect(noon.keyIntensity).toBeGreaterThan(2 * noon.hemiIntensity);
    expect(noon.hemiIntensity).toBeGreaterThan(0);
  });

  it('keeps cool moonlight and sky bounce after the sun has set', () => {
    const night = lightAt(0);
    expect(night.key).toBe(night.moon);
    expect(night.keyColor.b).toBeGreaterThan(night.keyColor.r);
    expect(night.env).toBeGreaterThan(0);
  });
});

describe('snapTo', () => {
  it('lands on a whole texel', () => {
    expect(snapTo(1.26, 0.1)).toBeCloseTo(1.3);
    expect(snapTo(-1.24, 0.1)).toBeCloseTo(-1.2);
  });
  it('moves a point by half a texel at most', () => {
    for (let x = -3; x < 3; x += 0.0173) expect(Math.abs(snapTo(x, 0.07) - x)).toBeLessThanOrEqual(0.035 + 1e-9);
  });
  it('is still under a move smaller than a texel’s half, from a texel', () => {
    expect(snapTo(0.7 + 0.02, 0.07)).toBeCloseTo(snapTo(0.7, 0.07));
  });
});

describe('texelOf', () => {
  it('is the frustum’s width over the map’s', () => {
    expect(texelOf(64, 2048)).toBeCloseTo(0.0625);
  });
});

describe('shadowFocus', () => {
  it('is where the view meets the ground, looking down', () => {
    const f = shadowFocus({ x: 0, y: 20, z: 0 }, { x: 0, y: -1, z: 1 }, 0, 100);
    expect(f.x).toBeCloseTo(0);
    expect(f.z).toBeCloseTo(20);
  });
  it('is never further out than its reach', () => {
    const f = shadowFocus({ x: 0, y: 20, z: 0 }, { x: 1, y: -0.05, z: 0 }, 0, 30);
    expect(Math.hypot(f.x, f.z)).toBeCloseTo(30);
  });
  it('looks ahead along the ground with the view level or up', () => {
    const f = shadowFocus({ x: 5, y: 2, z: 5 }, { x: 0, y: 0.3, z: -1 }, 0, 40);
    expect(f.x).toBeCloseTo(5);
    expect(f.z).toBeCloseTo(5 - 20);
  });
});

describe('shadowsFor', () => {
  it('is High’s and Ultra’s alone, and not by touch', () => {
    expect(shadowsFor({ shadows: true, shadowMap: 2048 }, false)).toEqual({ size: 2048, span: SHADOW_SPAN[2048] });
    expect(shadowsFor({ shadows: true, shadowMap: 4096 }, false).size).toBe(4096);
    expect(shadowsFor({ shadows: true, shadowMap: 1024 }, false)).toBeNull();
    expect(shadowsFor({ shadows: false, shadowMap: 512 }, false)).toBeNull();
    expect(shadowsFor({ shadows: true, shadowMap: 2048 }, true)).toBeNull();
  });
});
