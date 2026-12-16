import { describe, expect, it } from 'vitest';
import { ORBIT_MAP_FIRST, ORBIT_MAP_SIZE, PLANE_WINDOW, RELIEF_GAIN, bakeOrbitMap, bakeOrbitStrip, groundColour, hasFirstMap, orbitMapSize } from './orbitMap';
import { planetField } from './field';
import { astraSpecOf } from './astraSpec';
import { heightOn } from './hosted';
import { chartedAt } from './generated';
import { SLOPE_STEP, sphereField } from './sphereField';
import { dirOfUv, uvOfDir } from './sphere';
import { rowSpecOf as specWith } from './planetSpec';
import { MOONS, lookupOf, randomDirs, randomSystems } from './fixtures/generated';
import { EXPANSE, PLANETS, SAMPLE, planetSpecOf, rowSpecOf } from './fixtures/expanse.js';

// Recorded before moving the 13 Expanse worlds to generated terrain.
// (Recorded again for PR #2947: Hoth's ground palette made near-white for its snow, so its map,
// coloured from that palette, is whiter; no other world's map moved.)
const AUTHORED_ORBIT = 'ee171906';

const rows = randomSystems(40, 6).flat();
const lookup = lookupOf(rows);
const round = rows.filter((r) => ['rock', 'ice', 'ocean', 'forest'].includes(r.type)).slice(0, 4).map((r) => specWith(r.id, { expanse: lookup }));

