import { describe, expect, it, vi } from 'vitest';
import { ShaderLib } from 'three';
import { planetSpecOf } from './planets';
import { astraSurface, localPhase, scanFor } from './astraSurface';
import { groundMaterial } from '../../../lib/three/groundLook';
import { siteOf } from './ground';
import { teachShade } from './flightShade';
import { leafLight } from './horizon';
import { planetField } from '../../../lib/land/flight/field';
import { makeLeaf } from '../../../lib/land/flight/leafMesh';
import { leafOf } from '../../../lib/land/flight/quadtree';
import { sphereField } from '../../../lib/land/flight/sphereField';
import { chartOf } from '../../../lib/land/flight/sphere';

const planet = planetSpecOf('e:1,0:6:0');
function prepare(spec, load) {
  const site = siteOf(spec);
  site.ground.detail = null;
  const { material } = groundMaterial(site, { biome: true });
  const layer = astraSurface(material, spec, { tier: 'high', scans: scanFor(spec, 'high', false), load });
  teachShade(material, { horizon: true });
  const shader = { ...ShaderLib.standard, uniforms: {} };
  material.onBeforeCompile(shader);
  return { layer, shader, material };
}

describe('Astra generated land', () => {
  it('dresses all eleven seeded solid worlds while leaving their plane coordinates intact', async () => {
    for (const [system, count] of [[0, 7], [1, 3], [2, 3]]) {
      for (let i = 0; i < count; i++) {
        const spec = planetSpecOf(`e:1,0:${system}:${i}`);
        const scans = scanFor(spec, 'ultra', false);
        if (spec.soft) {
          expect(scans).toBeNull();
          continue;
        }
        expect(spec.round).toBeNull();
        expect(scans).toHaveLength(2);
        const site = siteOf(spec);
        site.ground.detail = null;
        const { material } = groundMaterial(site, { biome: false });
        const layer = astraSurface(material, spec, { tier: 'ultra', scans, load: async () => ({}) });
        const shader = { ...ShaderLib.standard, uniforms: {} };
        material.onBeforeCompile(shader);
        await layer.ready;
        expect(shader.uniforms.asScan.value).toBeTruthy();
        expect(shader.uniforms.asFinish.value).toBeTruthy();
        expect(material.defines.AS_SCANNED).toBe(1);
        layer.dispose();
        material.dispose();
      }
    }
  });

  it('keeps template worlds, soft cloud decks, touch and lower tiers out of the 4K download', () => {
    expect(scanFor(planetSpecOf('hoth'), 'ultra', false)).toBeNull();
    expect(scanFor({ ...planet, soft: true }, 'ultra', false)).toBeNull();
    expect(scanFor(planet, 'ultra', true)).toBeNull();
    expect(scanFor(planet, 'mid', false)).toBeNull();
    expect(scanFor(planet, 'low', false)).toBeNull();
    expect(scanFor(planet, 'high', false)).toEqual(['forestfloor','forestnormal']);
    expect(scanFor({ ...planet, type: 'lava' }, 'high', false)).toEqual(['melt','meltgrain']);
    expect(scanFor({ ...planet, type: 'desert' }, 'ultra', false)).toEqual(['strata','stratanormal']);
  });

  it('preserves the biome and horizon shaders, loads exactly the selected pair, and keeps its origin steady', async () => {
    const load = vi.fn(async (url) => url);
    const { layer, shader, material } = prepare(planet, load);
    await layer.ready;
    expect(load).toHaveBeenCalledTimes(2);
    expect(shader.vertexShader).toContain('vClimate = aClimate');
    expect(shader.vertexShader).toContain('vTint = aTint');
    expect(shader.vertexShader).toContain('vFlightLight = aLight');
    expect(shader.fragmentShader).toContain('void asStone(');
    expect(material.defines.AS_FOREST).toBe(1);
    expect(shader.fragmentShader).toContain('vec4 stand = gTex(place/256.');
    expect(shader.fragmentShader).toContain('vec4 crown = gTex(place/32.');
    expect(shader.fragmentShader.indexOf('base = mix(base,stone,ledge')).toBeLessThan(shader.fragmentShader.indexOf('float frost ='));
    expect(shader.fragmentShader).toContain('vec2 asCloudUV(');
    expect(shader.fragmentShader).toContain('totalEmissiveRadiance += asGlow;');
    expect(shader.fragmentShader).toContain('directLight.color *= vFlightLight.x;');
    expect(shader.uniforms.asFinish.value).toBe('/astra/forestnormal.webp');
    for (const x of [0,50000,-100000,150000]) {
      layer.set(4,[x,0,-x]);
      const [a,b,,weight] = shader.uniforms.asChart.value.toArray();
      expect(localPhase(53021.125-x+a)).toBe(localPhase(53021.125));
      expect(localPhase(233.75+x+b)).toBe(localPhase(233.75));
      expect(weight).toBe(1);
    }
    layer.dispose();
    material.dispose();
  });

  it('lands on the analytic material when scans fail and ignores a late download after disposal', async () => {
    const a = prepare(planet, async () => { throw new Error('offline'); });
    const b = prepare(planet, async (s) => s);
    b.layer.dispose();
    for (const { layer, shader, material } of [a,b]) {
      await layer.ready;
      layer.set(1, [0,0,0]);
      expect(shader.uniforms.asChart.value.w).toBe(0);
      expect(shader.uniforms.asScan.value).toBeNull();
      material.dispose();
    }
  });

  it('shares the actual climate sample and a single transferable buffer with the biome tint', () => {
    const field = planetField(planet);
    const chart = chartOf(planet.round.at, planet.round.radius);
    const mesh = makeLeaf(planet,leafOf(6,0,0),{ field,n:9,tier:'high' });
    expect(mesh.climate.buffer).toBe(mesh.tints.buffer);
    expect(mesh.climate.byteOffset).toBe(mesh.tints.byteLength);
    const sphere = sphereField(planet);
    const leaf = leafOf(6,0,0);
    for (let i=0; i<81; ++i) {
      const at = chart.toDir(leaf.x0+(i%9)*mesh.step,leaf.z0+Math.floor(i/9)*mesh.step);
      const [warm,moist] = sphere.climateAt(at);
      expect(mesh.climate[4*i]).toBe(Math.round(255*warm));
      expect(mesh.climate[4*i+1]).toBe(Math.round(255*moist));
      expect(mesh.heights[i]).toBe(Math.fround(sphere.heightAt(at)));
    }
    expect(mesh.climate.slice(4*81,4*82)).toEqual(mesh.climate.slice(0,4));
  });

  it('shades a narrow lee and its cavity between sparse horizon samples at no extra field cost', () => {
    const n = 9;
    const heights = new Float32Array(n*n);
    heights[4*n+4] = 2.5;
    const heightAt = vi.fn(() => 0);
    const args = { leaf: { size:8,x0:0,z0:0 }, n, heights, heightAt, sun: [1,.3,0], every: 4 };
    const plain = leafLight(args);
    const calls = heightAt.mock.calls.length;
    const contact = leafLight({ ...args, contact:true });
    expect(heightAt.mock.calls.length).toBe(calls*2);
    const i = (4*n+3)*2;
    expect(contact[i]).toBeLessThan(plain[i]);
    expect(contact[i+1]).toBeLessThan(plain[i+1]);
    expect(contact.slice(0,2*n)).toEqual(plain.slice(0,2*n));
  });
});
