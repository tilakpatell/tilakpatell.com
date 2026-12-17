import { describe, expect, it } from 'vitest';
import { SHINE, discAlbedo, levelTo, planetSH, projectSky, rotateY, shAdd, shBasis, shIrradiance, shMean, shWindow, shZero } from './spaceSH';

const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
// directions over the sphere, evenly (a Fibonacci spiral)
const ways = (n = 400) =>
  Array.from({ length: n }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / n;
    const r = Math.sqrt(1 - y * y);
    const a = i * Math.PI * (3 - Math.sqrt(5));
    return [r * Math.cos(a), y, r * Math.sin(a)];
  });
// a light from one way only (a delta), its radiance-SH
const lobe = (d, k = 1) => {
  const b = shBasis(...d);
  return Array.from({ length: 9 }, (_, i) => [k * b[i], k * b[i], k * b[i]]);
};
const argmax = (sh) => ways(2000).reduce((best, d) => (shIrradiance(sh, ...d)[0] > shIrradiance(sh, ...best)[0] ? d : best));

describe('projectSky', () => {
  it('reads an even sky as an even light: π × its radiance on every face, nothing in the bands', () => {
    const w = 64;
    const h = 32;
    const px = new Uint8Array(w * h * 4).fill(128);
    const sh = projectSky(px, w, h);
    const L = lin(128 / 255);
    expect(shMean(sh)[0]).toBeCloseTo(Math.PI * L, 2);
    for (let i = 1; i < 9; i++) expect(Math.abs(sh[i][0])).toBeLessThan(0.01 * sh[0][0]);
    for (const d of [[1, 0, 0], [0, -1, 0], [0, 0, 1]]) expect(shIrradiance(sh, ...d)[1]).toBeCloseTo(Math.PI * L, 1);
  });
  it('reads a sky bright on top as light from above', () => {
    const w = 64;
    const h = 32;
    const px = new Uint8Array(w * h * 4);
    for (let j = 0; j < h / 2; j++) px.fill(255, j * w * 4, (j + 1) * w * 4);
    const sh = projectSky(px, w, h);
    expect(shIrradiance(sh, 0, 1, 0)[0]).toBeGreaterThan(5 * Math.max(0, shIrradiance(sh, 0, -1, 0)[0]));
  });
});

describe('planetSH', () => {
  // the light on a face from a lit sphere, by brute force over a fine grid of ways
  const brute = (toCentre, R, sun, n, albedo = 1, E = 1) => {
    const d = Math.hypot(...toCentre);
    let sum = 0;
    const N = 600;
    for (let i = 0; i < N; i++)
      for (let j = 0; j < 2 * N; j++) {
        const th = ((i + 0.5) / N) * Math.PI;
        const ph = ((j + 0.5) / (2 * N)) * 2 * Math.PI;
        const w = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
        const cn = w[0] * n[0] + w[1] * n[1] + w[2] * n[2];
        if (cn <= 0) continue;
        const b = w[0] * toCentre[0] + w[1] * toCentre[1] + w[2] * toCentre[2];
        const disc = b * b - (d * d - R * R);
        if (disc < 0 || b < 0) continue;
        const t = b - Math.sqrt(disc);
        const nrm = [(w[0] * t - toCentre[0]) / R, (w[1] * t - toCentre[1]) / R, (w[2] * t - toCentre[2]) / R];
        const lit = Math.max(0, nrm[0] * sun[0] + nrm[1] * sun[1] + nrm[2] * sun[2]);
        sum += ((albedo * E * lit) / Math.PI) * cn * Math.sin(th) * (Math.PI / N) * (Math.PI / N);
      }
    return sum;
  };
  it('matches the brute-force light of a full world below, low and far', () => {
    for (const d of [1.25, 3]) {
      const toCentre = [0, -d, 0];
      const sh = planetSH({ toCentre, R: 1, sun: [0, -1, 0].map((x) => -x), albedo: [1, 1, 1], E: [1, 1, 1], rings: 24, spokes: 48 });
      const got = shIrradiance(sh, 0, -1, 0)[0];
      const want = brute(toCentre, 1, [0, 1, 0], [0, -1, 0]);
      expect(Math.abs(got - want) / want).toBeLessThan(0.06);
    }
  });
  it('gives nothing from the night side, and nothing from inside', () => {
    const night = planetSH({ toCentre: [0, -2, 0], R: 1, sun: [0, -1, 0], albedo: [1, 1, 1], E: [1, 1, 1] });
    expect(night.every((row) => row.every((v) => Math.abs(v) < 1e-12))).toBe(true);
    const inside = planetSH({ toCentre: [0, -0.5, 0], R: 1, sun: [0, 1, 0], albedo: [1, 1, 1], E: [1, 1, 1] });
    expect(inside.every((row) => row.every((v) => v === 0))).toBe(true);
  });
  it('grows with the albedo and the star’s light, channel by channel', () => {
    const a = planetSH({ toCentre: [0, -2, 0], R: 1, sun: [0, 1, 0], albedo: [0.2, 0.4, 0.8], E: [1, 1, 1] });
    expect(a[0][2] / a[0][0]).toBeCloseTo(4, 6);
  });
});

