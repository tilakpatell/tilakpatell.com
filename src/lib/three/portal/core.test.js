import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  PORTAL_BASE, PORTAL_BLUE_PALETTE, PORTAL_COLS, PORTAL_FLOW_LEVELS, PORTAL_FLOW_TOP, PORTAL_FPS, PORTAL_FRAMES, PORTAL_HALF, PORTAL_LEVELS,
  PORTAL_PEAK, PORTAL_ROWS, PORTAL_SOURCE_PALETTE, TUNNEL_FLOW_TOP, cellOf, doorMood, flipbookAt, hexLinear, portalRadius, rampAt, softPeak,
  swirlUrls, tunnelUrls,
} from './core';

const json = (name) => JSON.parse(readFileSync(fileURLToPath(new URL(`../../../../public/portal-swirl-v2/${name}.json`, import.meta.url)), 'utf8'));

describe('the portal’s numbers', () => {
  it('are the staged fluid’s own', () => {
    const face = json('swirl');
    const tunnel = json('tunnel');
    expect(PORTAL_HALF).toBe(face.half);
    expect([PORTAL_FRAMES, PORTAL_COLS, PORTAL_ROWS, PORTAL_FPS]).toEqual([face.frames, face.cols, face.rows, face.fps]);
    expect([tunnel.frames, tunnel.cols, tunnel.rows, tunnel.fps]).toEqual([face.frames, face.cols, face.rows, face.fps]);
    expect(PORTAL_FLOW_TOP).toBe(face.flowTop);
    expect(TUNNEL_FLOW_TOP).toBe(tunnel.flowTop);
    expect(face.sizes).toEqual([512, 256]);
  });

  it('loads the atlas each detail level can hold, from files that are there', () => {
    expect(PORTAL_LEVELS).toEqual({ low: 256, mid: 256, high: 512, ultra: 512 });
    expect(PORTAL_FLOW_LEVELS).toEqual({ low: 128, mid: 128, high: 256, ultra: 256 });
    expect(swirlUrls('high')).toEqual({ swirl: `${PORTAL_BASE}/swirl-512.webp`, flow: `${PORTAL_BASE}/flow-256.webp` });
    expect(swirlUrls('low')).toEqual({ swirl: `${PORTAL_BASE}/swirl-256.webp`, flow: `${PORTAL_BASE}/flow-128.webp` });
    expect(tunnelUrls('ultra')).toEqual({ tunnel: `${PORTAL_BASE}/tunnel-512.webp`, flow: `${PORTAL_BASE}/tunnel-flow-256.webp` });
    expect(tunnelUrls('nonsense')).toEqual(tunnelUrls('high'));
    for (const level of Object.keys(PORTAL_LEVELS)) {
      for (const url of [...Object.values(swirlUrls(level)), ...Object.values(tunnelUrls(level))]) {
        expect(() => readFileSync(fileURLToPath(new URL(`../../../../public${url}`, import.meta.url)))).not.toThrow();
      }
    }
  });

  it('steps the flipbook round its loop, the frames either side and how far between', () => {
    expect(flipbookAt(0)).toEqual({ a: 0, b: 1, k: 0 });
    const mid = flipbookAt(0.5 / 24);
    expect([mid.a, mid.b]).toEqual([0, 1]);
    expect(mid.k).toBeCloseTo(0.5, 9);
    expect(flipbookAt(63.5 / 24).b).toBe(0);
    expect(flipbookAt(64 / 24).a).toBe(0);
    expect(flipbookAt(-1 / 24).a).toBe(63);
  });

  it('finds a frame’s cell, the atlas’s first row at the top', () => {
    expect(cellOf(0)).toEqual({ u: 0, v: 7 / 8, w: 1 / 8, h: 1 / 8 });
    expect(cellOf(9)).toEqual({ u: 1 / 8, v: 6 / 8, w: 1 / 8, h: 1 / 8 });
    expect(cellOf(63)).toEqual({ u: 7 / 8, v: 0, w: 1 / 8, h: 1 / 8 });
  });

  it('gives each door its own moment and angle, the same for the same seed', () => {
    const a = doorMood(3.7);
    expect(doorMood(3.7)).toEqual(a);
    expect(doorMood(9.1).phase).not.toBeCloseTo(a.phase, 2);
    for (const s of [0, 1, 2.3, 7, 13.4]) {
      const m = doorMood(s);
      expect(m.phase).toBeGreaterThanOrEqual(0);
      expect(m.phase).toBeLessThan(PORTAL_FRAMES);
      expect(m.rate).toBeGreaterThan(0.9);
      expect(m.rate).toBeLessThan(1.1);
    }
    expect(portalRadius(2)).toBeCloseTo(2 * PORTAL_HALF, 9);
  });
});

describe('the portal’s colours', () => {
  it('are the show’s, six stops from the bubbles’ cavities to the hot core', () => {
    expect(PORTAL_SOURCE_PALETTE.map((s) => [s.at, s.hex])).toEqual([
      [0, '#032408'], [0.26, '#0e7016'], [0.5, '#3dd614'], [0.74, '#8afa1a'], [0.9, '#dbff38'], [1, '#faffbd'],
    ]);
    expect(PORTAL_SOURCE_PALETTE.map((s) => s.linear)).toEqual([
      [0.001, 0.022, 0.003], [0.006, 0.16, 0.009], [0.045, 0.62, 0.012], [0.28, 0.96, 0.018], [0.72, 1.0, 0.055], [0.95, 1.0, 0.42],
    ]);
    // (each stop’s linear light is its hex’s, near enough)
    for (const p of [PORTAL_SOURCE_PALETTE, PORTAL_BLUE_PALETTE]) {
      for (const s of p) hexLinear(s.hex).forEach((v, i) => expect(Math.abs(v - s.linear[i])).toBeLessThan(0.1));
    }
    expect(PORTAL_BLUE_PALETTE.map((s) => s.at)).toEqual(PORTAL_SOURCE_PALETTE.map((s) => s.at));
  });

  it('keeps the cavities dark and the body a saturated green, never a pastel', () => {
    const cavity = rampAt(0);
    const body = rampAt(0.5);
    expect(Math.max(...cavity)).toBeLessThan(0.03);
    expect(body[1]).toBeGreaterThan(body[0] * 8);
    expect(body[1]).toBeGreaterThan(body[2] * 8);
    expect(rampAt(1)).toEqual([0.95, 1.0, 0.42]);
    const blue = rampAt(0.5, PORTAL_BLUE_PALETTE);
    expect(blue[2]).toBeGreaterThan(blue[1]);
  });

  it('eases the brightest light under the ceiling and keeps its hue', () => {
    expect(softPeak([0.2, 0.6, 0.1])).toEqual([0.2, 0.6, 0.1]);
    const hot = softPeak([1.6, 4.0, 0.3]);
    expect(Math.max(...hot)).toBeLessThan(PORTAL_PEAK);
    expect(hot[0] / hot[1]).toBeCloseTo(1.6 / 4.0, 9);
    expect(hot[2] / hot[1]).toBeCloseTo(0.3 / 4.0, 9);
    // (it rises all the way: more light is never less)
    expect(Math.max(...softPeak([0, 2, 0]))).toBeGreaterThan(Math.max(...softPeak([0, 1.2, 0])));
  });
});
