import { expect, it, vi } from 'vitest';
import * as T from 'three';
import { createWater, FOAM_FROM, waveScale } from './water';
import { shoreBand } from './shore';
import { liquidMaps } from './liquidSurface';

const spec = { round: {}, seed: 741, palette: { accent: '#337799', skyLow: '#99aaee', skyHigh: '#224477' } };
const make = (kind, extra = {}) => ({ ...spec, water: { kind, level: 0, ...extra } });
function compile(material) {
  const sh = { ...T.ShaderLib.standard, uniforms: {} };
  material.onBeforeCompile(sh);
  return sh;
}
it('keeps legacy seeded seas and lava on the shared liquid shader without changing the waterline', () => {
  for (const kind of ['sea', 'lava']) {
    const old = { ...make(kind), round: null, astra: { jet: .81, gravity: 11 } };
    const w = createWater(new T.Scene(), old, { tier: 'high', touch: false });
    const sh = compile(w.mesh.material);
    expect(sh.fragmentShader).toContain(kind === 'sea' ? 'liquidFresnel' : 'broadSeam');
    expect(old.water.level).toBe(0);
    w.dispose();
  }
});
it('adds rolling seas, shore contact and sky reflections only to strong generated flights', () => {
  const sea = make('sea', { chop: .8, deep: '#123456' });
  const w = createWater(new T.Scene(), sea, { tier: 'high', touch: false });
  const sh = compile(w.mesh.material);
  expect(sh.vertexShader).toContain('uSwellA');
  expect(sh.fragmentShader).toContain('liquidFresnel');
  expect(sh.fragmentShader).toContain('whitecap');
  expect(w.mesh.receiveShadow).toBe(true);
  const p = sh.uniforms.uSwellA.value;
  w.place({ x: 499, z: 0 }, [0, 0, 0], 25);
  const phase = p.z + 500 * p.x;
  w.place({ x: 501, z: 0 }, [1000, 0, 0], 25);
  expect(Math.sin(p.z - 500 * p.x)).toBeCloseTo(Math.sin(phase), 6);
  const free = vi.fn();
  sh.uniforms.uContact.value.addEventListener('dispose', free);
  w.dispose();
  expect(free).toHaveBeenCalledOnce();
});

it('keeps hot seams, chilled edges and reflected light separate from water foam', () => {
  const lava = make('lava');
  const w = createWater(new T.Scene(), lava, { tier: 'ultra', touch: false });
  const sh = compile(w.mesh.material);
  expect(sh.fragmentShader).toContain('lavaSpectrum');
  expect(sh.uniforms.uHull.value.isVector2).toBe(true);
  expect(sh.fragmentShader).not.toContain('whitecap');
  expect(sh.uniforms.uWaterWeather).toBeUndefined();
  const bank = new T.MeshStandardMaterial();
  const shore = shoreBand(bank, lava, { tier: 'ultra', touch: false });
  shore.set(25, [50000, 16, -50000]);
  expect(compile(bank).uniforms.uLavaBank.value.x).toBe(-16);
  w.dispose();
  for (const [s, touch] of [[lava, true], [{ ...lava, round: null }, false]]) {
    const plain = createWater(new T.Scene(), s, { tier: 'high', touch });
    expect(compile(plain.mesh.material).fragmentShader).toBe(T.ShaderLib.standard.fragmentShader);
    plain.dispose();
  }
});

it('raises wind-driven whitecaps and stirs up silt without moving a crest or changing the mean level', () => {
  const sea = { ...make('sea', { chop: .21 }), astra: { gravity: 10 } };
  const w = createWater(new T.Scene(), sea, { tier: 'high', touch: false });
  const material = w.mesh.material;
  const { uniforms: u, fragmentShader } = compile(material);
  const place = weather => w.place({ x: 80, z: -20 }, [0, 3, 0], 71, weather);
  place();
  const calm = u.uSwellA.value.clone();
  const drift = u.uAdvection.value.clone();
  expect(u.uFoamChop.value).toBeLessThan(FOAM_FROM);
  place({ wind: .9, wet: .68, runoff: .72, snow: .2, dust: .13 });
  expect(u.uSwellA.value.w).toBeGreaterThan(calm.w);
  expect(u.uSwellA.value.z).toBe(calm.z);
  expect(u.uAdvection.value).toEqual(drift);
  expect(w.mesh.position.y).toBe(-3);
  expect(u.uChop.value).toBeGreaterThan(FOAM_FROM);
  expect(u.uFoamChop.value).toBe(u.uChop.value);
  expect(material.normalScale.x).toBeCloseTo(waveScale(u.uChop.value));
  expect(u.uWaterWeather.value.toArray()).toEqual([.68, .2, .72, .13]);
  expect(fragmentShader).toContain('silt');
  place();
  expect(u.uSwellA.value).toEqual(calm);
  expect(u.uFoamChop.value).toBe(sea.water.chop);
  expect(u.uWaterWeather.value.toArray()).toEqual([0, 0, 0, 0]);
  w.dispose();
});

it('installs the terrain cache’s paired maps together and ignores late and failed loads', async () => {
  const jobs = [];
  const load = (url) => new Promise((ok, fail) => jobs.push({ url, ok, fail }));
  const maps = liquidMaps(true, load);
  const a = new T.Texture(), b = new T.Texture();
  const free = vi.spyOn(a, 'dispose');
  jobs[0].ok(a);
  await Promise.resolve();
  expect(maps.uniforms.uMapsReady.value).toBe(0);
  jobs[1].ok(b);
  await maps.ready;
  expect(maps.uniforms.uMapsReady.value).toBe(1);
  expect(maps.uniforms.uLiquidDetail.value).toBe(a);
  expect(maps.uniforms.uMeltGrain.value).toBe(b);
  maps.dispose();
  expect(free).not.toHaveBeenCalled();
  const late = liquidMaps(false, load);
  late.dispose();
  jobs[2].ok(a);
  await late.ready;
  expect(late.uniforms.uMapsReady.value).toBe(0);
  const failed = liquidMaps(true, load);
  jobs[3].ok(a);
  jobs[4].fail();
  await failed.ready;
  expect(failed.uniforms.uLiquidDetail.value).not.toBe(a);
  expect(free).not.toHaveBeenCalled();
  expect(failed.uniforms.uMapsReady.value).toBe(0);
});

it('slows swell on a low-gravity world without altering mean water level', () => {
  const measure = gravity => {
    const sea = { ...make('lake', { chop: .4 }), astra: { gravity } };
    const w = createWater(new T.Scene(), sea, { tier: 'high', touch: false });
    w.place({ x: 0, z: 0 }, [0, 2, 0], 1);
    expect(w.mesh.position.y).toBe(-2);
    const z = compile(w.mesh.material).uniforms.uSwellA.value.z;
    w.dispose();
    return z;
  };
  expect(measure(2)).toBeCloseTo(measure(8) / 2);
});

it('reads physical depth for nearby water while keeping lava on the one-channel contact texture', () => {
  for (const kind of ['sea', 'lake', 'lava']) {
    const w = createWater(new T.Scene(), make(kind, { chop: .37 }), { tier: 'ultra', touch: false });
    const sh = compile(w.mesh.material);
    expect(sh.uniforms.uContact.value.format).toBe(kind === 'lava' ? T.RedFormat : T.RGFormat);
    if (kind === 'lava') expect(sh.fragmentShader).not.toContain('waterPath');
    else {
      expect(sh.fragmentShader).toContain('waterPath');
      expect(sh.fragmentShader).toContain('transmittance');
      expect(sh.fragmentShader).toContain('float shore = contact.x');
    }
    w.dispose();
  }
});
