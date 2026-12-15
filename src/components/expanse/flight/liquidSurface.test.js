import { expect, it, vi } from 'vitest';
import * as T from 'three';
import { createWater } from './water';
import { shoreBand } from './shore';
import { liquidMaps } from './liquidSurface';

const spec = { round: {}, seed: 741, palette: { accent: '#337799', skyLow: '#99aaee', skyHigh: '#224477' } };
const make = (kind, extra = {}) => ({ ...spec, water: { kind, level: 0, ...extra } });
function compile(material) {
  const sh = { ...T.ShaderLib.standard, uniforms: {} };
  material.onBeforeCompile(sh);
  return sh;
}
it('keeps a legacy seeded sea on the spectral sea and its lava on the liquid shader, without changing the waterline', () => {
  for (const kind of ['sea', 'lava']) {
    const old = { ...make(kind), round: null, astra: { jet: .81, gravity: 11 } };
    const w = createWater(new T.Scene(), old, { tier: 'high', touch: false });
    const sh = compile(w.mesh.material);
    expect(sh.fragmentShader).toContain(kind === 'sea' ? 'liquidFresnel' : 'broadSeam');
    expect(old.water.level).toBe(0);
    w.dispose();
  }
});

it('keeps hot seams, chilled edges and reflected light separate from water foam', () => {
  const lava = make('lava');
  const w = createWater(new T.Scene(), lava, { tier: 'ultra', touch: false });
  const sh = compile(w.mesh.material);
  expect(sh.fragmentShader).toContain('lavaSpectrum');
  expect(sh.uniforms.uHull.value.isVector2).toBe(true);
  expect(sh.fragmentShader).not.toContain('whitecap');
  expect(sh.uniforms.uWaterWeather).toBeUndefined();
  expect(sh.uniforms.uContact.value.format).toBe(T.RedFormat);
  expect(sh.fragmentShader).not.toContain('waterPath');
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

it('reads the detail map it is told to, a lighter one on a lighter level', async () => {
  const asked = [];
  const maps = liquidMaps(false, (url) => { asked.push(url); return Promise.resolve(new T.Texture()); }, '/astra/seadetail-1024.webp');
  await maps.ready;
  expect(asked).toEqual(['/astra/seadetail-1024.webp']);
  expect(maps.uniforms.uMapsReady.value).toBe(1);
});
