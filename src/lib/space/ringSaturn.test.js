import { describe, expect, it } from 'vitest';
import { RING_SATURN, saturnDust, saturnProfile } from './ringSaturn';

// a strip as scripts/ring-maps.mjs writes it: `colour` RGBA (display-encoded hue times brightness, alpha what
// a straight ray loses), `light` RGB (lit brightness, unlit brightness, τ / 5), from 74,000 to 141,000 km
function strip(width, at) {
  const colour = new Uint8Array(width * 4);
  const light = new Uint8Array(width * 3);
  for (let i = 0; i < width; i++) {
    const r = 74000 + ((i + 0.5) / width) * 67000;
    const { tau, lit, unlit, hue } = at(r);
    const k = 0.72 * (0.12 + 0.88 * lit);
    const enc = (v) => Math.round((v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055) * 255);
    colour.set([enc(hue[0] * k), enc(hue[1] * k), enc(hue[2] * k), Math.round((1 - Math.exp(-tau)) * 255)], i * 4);
    light.set([Math.round(lit * 255), Math.round(unlit * 255), Math.round((Math.min(5, tau) / 5) * 255)], i * 3);
  }
  return { colour, light, width };
}

// Saturn's rings, roughly: C thin and grey, B thick and tan, the division thin, A between, F a thin dusty strand
const SATURN = (r) => {
  if (r < 92000) return { tau: 0.1, lit: 0.15, unlit: 0.5, hue: [1, 0.95, 0.9] };
  if (r < 117580) return { tau: 2.5, lit: 1.0, unlit: 0.1, hue: [1, 0.82, 0.62] };
  if (r < 122170) return { tau: 0.12, lit: 0.12, unlit: 0.45, hue: [1, 0.95, 0.9] };
  if (r < 136780) return { tau: 0.6, lit: 0.6, unlit: 0.6, hue: [1, 0.88, 0.75] };
  if (Math.abs(r - 140220) < 200) return { tau: 0.3, lit: 0.3, unlit: 1, hue: [1, 1, 1] };
  return { tau: 0, lit: 0, unlit: 0, hue: [1, 1, 1] };
};
const at = (p, r) => p.tau[Math.min(p.width - 1, Math.floor(((r - 74000) / 67000) * p.width))];
const of = (p, key, r) => p[key][Math.min(p.width - 1, Math.floor(((r - 74000) / 67000) * p.width))];

describe("Saturn's rings from their measured strips", () => {
  const { colour, light, width } = strip(2048, SATURN);
  const p = saturnProfile({ colour, light, width });

  it('takes its optical depth from the occultation, and what a straight ray loses from it', () => {
    expect(p.width).toBe(2048);
    expect(at(p, 105000)).toBeCloseTo(2.5, 1);
    expect(at(p, 80000)).toBeCloseTo(0.1, 1);
    expect(of(p, 'alpha', 105000)).toBeCloseTo(1 - Math.exp(-at(p, 105000)), 5);
    expect(p.mean).toBeGreaterThan(0.2);
    expect(p.mean).toBeLessThan(0.8);
  });
  it("solves each place's particles' albedo from Voyager's lit scan, the B ring's at Saturn's own", () => {
    const b = of(p, 'bright', 105000);
    expect(b).toBeGreaterThan(RING_SATURN.albedoB - 0.05);
    expect(b).toBeLessThan(RING_SATURN.albedoB + 0.05);
    // (the C ring's particles are darker than the B ring's, the A ring's between)
    expect(of(p, 'bright', 80000)).toBeLessThan(b);
    expect(of(p, 'bright', 128000)).toBeLessThan(b + 0.02);
    for (const v of p.bright) {
      expect(v).toBeGreaterThanOrEqual(0.05);
      expect(v).toBeLessThanOrEqual(0.95);
    }
  });
  it('has its dust where Saturn has it: the C ring, the division, the F ring', () => {
    expect(saturnDust(80000)).toBeGreaterThan(saturnDust(105000));
    expect(saturnDust(119000)).toBeGreaterThan(saturnDust(128000));
    expect(saturnDust(140220)).toBeGreaterThan(0.7);
    expect(of(p, 'dust', 140220)).toBeGreaterThan(0.7);
  });
  it("wears Cassini's hue, unit-bright: the B ring tan, the C ring grey", () => {
    const hue = (r) => {
      const i = Math.min(p.width - 1, Math.floor(((r - 74000) / 67000) * p.width));
      return [p.hue[i * 3], p.hue[i * 3 + 1], p.hue[i * 3 + 2]];
    };
    const b = hue(105000);
    expect(Math.max(...b)).toBeCloseTo(1, 2);
    expect(b[2]).toBeCloseTo(0.62, 1);
    expect(hue(80000)[2]).toBeGreaterThan(b[2]);
    expect(p.family).toBe('saturn');
  });
});
