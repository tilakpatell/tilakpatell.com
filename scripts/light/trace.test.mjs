// The reference renderer held to cases whose answer is known without it: if the tracer is wrong, the bench
// measures every path against a wrong picture. Each case is small (a few thousand rays) and fails when the
// part of ./trace.mjs it names is broken (the star's sampling, the weighing of the two draws, the surface,
// the sky's lookup, a canopy's shadow).
import { describe, expect, it } from 'vitest';
import { BENCH_SUN, LIGHTS, stageOf } from '../../src/lib/light/benchScene.js';
import { FAR_SPHERE, SPACE, glintPeak, luma, penumbraWidth, planetIrradiance } from '../../src/lib/light/physics.js';
import { meshOf, render, sceneOf } from './trace.mjs';

const lum = (img, i) => luma([img.rgb[i * 3], img.rgb[i * 3 + 1], img.rgb[i * 3 + 2]]);
const meanOf = (img, on = () => true) => {
  let s = 0;
  let n = 0;
  for (let i = 0; i < img.width * img.height; i++) if (on(i)) {
    s += lum(img, i);
    n++;
  }
  return s / Math.max(1, n);
};
const BASE = stageOf({ box: [[-0.5, -0.5, -0.5], [0.5, 0.5, 0.5]] });
const WHITE_STAR = { ...BASE.star, colour: [1, 1, 1] };
const stage = (over) => ({ ...BASE, centre: [0, 0, 0], scale: 1, star: WHITE_STAR, ...over });
// a surface with no coat: Lambert, but for Schlick's rise at grazing
const LAMBERT = { base: [1, 1, 1], metal: 0, rough: 1, f0: 0 };
const draw = (parts, st, opts, env = null) => render(sceneOf({ mesh: meshOf(parts), stage: st, env }), { workers: 1, ...opts });

