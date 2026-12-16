import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { LACE, LACE_FAR, REACH, RUN, UNDER, runOf, shoreAt, shoreBand } from './shore';
import { DRIFT, TILE } from './water';
import { waveMap } from './waveMap';
import { astraSurface, scanFor, soilFor } from './astraSurface';
import { createGround, siteOf } from './ground';
import { teachShade } from './flightShade';
import { fakeWorkers } from './fixtures/ground';
import { STRIP } from './look';
import { groundMaterial as shadeGround } from '../../../lib/three/groundLook';
import { rowSpecOf as planetSpecOf } from '../../../lib/land/flight/planetSpec';
import { lookupOf, randomSystems } from '../../../lib/land/flight/fixtures/generated';
import { planetSpecOf as rosterSpecOf } from '../../../lib/land/flight/fixtures/expanse.js';
import { createOrigin } from '../../../runtime/origin';

const rows = randomSystems(300, 9).flat();
const lookup = lookupOf(rows);
const oceans = rows.filter((r) => r.type === 'ocean').slice(0, 6).map((r) => planetSpecOf(r.id, { expanse: lookup }));
const sea = { ...oceans[0], water: { ...oceans[0].water, chop: 0.4 } };
const rough = { ...oceans[0], water: { ...oceans[0].water, chop: 0.9 } };

// a ground's material as the flight makes it, before the shore
const looked = (spec, tier = 'mid') => {
  const { material } = shadeGround(siteOf(spec), { small: tier === 'low', splat: tier === 'high' || tier === 'ultra', biome: Boolean(spec.round) });
  return material;
};
// what a material's program compiles from (three's own standard shaders, through its hook)
const compiled = (m) => {
  const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  m.onBeforeCompile(sh, null);
  return sh;
};
const fakeRt = () => {
  const workers = fakeWorkers();
  workers.define = () => {};
  return { workers, origin: createOrigin() };
};
const groundOf = (spec, o = {}) => {
  const scene = new THREE.Scene();
  const ground = createGround(scene, { rt: fakeRt(), spec, tier: 'mid', palette: STRIP, kits: () => null, ...o });
  return { ground, material: ground.materials[0] };
};

