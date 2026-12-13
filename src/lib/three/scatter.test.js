import { describe, expect, it } from 'vitest';
import { MIE_G, airmass, grazingOf, miePhase, rayleighPhase, scatterOf, scatterAlong, sunThrough } from './scatter';

const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const blueAir = { colour: '#9fc4ff', density: 1.8, top: 1.05, sunset: '#ffb070' };
const norm = (v) => {
  const l = Math.hypot(...v);
  return v.map((x) => x / l);
};

describe('the air’s path to the sun', () => {
  it('is one air overhead and the grazing column at the horizon, longer below it, and never falls as the sun sets', () => {
    const g = 0.1;
    expect(airmass(1, g)).toBeCloseTo(1, 1);
    expect(airmass(0, g)).toBeCloseTo(1 / g, 9);
    expect(airmass(-0.2, g)).toBeGreaterThan(airmass(0, g));
    for (let mu = -1; mu < 1; mu += 0.05) expect(airmass(mu, g)).toBeGreaterThan(airmass(mu + 0.05, g));
    expect(airmass(-1, g)).toBeGreaterThan(0);
  });

  it('grazes at √(2H/π) of the radius, Chapman’s column at the horizon', () => {
    expect(grazingOf(1.05, 3.5)).toBeCloseTo(Math.sqrt((2 * (0.05 / 3.5)) / Math.PI), 9);
  });
});

describe('the phases', () => {
  it('Rayleigh’s is the same ahead and behind, least to the side, and averages one over the sphere', () => {
    expect(rayleighPhase(1)).toBeCloseTo(rayleighPhase(-1), 9);
    expect(rayleighPhase(0)).toBeLessThan(rayleighPhase(0.5));
    let sum = 0;
    const n = 2000;
    for (let i = 0; i < n; i++) sum += rayleighPhase(-1 + (2 * (i + 0.5)) / n);
    expect(sum / n).toBeCloseTo(1, 3);
  });

  it('Mie’s (Cornette–Shanks) leans hard toward the sun, never below nothing, and averages one too', () => {
    expect(miePhase(1, MIE_G)).toBeGreaterThan(20 * miePhase(0, MIE_G));
    for (let mu = -1; mu <= 1; mu += 0.1) expect(miePhase(mu, MIE_G)).toBeGreaterThan(0);
    let sum = 0;
    const n = 20000;
    for (let i = 0; i < n; i++) sum += miePhase(-1 + (2 * (i + 0.5)) / n, MIE_G);
    expect(sum / n).toBeCloseTo(1, 2);
  });
});

describe('an air’s scattering', () => {
  it('scatters in its own colour, deepened, and dims the sun toward its sunset colour', () => {
    const s = scatterOf(blueAir);
    expect(s.rayleigh[2]).toBeGreaterThan(s.rayleigh[1]);
    expect(s.rayleigh[1]).toBeGreaterThan(s.rayleigh[0]);
    // (the sun's red goes furthest: its sunset is orange)
    expect(s.extinction[0]).toBeLessThan(s.extinction[1]);
    expect(s.extinction[1]).toBeLessThan(s.extinction[2]);
    const warm = scatterOf({ colour: '#ffb060', density: 1.2, top: 1.05 });
    expect(warm.rayleigh[0]).toBeGreaterThan(warm.rayleigh[2]);
  });

  it('lets the noon sun through nearly white and the sun on the terminator through warm', () => {
    const s = scatterOf(blueAir);
    const noon = sunThrough(s, 1);
    const dusk = sunThrough(s, 0.02);
    expect(Math.min(...noon)).toBeGreaterThan(0.8);
    expect(dusk[0]).toBeGreaterThan(dusk[1]);
    expect(dusk[1]).toBeGreaterThan(dusk[2]);
    expect(lum(dusk)).toBeLessThan(lum(noon));
    for (const c of dusk) expect(c).toBeGreaterThan(0);
  });
});

describe('the march through the air', () => {
  const sun = [{ dir: [1, 0, 0], colour: [1, 1, 1] }];
  // a ray past the planet's edge, its nearest point `h` radii up, the sun at `sunAt` round from the eye
  const past = (h, sunDir) => scatterAlong(blueAir, { ro: [0, 1 + h, 6], rd: [0, 0, -1], suns: [{ ...sun[0], dir: norm(sunDir) }] });

  it('draws the limb thin: bright low in the air, gone toward its top', () => {
    const low = past(0.004, [1, 0.3, 0]).light;
    const high = past(0.04, [1, 0.3, 0]).light;
    expect(lum(low)).toBeGreaterThan(6 * lum(high));
  });

  it('draws a lit limb blue, and the limb on the terminator warmer than the lit one', () => {
    const lit = past(0.006, [0, 1, 0]).light;
    expect(lit[2]).toBeGreaterThan(lit[0]);
    const edge = past(0.006, [0, 0.12, -1]).light; // (the sun behind the planet, just over the edge from where the ray grazes)
    expect(edge[0] / edge[2]).toBeGreaterThan(lit[0] / lit[2]);
  });

  it('glows toward a sun behind it (Mie’s lobe), and is dark in the planet’s shadow', () => {
    const ahead = past(0.008, [0, 0.35, -1]).light; // the sun behind the planet, a little above
    const side = past(0.008, [1, 0.35, 0]).light;
    expect(lum(ahead)).toBeGreaterThan(lum(side));
    const night = past(0.008, [0, -1, 0]).light; // the sun under the planet: the air in its shadow
    expect(lum(night)).toBeLessThan(lum(side) * 0.05);
  });

  it('misses the air altogether: nothing scattered, everything through', () => {
    const r = scatterAlong(blueAir, { ro: [0, 2, 6], rd: [0, 0, -1], suns: sun });
    expect(r.light).toEqual([0, 0, 0]);
    expect(r.trans).toBe(1);
  });
});