describe('the reference renderer', () => {
  it('reads a white Lambert plate square to the star as SUN / π, from any side', async () => {
    const sd = WHITE_STAR.dir;
    for (const off of [[0.15, 0, 0], [1.8, -0.9, 0.6]]) {
      const img = await draw([{ kind: 'plate', at: [0, 0, 0], size: 4, normal: sd, material: LAMBERT }], stage({ eye: sd.map((v, i) => v * 3 + off[i]), fov: 5 }), { width: 8, height: 8, spp: 128 });
      expect(meanOf(img) / (BENCH_SUN / Math.PI), String(off)).toBeCloseTo(1, 1.7);
    }
  }, 60000);

  it('dims the plate by the cosine as it turns from the star', async () => {
    const sd = WHITE_STAR.dir;
    // (a normal 60° from the star: half the light)
    const t = [sd[1], -sd[0], 0].map((v) => v / Math.hypot(sd[0], sd[1]));
    const n = sd.map((v, i) => 0.5 * v + (Math.sqrt(3) / 2) * t[i]);
    const img = await draw([{ kind: 'plate', at: [0, 0, 0], size: 4, normal: n, material: LAMBERT }], stage({ eye: n.map((v) => v * 3), fov: 5 }), { width: 8, height: 8, spp: 128 });
    expect(meanOf(img) / (BENCH_SUN / Math.PI)).toBeCloseTo(0.5, 1.7);
  }, 60000);

  it('returns the whole of the star in a polished white metal’s glint, counted once', async () => {
    // a flat plate, the star 45° off its normal, the eye down the mirror's line: over every direction the plate
    // sends light, ∫ L cos dω is all that fell on it, E cos 45° (a white metal keeps nothing). The surface's own
    // draws meet the disc here as often as the star's do, so the two weighed wrongly would count it twice.
    const k = Math.SQRT1_2;
    for (const [rough, fov] of [[0.05, 10], [0.15, 40]]) {
      const W = 64;
      const st = stage({ eye: [-3 * k, 3 * k, 0], target: [0, 0, 0], up: [0, 0, 1], fov, aspect: 1, star: { ...WHITE_STAR, dir: [k, k, 0] } });
      const img = await draw([{ kind: 'plate', at: [0, 0, 0], size: 40, normal: [0, 1, 0], material: { base: [1, 1, 1], metal: 1, rough } }], st, { width: W, height: W, spp: 64 });
      const th = Math.tan((fov * Math.PI) / 360);
      const right = [0, 0, 1];
      const fwd = [k, -k, 0];
      const up = [k, k, 0];
      let out = 0;
      for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
        const sx = (((x + 0.5) / W) * 2 - 1) * th;
        const sy = (1 - ((y + 0.5) / W) * 2) * th;
        const c = 1 / Math.sqrt(1 + sx * sx + sy * sy);
        const dy = (fwd[1] + right[1] * sx + up[1] * sy) * c;
        out += lum(img, y * W + x) * ((2 * th) / W) ** 2 * c ** 3 * Math.max(0, -dy);
      }
      const share = out / (BENCH_SUN * k);
      expect(share, `roughness ${rough}`).toBeGreaterThan(0.94);
      expect(share, `roughness ${rough}`).toBeLessThan(1.03);
    }
  }, 120000);

  it('peaks a polished glint where glintPeak says: the disc’s radiance caps it', async () => {
    // the star and the eye on the plate's normal (the eye a hair's breadth off, to see past nothing), one pixel
    // a twentieth of the disc across
    for (const rough of [0.03, 0.0525, 0.1, 0.2]) {
      const img = await draw([{ kind: 'plate', at: [0, 0, 0], size: 4, normal: [0, 1, 0], material: { base: [1, 1, 1], metal: 1, rough } }], stage({ eye: [0, 3, 0], target: [0, 0, 0], up: [0, 0, 1], fov: 0.02, aspect: 1, star: { ...WHITE_STAR, dir: [0, 1, 0] } }), { width: 4, height: 4, spp: 2048 });
      const want = glintPeak({ irradiance: BENCH_SUN, radius: SPACE.sunRadius, alpha: rough * rough });
      expect(meanOf(img) / want, `roughness ${rough}`).toBeGreaterThan(0.93);
      expect(meanOf(img) / want, `roughness ${rough}`).toBeLessThan(1.07);
    }
  }, 120000);

  it('passes the white furnace whole: a white sphere under a white sky is white, metal or paint', async () => {
    const env = { w: 2, h: 1, data: new Float32Array(6).fill(1) };
    for (const [metal, rough] of [[1, 0.1], [1, 0.5], [0, 0.5]]) {
      const img = await draw([{ kind: 'sphere', at: [0, 0, 0], size: 0.5, material: { base: [1, 1, 1], metal, rough } }], stage({ eye: [0, 0, 4], fov: 12, star: { ...WHITE_STAR, irradiance: 0 } }), { width: 32, height: 18, spp: 64 }, env);
      expect(Math.abs(meanOf(img, (i) => img.alpha[i] > 0.99) - 1), `metal ${metal} rough ${rough}`).toBeLessThan(0.02);
    }
  }, 120000);

  it('shows the eye the star as a disc of its true size that carries its irradiance', async () => {
    const fov = 2;
    const W = 96;
    const img = await draw([{ kind: 'plate', at: [0, -50, 0], size: 0.001, material: LAMBERT }], stage({ eye: [0, 0, 0], target: WHITE_STAR.dir, up: [0, 0, 1], fov, aspect: 1 }), { width: W, height: W, spp: 16 });
    const th = Math.tan((fov * Math.PI) / 360);
    let E = 0;
    let solid = 0;
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const sx = (((x + 0.5) / W) * 2 - 1) * th;
      const sy = (((y + 0.5) / W) * 2 - 1) * th;
      const c = 1 / Math.sqrt(1 + sx * sx + sy * sy);
      const dw = ((2 * th) / W) ** 2 * c ** 3;
      const L = img.rgb[(y * W + x) * 3];
      E += L * dw * c;
      solid += (L / (BENCH_SUN / (Math.PI * Math.sin(SPACE.sunRadius) ** 2))) * dw;
    }
    expect(E / BENCH_SUN).toBeCloseTo(1, 2);
    // (its solid angle, π θ²: the Sun's 0.533° across)
    expect((2 * Math.sqrt(solid / Math.PI) * 180) / Math.PI).toBeCloseTo(0.533, 2);
  }, 60000);

  it('casts a straight edge’s shadow with the soft edge the disc’s size gives', async () => {
    const gap = 1;
    const win = 0.04;
    const W = 64;
    const img = await draw(
      [
        { kind: 'plate', at: [0, 0, 0], size: 4, normal: [0, 1, 0], material: LAMBERT },
        { kind: 'plate', at: [-1, gap, 0], size: 2, normal: [0, 1, 0], material: { ...LAMBERT, base: [0, 0, 0] } },
      ],
      stage({ eye: [0, 0.5, 0], target: [0, 0, 0], up: [0, 0, 1], fov: (2 * Math.atan(win / 2 / 0.5) * 180) / Math.PI, aspect: 1, star: { ...WHITE_STAR, dir: [0, 1, 0] } }),
      { width: W, height: 1, spp: 1024 },
    );
    const row = Array.from({ length: W }, (_, x) => lum(img, x));
    const full = Math.max(...row);
    const xs = row.map((v) => v / full);
    const lo = xs[0] < xs[W - 1] ? xs : xs.slice().reverse();
    expect(lo[0]).toBeLessThan(1e-3);
    const at = (f) => {
      const i = lo.findIndex((v) => v > f);
      return i - 1 + (f - lo[i - 1]) / (lo[i] - lo[i - 1]);
    };
    // (a disc sliding out from behind a straight edge: 10 % to 90 % of its area is 0.687 of its width)
    const width = ((at(0.9) - at(0.1)) * win) / W;
    expect(width / (0.687 * penumbraWidth(gap, SPACE.sunRadius))).toBeCloseTo(1, 1);
  }, 60000);

  it('fills a face turned to a lit planet with no more than planetIrradiance, and no less than a far sphere’s two thirds', async () => {
    const st = stageOf({ box: [[-0.5, -0.5, -0.5], [0.5, 0.5, 0.5]], light: 'planet' });
    const p = LIGHTS.planet.planet;
    const img = await draw([{ kind: 'plate', at: [0, 0, 0], size: 0.5, normal: p.dir, material: LAMBERT }], { ...st, centre: [0, 0, 0], scale: 1, eye: p.dir.map((v) => v * 2), fov: 3 }, { width: 8, height: 8, spp: 512 });
    const d = Math.hypot(...st.planet.centre);
    const bound = planetIrradiance({ sun: luma(st.star.colour.map((c, i) => c * st.planet.colour[i])) * BENCH_SUN, albedo: st.planet.albedo, r: st.planet.radius, d });
    const got = meanOf(img) * Math.PI;
    expect(got).toBeLessThan(bound);
    expect(got).toBeGreaterThan(FAR_SPHERE * bound);
  }, 60000);

  it('looks the sky up where three’s equirectangular lookup does', async () => {
    // a sky black but for one lit texel, seen straight on: +x is the middle column, −z a quarter turn before it,
    // +y the top row (rows from the top, as an .hdr has them)
    const w = 8;
    const h = 4;
    const texel = (x, y) => {
      const data = new Float32Array(w * h * 3);
      data.fill(1, (y * w + x) * 3, (y * w + x) * 3 + 3);
      return { w, h, data };
    };
    const dirOf = (x, y) => {
      const u = (x + 0.5) / w;
      const v = (y + 0.5) / h;
      const lat = (0.5 - v) * Math.PI;
      const lon = (u - 0.5) * 2 * Math.PI;
      return [Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)];
    };
    expect(dirOf(4, 2)[0]).toBeGreaterThan(0.8);
    for (const [x, y] of [[4, 1], [2, 2], [7, 2], [0, 1]]) {
      const hidden = [{ kind: 'plate', at: [0, -50, 0], size: 0.001, material: LAMBERT }];
      const st = stage({ eye: [0, 0, 0], target: dirOf(x, y), up: [0, 1, 0], fov: 4, aspect: 1, star: { ...WHITE_STAR, irradiance: 0 } });
      const on = await draw(hidden, st, { width: 2, height: 2, spp: 4 }, texel(x, y));
      const off = await draw(hidden, st, { width: 2, height: 2, spp: 4 }, texel((x + 3) % w, y));
      expect(meanOf(on), `${x},${y}`).toBeGreaterThan(0.9);
      expect(meanOf(off), `${x},${y} beside`).toBeLessThan(0.1);
    }
  }, 60000);

  it('lets the star through a canopy by as much as the canopy lets the eye through', async () => {
    // a plate under a pane of coverage 0.25: three quarters of the star reaches it
    const pane = (alpha) => {
      const mesh = meshOf([
        { kind: 'plate', at: [0, 0, 0], size: 4, normal: [0, 1, 0], material: LAMBERT },
        { kind: 'plate', at: [0, 1, 0], size: 4, normal: [0, 1, 0], material: { base: [0, 0, 0], metal: 0, rough: 1, f0: 0 } },
      ]);
      Object.assign(mesh.materials[1], { alpha, blend: alpha < 1 });
      return render(sceneOf({ mesh, stage: stage({ eye: [0.4, 0.5, 0], target: [0, 0, 0], up: [0, 0, 1], fov: 3, star: { ...WHITE_STAR, dir: [0, 1, 0] } }) }), { width: 8, height: 8, spp: 512, workers: 1 });
    };
    expect(meanOf(await pane(1))).toBeLessThan(1e-4);
    expect(meanOf(await pane(0.25)) / (BENCH_SUN / Math.PI)).toBeCloseTo(0.75, 1);
  }, 60000);
});
