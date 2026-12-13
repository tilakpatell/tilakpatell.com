import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { REACH, shoreBand } from './shore';
import { TILE } from './water';
import { waveMap } from './waveMap';
import { createGround, siteOf } from './ground';
import { teachShade } from './flightShade';
import { fakeWorkers } from './fixtures/ground';
import { STRIP } from './look';
import { groundMaterial as shadeGround } from '../../../lib/three/groundLook';
import { planetSpecOf } from '../../../lib/land/flight/planetSpec';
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

  it('sits at the sea’s level in render space, its lace fixed to the world across a rebase', () => {
    const band = shoreBand(looked(sea), sea, { touch: false });
    const u = band.uniforms;
    // a point of the planet, and where the shader reads the waves for it, in tiles (whole tiles repeat)
    const read = (world, at) => {
      band.set(12.5, at);
      const x = world[0] - at[0], z = world[2] - at[2];
      return [((x / TILE + u.uShoreAt.value.x) % 1 + 1) % 1, ((z / TILE + u.uShoreAt.value.y) % 1 + 1) % 1];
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

  it('leaves the fifty’s ground, the low tier, a touch screen, lava and a swamp as they were', () => {
    const scarif = rosterSpecOf('scarif');
    const cases = [
      [scarif, 'mid', false],
      [scarif, 'ultra', false],
      [rough, 'low', false],
      [rough, 'mid', true],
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
