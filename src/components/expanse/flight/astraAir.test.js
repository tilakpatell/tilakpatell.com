import { describe, expect, it, vi } from 'vitest';
import { ClampToEdgeWrapping, RepeatWrapping, ShaderLib, Texture } from 'three';
import { groundMaterial } from '../../../lib/three/groundLook';
import { takeAstraMap } from '../../galaxy/shared/astraMaps';
import { weatherFronts } from './astraAir';
import { astraSurface } from './astraSurface';
import { siteOf } from './ground';
import { planetSpecOf } from './planets';
import { createSky } from './sky';
import { skyLookOf } from './skyLook';

const world = planetSpecOf('e:1,0:0:3');
const look = skyLookOf(world);
const renderer = { capabilities: { maxTextureSize: 4096 } };
const native = () => new Texture({ width: 4096, height: 2048 });

describe('Astra weather in flight', () => {
  it('shares the native orbital field across sky, reflections and ground shadows until the final release', async () => {
    const map = native();
    const dispose = vi.spyOn(map, 'dispose');
    const load = vi.fn(async () => map);
    const orbit = takeAstraMap('weather', load);
    const sky = createSky(look, { tier: 'high', renderer, load });
    const site = siteOf(world);
    site.ground.detail = null;
    const { material } = groundMaterial(site, { biome: true });
    const surface = astraSurface(material, world, { tier: 'high', fronts: sky.fronts });
    const shader = { ...ShaderLib.standard, uniforms: {} };
    material.onBeforeCompile(shader);
    await orbit.ready;
    expect(load).toHaveBeenCalledTimes(1);
    expect(load.mock.calls[0][0]).toBe('/astra/weather.webp');
    expect(map.wrapS).toBe(RepeatWrapping);
    expect(map.wrapT).toBe(ClampToEdgeWrapping);
    expect(material.defines.AS_FRONTS).toBe(1);
    expect(sky.mesh.material.defines.AS_FRONTS).toBe(1);
    expect(shader.uniforms.asFronts).toBe(sky.mesh.material.uniforms.asFronts);
    expect(shader.uniforms.asFronts).toBe(sky.envMaterial.uniforms.asFronts);
    expect(shader.uniforms.asFronts.value).toBe(map);
    expect(shader.fragmentShader).toContain('asCoverage(asBank(uNoise,uv,.9)');
    expect(sky.mesh.material.fragmentShader).toContain('asBank(asAtlas,uv,lod)');
    orbit.dispose();
    sky.tick(2);
    sky.tick(2.5);
    expect(shader.uniforms.asFrontGain.value).toBeCloseTo(.4);
    sky.tick(4);
    expect(shader.uniforms.asFrontGain.value).toBe(1);
    surface.dispose();
    material.dispose();
    expect(dispose).not.toHaveBeenCalled();
    sky.dispose();
    sky.mesh.geometry.dispose();
    sky.mesh.material.dispose();
    sky.envMaterial.dispose();
    await Promise.resolve();
    expect(dispose).toHaveBeenCalledOnce();
  });

  it('keeps pressure storms on the same weather field even under clear upper air', async () => {
    const gas = skyLookOf(planetSpecOf('e:1,0:3:5'));
    gas.clouds.cover = 0;
    const front = weatherFronts(gas, { tier: 'ultra', renderer, load: async () => native() });
    await front.ready;
    expect(front.uniforms.asFronts.value.image.width).toBe(4096);
    front.dispose();
  });

  it('does not request the extra map on an unsupported device or a clear airless body', () => {
    const load = vi.fn();
    const options = { tier: 'ultra', renderer, load };
    for (const limits of [{ tier: 'mid' }, { tier: 'low' }, { coarse: true }, { signals: { saveData: true } }, { signals: { phone: true } }, { signals: { memory: 2 } }, { renderer: { capabilities: { maxTextureSize: 2048 } } }]) {
      expect(weatherFronts(look, { ...options, ...limits })).toBeNull();
    }
    expect(weatherFronts({ ...look, astra: null }, options)).toBeNull();
    expect(weatherFronts({ ...look, astra: { ...look.astra, air: 0 } }, options)).toBeNull();
    expect(weatherFronts({ ...look, clouds: { cover: 0 }, astra: { ...look.astra, cloud: 0 } }, options)).toBeNull();
    expect(load).not.toHaveBeenCalled();
  });

  it('retains analytic clouds on failure or a smaller map and discards late arrivals', async () => {
    for (const load of [async () => { throw Error('offline'); }, async () => new Texture({ width: 2048, height: 1024 })]) {
      const fronts = weatherFronts(look, { tier: 'high', renderer, load });
      await fronts.ready;
      fronts.tick(12);
      expect(fronts.uniforms.asFronts.value).toBeNull();
      expect(fronts.uniforms.asFrontGain.value).toBe(0);
      fronts.dispose();
    }
    const map = native();
    const release = vi.spyOn(map, 'dispose');
    const late = weatherFronts(look, { tier: 'high', renderer, load: async () => map });
    late.dispose();
    await late.ready;
    expect(late.uniforms.asFronts.value).toBeNull();
    expect(release).toHaveBeenCalledOnce();
  });
});