describe('bakeOrbitMap', () => {
  it('uses Astra’s own heights for an ocean planet and a moon, including the water at the datum', () => {
    const width = 48, height = 24;
    for (const id of ['u1:mw:0:2', 'u1:mw:0:3:0']) {
      const spec = astraSpecOf(id);
      const map = bakeOrbitMap(spec, { width, height });
      let wet = 0;
      for (let i = 0; i < width * height; i++) {
        const dir = dirOfUv((i % width + 0.5) / width, (Math.floor(i / width) + 0.5) / height);
        const h = heightOn(spec.hosted, dir);
        const water = spec.water && h <= spec.water.level;
        if (water) wet++;
        expect(map.rgba[i * 4 + 3]).toBe(water ? 0 : 255);
        expect(map.biome[i]).toBe(0);
      }
      if (spec.water) expect(wet).toBeGreaterThan(0);
      expect(wet).toBeLessThan(width * height);
      expect(map.relief.some((v, i) => i % 4 < 2 && v !== 128)).toBe(true);
      const strip = bakeOrbitStrip(spec, { width, height, start: 7, rows: 4 });
      for (const k of ['rgba', 'relief']) expect(strip[k]).toEqual(map[k].slice(7 * width * 4, 11 * width * 4));
    }
  });

  it('samples the actual land in every high-resolution strip, including the seams and both poles', () => {
    const size = { width: 44, height: 22 };
    for (const spec of [round[0], round[2], rowSpecOf('e:1,0:0:1')]) {
      const reference = bakeOrbitMap(spec, size);
      const all = bakeOrbitStrip(spec, { ...size, start: 0, rows: size.height });
      expect(all.biome).toEqual(reference.biome);
      expect(all.relief).toEqual(reference.relief);
      for (let i = 3; i < all.rgba.length; i += 4) expect(all.rgba[i]).toBe(reference.rgba[i]);
      for (const start of [0, 7, 21]) {
        const rows = Math.min(7, size.height - start);
        const strip = bakeOrbitStrip(spec, { ...size, start, rows });
        for (const k of ['rgba', 'biome', 'relief']) {
          const stride = size.width * (k === 'biome' ? 1 : 4);
          expect(strip[k]).toEqual(all[k].subarray(start * stride, (start + rows) * stride));
        }
      }
    }
  });

  it('can bake a strip directly in texture row order with wet pixels opaque', () => {
    const spec = round.find((x) => x.water) ?? round[0];
    const size = { width: 36, height: 18, start: 3, rows: 7 };
    const source = bakeOrbitStrip(spec, size);
    const ready = bakeOrbitStrip(spec, { ...size, skinReady: true });
    expect(ready.skinReady).toBe(true);
    expect(ready.rgba).toBeInstanceOf(Uint8Array);
    for (let y = 0; y < size.rows; y++) {
      const j = y * size.width;
      const flipped = (size.rows - y - 1) * size.width;
      const row = (a, start, channels) => a.slice(start * channels, (start + size.width) * channels);
      expect(row(ready.biome, flipped, 1)).toEqual(row(source.biome, j, 1));
      expect(row(ready.relief, flipped, 4)).toEqual(row(source.relief, j, 4));
      const colour = Uint8Array.from(row(source.rgba, j, 4), (v, i) => i % 4 === 3 ? 255 - v : v);
      expect(row(ready.rgba, flipped, 4)).toEqual(colour);
    }
  });

  // (its twin: the universe's budget.test.js, 'holds the numbers the lanes read', pins its
  // planetMap to the same literal; neither imports the other, across the island's edge)
  it('is 256 × 128 RGBA unless asked, and 2,048 × 1,024 on high and up, 512 × 256 first', () => {
    const m = bakeOrbitMap(round[0], { width: 32, height: 16 });
    expect(m.rgba).toHaveLength(32 * 16 * 4);
    expect(m.biome).toHaveLength(32 * 16);
    expect(ORBIT_MAP_SIZE).toEqual({ low: [256, 128], mid: [256, 128], high: [2048, 1024], ultra: [2048, 1024] });
    expect(ORBIT_MAP_FIRST).toEqual({ high: [512, 256], ultra: [512, 256] });
    expect(orbitMapSize('high')).toEqual({ width: 2048, height: 1024 });
    expect(orbitMapSize('nonsense')).toEqual({ width: 256, height: 128 });
    // (the first picture as quick as it was: the map the tier had; a tier with no first, its own)
    expect(orbitMapSize('ultra', { first: true })).toEqual({ width: 512, height: 256 });
    expect(orbitMapSize('mid', { first: true })).toEqual({ width: 256, height: 128 });
    expect(hasFirstMap('high')).toBe(true);
    expect(hasFirstMap('mid')).toBe(false);
    expect(hasFirstMap('nonsense')).toBe(false);
  });

  it('is the same bytes twice', () => {
    const a = bakeOrbitMap(round[1], { width: 48, height: 24 });
    expect(a.relief).toBeInstanceOf(Uint8Array);
    expect(a).toEqual(bakeOrbitMap(round[1], { width: 48, height: 24 }));
  });

  it('shows what the ground shows: each texel is the flight’s ground at the chart’s middle there', () => {
    const W = 64, H = 32;
    for (const spec of round) {
      const m = bakeOrbitMap(spec, { width: W, height: H });
      for (let k = 0; k < 12; k++) {
        const i = (k * 37) % W, j = (k * 11 + 3) % H;
        const g = planetField(chartedAt(spec, dirOfUv((i + 0.5) / W, (j + 0.5) / H)));
        // (a texel's grain is its height in metres: its slope is read across it, its marks as a
        // leaf that coarse would carry them)
        const grain = (Math.PI * spec.round.radius) / H;
        const s = Math.max(SLOPE_STEP, grain / 2);
        const gx = (g.heightAt(s, 0) - g.heightAt(-s, 0)) / (2 * s), gz = (g.heightAt(0, s) - g.heightAt(0, -s)) / (2 * s);
        const want = groundColour(spec, { h: g.heightAt(0, 0), slope: 1 - 1 / Math.hypot(1, gx, gz), tint: g.tintAt(0, 0, grain) });
        const at = (j * W + i) * 4;
        expect([...m.rgba.slice(at, at + 3)], `${spec.id} ${i},${j}`).toEqual(want.rgb);
        expect(m.rgba[at + 3]).toBe(want.water ? 0 : 255);
        expect(m.biome[j * W + i]).toBe(g.biomeAt(0, 0));
      }
    }
  });

  it('leans the land toward its tint over the accent’s patches, under the rock', () => {
    // (a forest's ground: its accent's patches cover most of the land, so a tint under them would not show)
    const palette = { low: '#457121', high: '#90b13d', rock: '#31492a', accent: '#67d02d', deep: '#4b681f', hLow: 17, hHigh: 565, rockAt: 0.55, accentCover: 0.62 };
    const spec = { ...round[0], ground: { palette } };
    const tint = [200, 40, 90, 1];
    expect(groundColour(spec, { h: 300, slope: 0, tint }).rgb).toEqual([200, 40, 90]);
    // (half way: between the land's own colour and the tint, in every channel)
    const half = groundColour(spec, { h: 300, slope: 0, tint: [200, 40, 90, 0.5] }).rgb;
    const bare = groundColour(spec, { h: 300, slope: 0 }).rgb;
    for (let k = 0; k < 3; k++) {
      expect(half[k]).toBeGreaterThan(Math.min(bare[k], tint[k]));
      expect(half[k]).toBeLessThan(Math.max(bare[k], tint[k]));
    }
    // (a cliff is its rock, whatever the biome)
    expect(groundColour(spec, { h: 300, slope: 1, tint }).rgb).toEqual(groundColour(spec, { h: 300, slope: 1 }).rgb);
  });

  it('tints a round planet’s land by its biomes, as the ground is tinted', () => {
    const W = 64, H = 32;
    let land = 0, tinted = 0;
    for (const spec of round) {
      const m = bakeOrbitMap(spec, { width: W, height: H });
      const f = sphereField(spec);
      let own = 0;
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const at = (j * W + i) * 4;
        if (m.rgba[at + 3] === 0) continue;
        land++;
        const plain = groundColour(spec, f.sample(dirOfUv((i + 0.5) / W, (j + 0.5) / H))).rgb;
        if (plain.some((v, c) => v !== m.rgba[at + c])) own++;
      }
      expect(own, spec.id).toBeGreaterThan(0);
      tinted += own;
    }
    expect(tinted).toBeGreaterThan(land / 4);
  });

  it('has no seam where it wraps: its last column meets its first as any two neighbours meet', () => {
    const W = 128, H = 64;
    const m = bakeOrbitMap(round[2], { width: W, height: H });
    const px = (i, j) => [...m.rgba.slice((j * W + i) * 4, (j * W + i) * 4 + 3)];
    const apart = (a, b) => Math.max(...a.map((v, c) => Math.abs(v - b[c])));
    let inner = 0, wrap = 0;
    for (let j = 0; j < H; j++) {
      for (let i = 1; i < W; i++) inner = Math.max(inner, apart(px(i - 1, j), px(i, j)));
      wrap = Math.max(wrap, apart(px(W - 1, j), px(0, j)));
    }
    expect(wrap).toBeLessThanOrEqual(inner + 8);
  });

  it('bakes every kind of spec and never throws: the fifty, a moon, a gas giant', () => {
    const gas = specWith(rows.find((r) => r.type === 'gas').id, { expanse: lookup });
    const moon = specWith(MOONS[0].id, { expanse: MOONS });
    for (const spec of [...PLANETS.map((p) => planetSpecOf(p.id)), moon, gas]) {
      const m = bakeOrbitMap(spec, { width: 16, height: 8 });
      expect(m.rgba, spec.id).toHaveLength(16 * 8 * 4);
    }
  });

  // FNV-1a over every colour, biome and relief byte of each 16 × 8 map.
  it('keeps the 37 authored orbit maps byte-identical', () => {
    let h = 0x811c9dc5;
    const authored = PLANETS.filter(({ id }) => !id.startsWith('e:'));
    for (const { id } of authored) {
      const m = bakeOrbitMap(planetSpecOf(id, { handMade: true }), { width: 16, height: 8 });
      for (const bytes of [m.rgba, m.biome, m.relief]) for (let i = 0; i < bytes.length; i++) h = Math.imul(h ^ bytes[i], 0x01000193);
    }
    expect(authored).toHaveLength(37);
    expect((h >>> 0).toString(16).padStart(8, '0')).toBe(AUTHORED_ORBIT);
  });

  it('bakes unique colours for the thirteen historical samples and distinct relief for every solid world', () => {
    const colour = new Set(), relief = new Set();
    for (const { id } of SAMPLE) {
      const spec = rowSpecOf(id);
      const map = bakeOrbitMap(spec, { width: 32, height: 16 });
      colour.add(map.rgba.join(','));
      if (!spec.soft) relief.add(map.relief.join(','));
    }
    expect(colour.size).toBe(13);
    expect(relief.size).toBe(11);
  });

  it('gives the thirteen saved addresses their Astra maps, sharing only when old slots coincide', () => {
    const size = { width: 32, height: 16 };
    const worlds = new Set(), solids = new Set(), colour = new Set(), relief = new Set();
    expect(EXPANSE).toHaveLength(13);
    for (const { id } of EXPANSE) {
      const spec = planetSpecOf(id);
      const map = bakeOrbitMap(spec, size);
      expect(map).toEqual(bakeOrbitMap(astraSpecOf(spec.address), size));
      worlds.add(spec.address);
      colour.add(map.rgba.join(','));
      if (!spec.soft) {
        solids.add(spec.address);
        relief.add(map.relief.join(','));
      }
    }
    expect(colour.size).toBe(worlds.size);
    expect(relief.size).toBe(solids.size);
  });

  it('shows sea where an ocean world has it, and land too', () => {
    const ocean = rows.filter((r) => r.type === 'ocean').map((r) => specWith(r.id, { expanse: lookup }))[0] ?? round.find((s) => s.water);
    const m = bakeOrbitMap(ocean, { width: 64, height: 32 });
    let wet = 0;
    for (let k = 3; k < m.rgba.length; k += 4) if (m.rgba[k] === 0) wet++;
    expect(wet).toBeGreaterThan(0);
    expect(wet).toBeLessThan(64 * 32);
  });

  it('reads the flight’s clear shallows over sand, down to the twelve-metre contact limit', () => {
    const palette = { low: '#b48969', high: '#b48969', accent: '#257c86' };
    const water = { kind: 'sea', level: 7, shallow: '#27a8bc', deep: '#0d253e', clear: 0.78 };
    const spec = { ...round[0], ground: null, palette, water };
    const at = (depth, world = spec) => groundColour(world, { h: water.level - depth, slope: 0 });
    // liquidSurface.js seen straight down, with no foam, weather or reflections.
    // At this clarity the path transmits exp(-0.23 * depth) of the light.
    expect(at(0)).toEqual({ rgb: [180, 137, 105], water: false });
    expect(at(0.5)).toEqual({ rgb: [154, 143, 131], water: true });
    expect(at(2).rgb).toEqual([132, 135, 131]);
    expect(at(12).rgb).toEqual([46, 64, 79]);
    expect(at(90)).toEqual(at(12));
    const turbid = { ...spec, water: { ...water, clear: 0.95 } };
    expect(at(2, turbid).rgb[0]).toBeLessThan(at(2).rgb[0]);
  });

  it('carries different seas into a native 4K row without moving a coastline or changing land', () => {
    const spec = rowSpecOf('e:1,0:0:1'); // Selimo
    const { shallow, deep, clear } = rowSpecOf('e:1,0:1:1').water; // Seritiai
    const size = { width: 4096, height: 2048, start: 1024, rows: 1, skinReady: true };
    const a = bakeOrbitStrip(spec, size);
    const b = bakeOrbitStrip({ ...spec, water: { ...spec.water, shallow, deep, clear } }, size);
    let sea = 0, changed = 0, moved = 0, landChanged = 0;
    for (let k = 0; k < a.rgba.length; k += 4) {
      if (a.rgba[k + 3] !== b.rgba[k + 3]) moved++;
      if (a.rgba[k + 3]) {
        sea++;
        if (Math.abs(a.rgba[k + 2] - b.rgba[k + 2]) > 20) changed++;
      } else {
        for (let i = 0; i < 3; i++) if (a.rgba[k + i] !== b.rgba[k + i]) landChanged++;
      }
    }
    expect(moved).toBe(0);
    expect(landChanged).toBe(0);
    expect(sea).toBeLessThan(size.width);
    expect(changed).toBeGreaterThan(sea / 2);
    expect(a.relief).toEqual(b.relief);
    expect(a.biome).toEqual(b.biome);
  });
});