describe('a generated sea’s shore', () => {
  it('is drawn on the ground, after its look and never in place of it', () => {
    expect(sea.round).toBeTruthy();
    // (the anchor the band is spliced after survives the look's own splices: a change there fails here)
    expect(compiled(looked(sea)).fragmentShader).toContain('#include <normal_fragment_maps>');
    const m = looked(sea);
    expect(shoreBand(m, sea, { touch: false })).not.toBeNull();
    const { fragmentShader: f, uniforms } = compiled(m);
    // the look's own, still there
    for (const mark of ['uWet', 'uLow', 'vGround', 'uScanK', 'uRipple', 'glints off snow']) expect(f, mark).toContain(mark);
    expect(Object.keys(uniforms)).toEqual(expect.arrayContaining(['uWet', 'uNoise', 'uShore', 'uShoreAt', 'uShoreWaves']));
    // and the band's, after the look's ripples' anchor: the sea's own wave texture, no other
    expect(f).toContain('uniform vec4 uShore;');
    expect(f.indexOf('the shore: foam')).toBeGreaterThan(f.indexOf('#include <normal_fragment_maps>'));
    expect(uniforms.uShoreWaves.value).toBe(waveMap());
  });

  it('takes the sun’s own shade after it on the strong tiers, each chain’s lines whole', () => {
    const m = looked(rough, 'high');
    shoreBand(m, rough, { tier: 'high', touch: false });
    expect(teachShade(m, { horizon: true })).toBe(true);
    expect(m.customProgramCacheKey()).toBe(`${looked(rough, 'high').customProgramCacheKey()}|shore|flightShade:horizon`);
    const { fragmentShader: f, vertexShader: v } = compiled(m);
    for (const mark of ['uWet', 'the shore: foam', 'uShoreWaves', 'flightShadowIn', 'vFlightLight']) expect(f, mark).toContain(mark);
    expect(v).toContain('attribute vec2 aLight;');
  });

  it('keys its program on the look’s own key: one for every chop, its own for every look', () => {
    const key = (spec, tier = 'mid') => {
      const m = looked(spec, tier);
      shoreBand(m, spec, { tier, touch: false });
      return m.customProgramCacheKey();
    };
    expect(key(sea)).toBe(`${looked(sea).customProgramCacheKey()}|shore`);
    expect(key(sea)).not.toBe(looked(sea).customProgramCacheKey());
    // (the chop a uniform, never in the text: two seas, one program)
    expect(key(rough)).toBe(key(sea));
    const a = compiled(looked(sea));
    const ma = looked(sea), mb = looked(rough);
    shoreBand(ma, sea, { touch: false });
    shoreBand(mb, rough, { touch: false });
    expect(compiled(ma).fragmentShader).toBe(compiled(mb).fragmentShader);
    expect(compiled(ma).fragmentShader).not.toBe(a.fragmentShader);
    // (the layered look of the strong tiers keeps a program of its own)
    expect(key(sea, 'high')).toBe(`${looked(sea, 'high').customProgramCacheKey()}|shore`);
    expect(key(sea, 'high')).not.toBe(key(sea));
  });

  it('reaches further up the land as the chop rises', () => {
    const calm = shoreBand(looked(sea), { ...sea, water: { ...sea.water, chop: 0 } }, { touch: false });
    const wild = shoreBand(looked(sea), rough, { touch: false });
    expect(calm.uniforms.uShore.value.w).toBeCloseTo(REACH.calm);
    expect(wild.uniforms.uShore.value.w).toBeCloseTo(REACH.calm + REACH.chop * 0.9);
    expect(wild.uniforms.uShore.value.y).toBe(0.9);
  });

  it('reads its waves at a place fixed to the world: at (x, −z) over the tile, drifting, whatever the origin', () => {
    // (the sea itself no longer wears this tile: ./ocean/seaSurface.js's waves are its own. The shore's
    // lace still holds to the world, so a rebase of the origin never slides it along the sand)
    const band = shoreBand(looked(rough), rough, { touch: false });
    const t = 123.4;
    const read = (world, at) => {
      band.set(t, at);
      const rx = world[0] - at[0], rz = world[1] - at[2];
      return [rx / TILE + band.uniforms.uShoreAt.value.x, -rz / TILE + band.uniforms.uShoreAt.value.y];
    };
    for (const world of [[51_300.5, -98_700.25], [50_987.1, -99_012.9]]) {
      const a = read(world, [50_000, 0, -100_000]);
      const b = read(world, [51_000, 0, -99_000]);
      const drifted = [world[0] / TILE + t * DRIFT[0], -world[1] / TILE + t * DRIFT[1]];
      for (let i = 0; i < 2; i++) {
        expect(Math.abs(a[i] - b[i] - Math.round(a[i] - b[i])), `${world} ${i}`).toBeLessThan(1e-6);
        expect(Math.abs(a[i] - drifted[i] - Math.round(a[i] - drifted[i])), `${world} ${i}`).toBeLessThan(1e-6);
      }
    }
  });

  it('moves its lace by whole tiles at a rebase and at the drift’s wrap, never a fraction', () => {
    const whole = (x) => Math.abs(x - Math.round(x)) < 1e-6;
    // the shader's two readings for a render position, by the uniform for (t, at)
    const reads = (world, t, at) => {
      const [u, v] = shoreAt(t, at);
      const sp = [(world[0] - at[0]) / TILE + u, -(world[1] - at[2]) / TILE + v];
      return [sp, [(0.8 * sp[0] + 0.6 * sp[1]) * LACE, (-0.6 * sp[0] + 0.8 * sp[1]) * LACE]];
    };
    const world = [12_345.6, -7_890.1];
    for (const [t0, at0, t1, at1] of [
      [5, [0, 0, 0], 5, [1000, 0, 0]],
      [5, [0, 0, 0], 5, [0, 0, -1000]],
      [5, [49_000, 0, 0], 5, [50_000, 0, 50_000]],
      // (either side of each drift's wrap at 25 tiles)
      [25 / DRIFT[0] - 1e-4, [0, 0, 0], 25 / DRIFT[0] + 1e-4, [0, 0, 0]],
      [25 / DRIFT[1] - 1e-4, [0, 0, 0], 25 / DRIFT[1] + 1e-4, [0, 0, 0]],
    ]) {
      const [a, la] = reads(world, t0, at0);
      const [b, lb] = reads(world, t1, at1);
      const drift = [(t1 - t0) * DRIFT[0], (t1 - t0) * DRIFT[1]];
      for (let i = 0; i < 2; i++) {
        expect(whole(b[i] - a[i] - drift[i]), `crest ${t0} ${at1}`).toBe(true);
        const dl = (i === 0 ? 0.8 * drift[0] + 0.6 * drift[1] : -0.6 * drift[0] + 0.8 * drift[1]) * LACE;
        expect(whole(lb[i] - la[i] - dl), `lace ${t0} ${at1}`).toBe(true);
      }
    }
  });

  it('keeps no foam on a flat seabed a hand under the surface, far from any shore, as on a flat plain over it', () => {
    const chop = 0.72;
    // a beach's slope (1 in 20) keeps its band either side of the waterline
    expect(runOf(0.5, 0.05, chop)).toBe(1);
    expect(runOf(-0.2, 0.05, chop)).toBe(1);
    // flat ground: none over the level, none under it
    for (const above of [0.4, -0.15, -0.5, -0.9]) expect(runOf(above, 0.002, chop), String(above)).toBe(0);
    // under the water the band runs a third as far out as it runs up the land
    const up = RUN.calm + RUN.chop * chop;
    expect(runOf(0.6 * up * 0.05, 0.05, chop)).toBeCloseTo(1);
    expect(runOf((-up * 0.05) / UNDER, 0.05, chop)).toBeCloseTo(0);
    // (and the shader cuts by the same rule)
    const m = looked(rough);
    shoreBand(m, rough, { touch: false });
    expect(compiled(m).fragmentShader).toContain(`(above > 0.0 ? above : -above * ${UNDER.toFixed(1)})`);
  });

  it('fades its lace into the crests before it stops reading it: no ring where the reading ends', () => {
    const m = looked(rough);
    shoreBand(m, rough, { touch: false });
    const f = compiled(m).fragmentShader;
    expect(f).toContain(`if (dist < ${LACE_FAR.toFixed(1)}) lace = mix(`);
    expect(f).toContain(`crest, smoothstep(${(LACE_FAR * 0.8).toFixed(1)}, ${LACE_FAR.toFixed(1)}, dist));`);
  });

  it('sits at the sea’s level in render space, its lace fixed to the world across a rebase', () => {
    const band = shoreBand(looked(sea), sea, { touch: false });
    const u = band.uniforms;
    // a point of the planet, and where the shader reads the waves for it, in tiles (whole tiles repeat)
    const read = (world, at) => {
      band.set(12.5, at);
      const x = world[0] - at[0], z = world[2] - at[2];
      return [((x / TILE + u.uShoreAt.value.x) % 1 + 1) % 1, ((-z / TILE + u.uShoreAt.value.y) % 1 + 1) % 1];
    };
    const world = [123_456.7, 0, -98_765.4];
    const here = read(world, [0, 0, 0]);
    for (const at of [[50_000, 0, -100_000], [1_250_000, 0, 750_000], [-50_000, 0, 50_000]]) {
      const there = read(world, at);
      expect(there[0]).toBeCloseTo(here[0], 4);
      expect(there[1]).toBeCloseTo(here[1], 4);
    }
    band.set(0, [0, 40, 0]);
    expect(u.uShore.value.x).toBe(sea.water.level - 40);
    // (a long flight keeps its fine steps: every uniform small)
    band.set(1e7, [9e6, 0, -9e6]);
    expect(Math.abs(u.uShore.value.z)).toBeLessThan(2 * Math.PI);
    expect(Math.abs(u.uShoreAt.value.x)).toBeLessThan(25);
    expect(Math.abs(u.uShoreAt.value.y)).toBeLessThan(25);
  });

  it('wears the band on the low tier and a touch screen too: the same band, every level', () => {
    for (const [tier, touch] of [['low', false], ['mid', true], ['low', true]]) {
      const band = shoreBand(looked(rough, tier), rough, { tier, touch });
      expect(band, `${tier} ${touch}`).not.toBeNull();
      expect(band.uniforms.uShoreWaves.value).toBe(waveMap());
    }
  });

  it('leaves the fifty’s ground, lava and a swamp as they were', () => {
    const scarif = rosterSpecOf('scarif');
    const cases = [
      [scarif, 'mid', false],
      [scarif, 'ultra', false],
      [{ ...rough, water: { ...rough.water, kind: 'lava' } }, 'mid', false],
      [{ ...rough, water: { ...rough.water, kind: 'swamp' } }, 'mid', false],
      [{ ...rough, water: { kind: 'sea', level: 0 } }, 'mid', false],
      [{ ...rough, round: undefined }, 'mid', false],
    ];
    for (const [spec, tier, touch] of cases) {
      const label = `${spec.id} ${tier} ${touch ? 'touch' : ''} ${spec.water?.kind}`;
      const { ground, material } = groundOf(spec, { tier, touch });
      const plain = looked(spec, tier);
      plain.name = 'flight-ground';
      // Compare with the same planet's terrain before adding its shore.
      astraSurface(plain, spec, { tier, scans: scanFor(spec, tier, touch), soil: soilFor(spec, tier, touch) });
      expect(material.customProgramCacheKey(), label).toBe(plain.customProgramCacheKey());
      expect(compiled(material).fragmentShader, label).toBe(compiled(plain).fragmentShader);
      expect(compiled(material).fragmentShader, label).not.toContain('uShore');
      // (nothing to set each frame: the call is a no-op)
      expect(() => ground.setTime(1, [0, 0, 0]), label).not.toThrow();
      ground.dispose();
    }
  });

  it('is worn by a generated ocean’s ground in the flight, its time set once a frame', () => {
    const { ground, material } = groundOf(rough, { touch: false });
    expect(material.customProgramCacheKey()).toMatch(/\|shore$/);
    const { uniforms } = compiled(material);
    ground.setTime(3, [50_000, 0, 0]);
    expect(uniforms.uShore.value.z).toBeCloseTo(3 * 0.8);
    expect(uniforms.uShore.value.x).toBe(rough.water.level);
    ground.dispose();
  });
});