describe('shWindow', () => {
  it('keeps every face at or above black under light from one way only', () => {
    const sh = shWindow(lobe([1, 0, 0]));
    for (const d of ways()) expect(shIrradiance(sh, ...d)[0]).toBeGreaterThanOrEqual(-1e-9);
    expect(shIrradiance(sh, 1, 0, 0)[0]).toBeGreaterThan(0.5);
  });
  it('leaves the mean as it was', () => {
    const sh = lobe([0, 0.6, 0.8]);
    const before = shMean(sh)[0];
    expect(shMean(shWindow(sh))[0]).toBeCloseTo(before, 12);
  });
});

describe('rotateY', () => {
  it('turns light about +y as an object turned by rotation.y is turned', () => {
    // Ry(π/2) takes +x to −z
    const best = argmax(rotateY(lobe([1, 0, 0]), Math.PI / 2));
    expect(best[2]).toBeLessThan(-0.97);
  });
  it('is exact: turned and turned back, the coefficients are as they were', () => {
    const sh = shAdd(lobe([0.3, 0.5, -0.81]), lobe([-0.7, -0.1, 0.7], 0.4));
    const back = rotateY(rotateY(sh, 1.234), -1.234);
    for (let i = 0; i < 9; i++) expect(back[i][0]).toBeCloseTo(sh[i][0], 5);
  });
  it('keeps a light along the axis where it is', () => {
    const sh = lobe([0, 1, 0]);
    const turned = rotateY(sh, 2.1);
    for (let i = 0; i < 9; i++) expect(turned[i][1]).toBeCloseTo(sh[i][1], 5);
  });
});

describe('levelTo', () => {
  it('scales each channel to the mean it is given, its shape kept', () => {
    const sh = lobe([0, 1, 0]);
    const ratio = sh[1][0] / sh[0][0];
    levelTo(sh, [0.31, 0.2, 0.5]);
    expect(shMean(sh)).toEqual([expect.closeTo(0.31, 9), expect.closeTo(0.2, 9), expect.closeTo(0.5, 9)]);
    expect(sh[1][0] / sh[0][0]).toBeCloseTo(ratio, 9);
  });
  it('gives a channel with no light the level as an even light', () => {
    const sh = shZero();
    levelTo(sh, [0.3, 0.3, 0.3]);
    expect(shIrradiance(sh, 1, 0, 0)[0]).toBeCloseTo(0.3, 6);
  });
});