// the relief: the ground's slope as a normal map's tilt, R east and G north, as the
// galaxy's skins keep theirs (128 flat; under 128 where the ground rises that way)
const tilt = (byte) => (128 - byte) / 127;
const clamp1 = (v) => Math.min(1, Math.max(-1, v));
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => {
  const l = Math.hypot(...a);
  return [a[0] / l, a[1] / l, a[2] / l];
};
// P walked a angle along the great circle toward t (t a unit tangent at P)
const walk = (P, t, a) => norm(add(P.map((v) => v * Math.cos(a)), t, Math.sin(a)));

// SKIN_FRAG's skinUv (the galaxy's bodySkin.js), copied as text: bodySkin.test.js's
// 'reads the map where the bake lays it' holds the shader to this very line
const skinUv = (P) => [Math.atan2(P[2], -P[0]) / 6.2831853, 1 - Math.acos(Math.min(1, Math.max(-1, P[1]))) / 3.14159265];
const round1 = (u) => ((u % 1) + 1) % 1;

describe('the relief', () => {
  it('is flat on a gas giant', () => {
    for (const type of ['gas', 'ringed']) {
      const row = rows.find((r) => r.type === type) ?? rows.find((r) => r.type === 'gas');
      const m = bakeOrbitMap(specWith(row.id, { expanse: lookup }), { width: 16, height: 8 });
      expect(m.relief).toHaveLength(16 * 8 * 4);
      for (let k = 0; k < 16 * 8; k++) expect([...m.relief.slice(k * 4, k * 4 + 4)], `${type} ${k}`).toEqual([128, 128, 128, 255]);
    }
  });

  it('is the height’s slope as a normal’s tilt, east and north, wrapping round', () => {
    const W = 64, H = 32;
    const spec = round[0];
    const R = spec.round.radius;
    const f = sphereField(spec);
    const m = bakeOrbitMap(spec, { width: W, height: H });
    expect(m.relief).toHaveLength(W * H * 4);
    const h = (i, j) => f.sample(dirOfUv((((i % W) + W) % W + 0.5) / W, (j + 0.5) / H)).h;
    let east = 0;
    const cols = [0, 1, 17, 31, 46, 62, 63];
    for (const j of [0, 1, 9, 16, 22, 30, 31]) {
      const lat = Math.PI / 2 - ((j + 0.5) / H) * Math.PI;
      const dE = (2 * Math.PI * R * Math.max(Math.cos(lat), 1e-3)) / W;
      const dN = (Math.PI * R) / H;
      for (const i of cols) {
        const gE = (h(i + 1, j) - h(i - 1, j)) / (2 * dE);
        const gN = j === 0 ? (h(i, 0) - h(i, 1)) / dN : j === H - 1 ? (h(i, j - 1) - h(i, j)) / dN : (h(i, j - 1) - h(i, j + 1)) / (2 * dN);
        const at = (j * W + i) * 4;
        expect(Math.abs(tilt(m.relief[at]) - clamp1(gE * RELIEF_GAIN)), `east at ${i},${j}`).toBeLessThanOrEqual(1 / 127);
        expect(Math.abs(tilt(m.relief[at + 1]) - clamp1(gN * RELIEF_GAIN)), `north at ${i},${j}`).toBeLessThanOrEqual(1 / 127);
        expect([m.relief[at + 2], m.relief[at + 3]]).toEqual([128, 255]);
        if (gE * RELIEF_GAIN > 2 / 127) {
          expect(m.relief[at], `rises east at ${i},${j}`).toBeLessThan(128);
          east++;
        }
      }
    }
    expect(east).toBeGreaterThan(0);
  });

  it('lights a ridge as a ridge: the skin’s decode gives +∇h', () => {
    const W = 64, H = 32;
    const spec = round[0];
    const R = spec.round.radius;
    const f = sphereField(spec);
    const m = bakeOrbitMap(spec, { width: W, height: H });
    const hAt = (d) => f.sample(d).h;
    // the texel tilted most east–west, and the one tilted most north–south, away from the poles
    for (const axis of [0, 1]) {
      let best = null;
      for (let j = 0; j < H; j++) {
        if (Math.abs(90 - ((j + 0.5) / H) * 180) > 60) continue;
        for (let i = 0; i < W; i++) {
          const at = (j * W + i) * 4;
          const t = Math.abs(tilt(m.relief[at + axis]));
          if (!best || t > best.t) best = { i, j, t, at };
        }
      }
      expect(best.t).toBeGreaterThan(0.1);
      const P = dirOfUv((best.i + 0.5) / W, (best.j + 0.5) / H);
      // as SKIN_FRAG decodes it (bodySkin.js), uSkinK.y = uSkinK.z = 1:
      //   g = -(east * n.x + cross(P, east) * n.y * uSkinK.z) * uSkinK.y;
      const n = [m.relief[best.at] / 127.5 - 1, m.relief[best.at + 1] / 127.5 - 1];
      const east = norm([P[2], 0, -P[0]]);
      const north = cross(P, east);
      const g = add(east.map((v) => -v * n[0]), north, -n[1]);
      // the ground's own gradient, from point samples one texel either way along the sphere
      const aE = (2 * Math.PI * Math.cos(((best.j + 0.5) / H - 0.5) * Math.PI)) / W;
      const aN = Math.PI / H;
      const dhE = (hAt(walk(P, east, aE)) - hAt(walk(P, east, -aE))) / (2 * aE * R);
      const dhN = (hAt(walk(P, north, aN)) - hAt(walk(P, north, -aN))) / (2 * aN * R);
      const grad = add(east.map((v) => v * dhE), north, dhN);
      expect(dot(g, grad), `axis ${axis}`).toBeGreaterThan(0);
      expect(dot(g, axis ? north : east) * (axis ? dhN : dhE), `axis ${axis}`).toBeGreaterThan(0);
    }
  });

  it('lays its texels where the skin reads them', () => {
    // the four ways round the equator, then the poles (whose u is any)
    for (const d of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]]) {
      const [u, v] = uvOfDir(d);
      const s = skinUv(d);
      expect(Math.abs(round1(s[0]) - u), `${d}`).toBeLessThan(1e-8);
      expect(Math.abs(s[1] - (1 - v)), `${d}`).toBeLessThan(1e-8);
    }
    expect(skinUv([0, 1, 0])[1]).toBeCloseTo(1, 8);
    expect(skinUv([0, -1, 0])[1]).toBeCloseTo(0, 8);
    for (const d of randomDirs(200, 3)) {
      const [u, v] = uvOfDir(d);
      if (Math.min(u, 1 - u) < 1e-6) continue;
      const s = skinUv(d);
      expect(Math.abs(round1(s[0]) - u), `${d}`).toBeLessThan(1e-8);
      expect(Math.abs(s[1] - (1 - v)), `${d}`).toBeLessThan(1e-8);
    }
    // a 64 × 32 bake's texel (i, j) is read from the skin's texture column i, row 31 − j
    const W = 64, H = 32;
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) {
        const s = skinUv(dirOfUv((i + 0.5) / W, (j + 0.5) / H));
        expect([Math.floor(round1(s[0]) * W), Math.floor(s[1] * H)], `${i},${j}`).toEqual([i, H - 1 - j]);
      }
    }
  });

  it('reads a plane’s window one-sided at its edges, where it does not wrap', () => {
    const W = 32, H = 16;
    const spec = PLANETS.map((p) => planetSpecOf(p.id)).find((s) => !s.round && s.type !== 'gas' && s.type !== 'ringed');
    const g = planetField(spec);
    const m = bakeOrbitMap(spec, { width: W, height: H });
    const xOf = (i) => ((i + 0.5) / W - 0.5) * PLANE_WINDOW;
    const zOf = (j) => ((j + 0.5) / H - 0.5) * (PLANE_WINDOW / 2);
    const dE = PLANE_WINDOW / W, dN = PLANE_WINDOW / (2 * H);
    for (const [i, j] of [[0, 3], [W - 1, 3], [7, 0], [7, H - 1], [12, 8]]) {
      const hx = (k) => g.heightAt(xOf(k), zOf(j));
      const hz = (k) => g.heightAt(xOf(i), zOf(k));
      const gE = i === 0 ? (hx(1) - hx(0)) / dE : i === W - 1 ? (hx(i) - hx(i - 1)) / dE : (hx(i + 1) - hx(i - 1)) / (2 * dE);
      const gN = j === 0 ? (hz(0) - hz(1)) / dN : j === H - 1 ? (hz(j - 1) - hz(j)) / dN : (hz(j - 1) - hz(j + 1)) / (2 * dN);
      const at = (j * W + i) * 4;
      expect(Math.abs(tilt(m.relief[at]) - clamp1(gE * RELIEF_GAIN)), `east at ${i},${j}`).toBeLessThanOrEqual(1 / 127);
      expect(Math.abs(tilt(m.relief[at + 1]) - clamp1(gN * RELIEF_GAIN)), `north at ${i},${j}`).toBeLessThanOrEqual(1 / 127);
    }
  });
});

describe('the lava', () => {
  // every lava planet's bake writes its lava at one red, 0.672 in linear light (its water's
  // colour mixed 0.6 toward its glow). Its twin: the galaxy's bodySkin.test.js, 'lifts an
  // orbit map’s lava over the bloom', holds the orbit skin's glow against this literal
  it('bakes every lava planet’s lava at one red', () => {
    const more = randomSystems(80, 6).flat();
    const lava = more.filter((r) => r.type === 'lava').slice(0, 3).map((r) => specWith(r.id, { expanse: lookupOf(more) }));
    expect(lava).toHaveLength(3);
    const linear = (b) => {
      const c = b / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    for (const spec of lava) {
      const m = bakeOrbitMap(spec, { width: 64, height: 32 });
      let wet = 0;
      for (let k = 0; k < 64 * 32; k++) {
        if (m.rgba[k * 4 + 3] !== 0) continue;
        wet++;
        expect(Math.abs(linear(m.rgba[k * 4]) - 0.672), `${spec.id} ${k}`).toBeLessThanOrEqual(0.002);
      }
      expect(wet, spec.id).toBeGreaterThan(0);
    }
  });
});