describe('discAlbedo: a world seen whole, from the colour its page is drawn in', () => {
  const luma = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const sat = (c) => (Math.max(...c) - Math.min(...c)) / Math.max(...c);
  const hex = (h) => [1, 3, 5].map((i) => lin(parseInt(h.slice(i, i + 2), 16) / 255));
  // (universes.js's palettes: Earth-616's page blue, a navy, an orange, a green, a pale grey)
  const PAGES = ['#2d82d2', '#1a2440', '#e07a1f', '#5f7a3a', '#e9e4d8'];
  it('keeps the lightness, to the last place: no shade is brighter or darker for it', () => {
    for (const h of PAGES) expect(luma(discAlbedo(hex(h))), h).toBeCloseTo(luma(hex(h)), 12);
  });
  it('keeps a fifth of the colour: Earth’s page blue lights a hull a cool grey, not navy', () => {
    const page = hex('#2d82d2');
    const disc = discAlbedo(page);
    expect(sat(page)).toBeGreaterThan(0.95);
    expect(sat(disc)).toBeLessThan(0.45);
    expect(disc[2]).toBeGreaterThan(disc[1]);
    expect(disc[1]).toBeGreaterThan(disc[0]); // (still the same lean: blue over green over red)
    for (const h of PAGES) expect(sat(discAlbedo(hex(h))), h).toBeLessThanOrEqual(sat(hex(h)) + 1e-12);
  });
  it('leaves a grey world as it was, and no channel under nothing', () => {
    expect(discAlbedo([0.3, 0.3, 0.3])).toEqual([0.3, 0.3, 0.3]);
    for (const c of discAlbedo([0, 0, 1], 5)) expect(c).toBeGreaterThanOrEqual(0);
    discAlbedo([0.1, 0.4, 0.9], 1).forEach((v, i) => expect(v).toBeCloseTo([0.1, 0.4, 0.9][i], 12));
    expect(SHINE.keep).toBe(0.2);
  });
  it('whitens the light a world throws: the same irradiance by luma, less of its hue', () => {
    const at = { toCentre: [0, 0, -3], R: 1, sun: [0, 0, 1], E: [1, 1, 1] };
    const page = shMean(planetSH({ ...at, albedo: hex('#2d82d2') }));
    const disc = shMean(planetSH({ ...at, albedo: discAlbedo(hex('#2d82d2')) }));
    expect(luma(disc)).toBeCloseTo(luma(page), 9);
    expect(sat(disc)).toBeLessThan(0.5 * sat(page));
  });
});

describe('a world’s light as one way and one irradiance', () => {
  it('points at the world’s lit face and takes what a face turned to it takes', async () => {
    const { planetSH, shDominant, shIrradiance } = await import('./spaceSH');
    const sh = planetSH({ toCentre: [3, 0, 0], R: 1, sun: [-1, 0, 0], albedo: [0.3, 0.3, 0.3], E: [2.35, 2.35, 2.35], rings: 24, spokes: 48 });
    const d = shDominant(sh);
    expect(d.dir[0]).toBeGreaterThan(0.99);
    expect(d.E[1]).toBeCloseTo(shIrradiance(sh, ...d.dir)[1], 9);
    expect(d.E[1]).toBeGreaterThan(0);
  });
  it('is nothing for light from all round, or none', async () => {
    const { shDominant, shZero } = await import('./spaceSH');
    expect(shDominant(shZero())).toBe(null);
  });
});

describe("a capital ship's planet-shine at its own place", () => {
  const near = { toCentre: [3, 0, 0], R: 1, sun: [-1, 0, 0], albedo: [0.3, 0.3, 0.3], E: [2.35, 2.35, 2.35] };
  it('is the worlds round it summed, as one way and one irradiance', async () => {
    const { planetSH, planetShine, shAdd, shDominant, shZero } = await import('./spaceSH');
    const far = { toCentre: [0, 0, -40], R: 2, sun: [0, 0, 1], albedo: [0.4, 0.4, 0.4], E: [2.35, 2.35, 2.35] };
    const sum = shZero();
    for (const w of [near, far]) shAdd(sum, planetSH(w));
    const shine = planetShine([near, far]);
    expect(shine.dir).toEqual(shDominant(sum).dir);
    expect(shine.E).toEqual(shDominant(sum).E);
    expect(shine.dir[0]).toBeGreaterThan(0.9); // (the near world's lit face, not the far one's)
  });
  it("is nothing with no world near, or only a world's night side", async () => {
    const { planetShine } = await import('./spaceSH');
    expect(planetShine([])).toBe(null);
    expect(planetShine([{ ...near, sun: [1, 0, 0] }])).toBe(null);
  });
  it("falls with the world's distance as its lit disc shrinks", async () => {
    const { planetShine } = await import('./spaceSH');
    const close = planetShine([near]).E[1];
    const away = planetShine([{ ...near, toCentre: [12, 0, 0] }]).E[1];
    expect(away).toBeLessThan(close / 8);
    expect(away).toBeGreaterThan(0);
  });
});
