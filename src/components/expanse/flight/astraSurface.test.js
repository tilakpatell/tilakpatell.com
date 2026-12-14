import { describe, expect, it, vi } from 'vitest';
import { ShaderLib } from 'three';
import { planetSpecOf } from './planets';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { astraSurface, localPhase, scanFor, scanReach, surfaceGrain } from './astraSurface';
import { iceFrame } from './astraGlacier';
import { erosionFrame } from './astraErosion';
import { deepFor } from './astraParallax';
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
// (the erosion field is not waited for by `ready`: a flight's first frame does not hang on it)
const settled = () => new Promise((done) => setTimeout(done));
function prepare(spec, load, tier = 'high') {
  const site = siteOf(spec);
  site.ground.detail = null;
  const { material } = groundMaterial(site, { biome: true });
  const layer = astraSurface(material, spec, { tier, scans: scanFor(spec, tier, false), load });
  teachShade(material, { horizon: true });
  const shader = { ...ShaderLib.standard, uniforms: {} };
  material.onBeforeCompile(shader);
  return { layer, shader, material };
}

describe('Astra generated land', () => {
  it('gives sibling worlds distinct scans, beds and wind even when their old tile salts coincide', () => {
    const sample = (seed, kind = 'mesas') => surfaceGrain({ seed, type: 'rock', character: { kind } });
    const offsets = new Set(), scales = new Set(), bearings = new Set();
    for (let seed = 0; seed < 128; seed++) {
      const { grain, ripple } = sample(seed);
      expect(sample(seed)).toEqual({ grain, ripple });
      offsets.add([grain.x, grain.y].join());
      scales.add(grain.z);
      bearings.add([ripple.x, ripple.y].join());
      expect(grain.w).toBeLessThan(sample(seed, 'ridges').grain.w);
      expect(Math.hypot(ripple.z, ripple.w)).toBeCloseTo(1);
    }
    expect(offsets.size).toBeGreaterThan(120);
    expect(scales.size).toBeGreaterThan(3);
    expect(bearings.size).toBeGreaterThan(90);
  });

  it('wraps on whole triangular cells, palette tiles and ripple cycles across both chart axes', () => {
    for (const type of ['desert', 'forest', 'rock', 'ice', 'lava', 'ocean']) {
      for (let seed = 0; seed < 18; seed++) {
        const { grain, ripple } = surfaceGrain({ type, seed });
        const cells = grain.z * 32768;
        // Rows of the triangular grid shear the column by half a cell.
        expect(Number.isInteger(cells * .5 / 256)).toBe(true);
        expect(grain.z).toBeGreaterThanOrEqual(type === 'forest' ? .25 : .125);
        for (const step of [ripple.x, ripple.y]) {
          expect(Number.isInteger(step * 32768 / 512)).toBe(true);
        }
      }
    }
  });

  it('dresses all eleven solid Expanse roster worlds on their own generated relief', async () => {
    const heights = new Set();
    for (const [system, count] of [[0, 7], [1, 3], [2, 3]]) {
      for (let i = 0; i < count; i++) {
        const spec = planetSpecOf(`e:1,0:${system}:${i}`);
        const scans = scanFor(spec, 'ultra', false);
        if (spec.soft) {
          expect(scans).toBeNull();
          continue;
        }
        expect(spec.round).toBeTruthy();
        const field = sphereField(spec);
        heights.add(field.heightAt([1, 0, 0]));
        expect(scans).toHaveLength(2);
        const site = siteOf(spec);
        site.ground.detail = null;
        const { material } = groundMaterial(site, { biome: true });
        const layer = astraSurface(material, spec, { tier: 'ultra', scans, load: async () => ({}) });
        const shader = { ...ShaderLib.standard, uniforms: {} };
        material.onBeforeCompile(shader);
        await layer.ready;
        expect(shader.uniforms.asScan.value).toBeTruthy();
        expect(shader.uniforms.asFinish.value).toBeTruthy();
        expect(material.defines.AS_SCANNED).toBe(1);
        expect(shader.vertexShader).toContain('vTint = aTint');
        layer.dispose();
        material.dispose();
      }
    }
    expect(heights.size).toBe(11);
  });

  it('keeps template worlds and soft cloud decks out of the scans, and gives every level the pair at its own size', () => {
    expect(scanFor(planetSpecOf('hoth'), 'ultra', false)).toBeNull();
    expect(scanFor({ ...planet, soft: true }, 'ultra', false)).toBeNull();
    expect(scanFor(planet, 'high', false)).toEqual(['forestfloor','forestnormal']);
    expect(scanFor({ ...planet, type: 'lava' }, 'high', false)).toEqual(['melt','meltgrain']);
    expect(scanFor({ ...planet, type: 'desert' }, 'ultra', false)).toEqual(['strata','stratanormal']);
    // Mid and Low draw the same maps two and three mips down (1024 and 512, lib/detail.js's sizes).
    expect(scanFor(planet, 'mid', false)).toEqual(['forestfloor-md','forestnormal-md']);
    expect(scanFor(planet, 'low', false)).toEqual(['forestfloor-sm','forestnormal-sm']);
    expect(scanFor({ ...planet, type: 'lava' }, 'low', false)).toEqual(['melt-sm','meltgrain-sm']);
    expect(scanFor({ ...planet, type: 'ice' }, 'mid', false)).toEqual(['strata-md','stratanormal-md']);
    // A tablet never takes the 4096 pair, whatever its level.
    expect(scanFor(planet, 'ultra', true)).toEqual(['forestfloor-md','forestnormal-md']);
    expect(scanFor(planet, 'high', true)).toEqual(['forestfloor-md','forestnormal-md']);
    expect(scanFor(planet, 'low', true)).toEqual(['forestfloor-sm','forestnormal-sm']);
  });

  it('ships every map a level can ask for, each the size its name says and never larger than its master', async () => {
    const sizes = { '': 4096, '-md': 1024, '-sm': 512 };
    for (const type of ['forest', 'lava', 'rock']) {
      for (const [tier, touch] of [['ultra', false], ['high', false], ['mid', false], ['low', false], ['high', true]]) {
        for (const name of scanFor({ ...planet, type }, tier, touch)) {
          const tag = /-(md|sm)$/.exec(name)?.[0] ?? '';
          const meta = await sharp(resolve('public/astra', name + '.webp')).metadata();
          expect([name, meta.width, meta.height]).toEqual([name, sizes[tag], sizes[tag]]);
        }
      }
    }
  });

  it('wears the same ground on Low as on Ultra, its scans fading out sooner', async () => {
    const reach = {};
    for (const tier of ['low', 'mid', 'high', 'ultra']) {
      const { layer, shader, material } = prepare(planet, async (url) => url, tier);
      expect(layer, tier).not.toBeNull();
      await layer.ready;
      expect(shader.uniforms.asScan.value).toBe('/astra/' + scanFor(planet, tier, false)[0] + '.webp');
      expect(material.defines.AS_SCANNED).toBe(1);
      expect(material.defines.AS_GLACIER).toBe(1);
      expect(shader.fragmentShader).toContain('void asStone(');
      expect(shader.fragmentShader).toContain('smoothstep(120.*asReach, 780.*asReach, distanceM)');
      reach[tier] = shader.uniforms.asReach.value;
      expect(reach[tier]).toBe(scanReach(tier));
      layer.dispose();
      material.dispose();
    }
    expect(reach.low).toBeGreaterThan(0.3);
    expect(reach.low).toBeLessThan(reach.mid);
    expect(reach.mid).toBeLessThan(reach.high);
    expect(reach.high).toBe(1);
    expect(reach.ultra).toBe(1);
  });

  it('preserves the biome and horizon shaders, loads exactly the selected pair, its height and the erosion field, and keeps its origin steady', async () => {
    const load = vi.fn(async (url) => url);
    const { layer, shader, material } = prepare(planet, load);
    await layer.ready;
    await settled();
    expect(load.mock.calls.map(([url]) => url).sort()).toEqual(['/astra/forestfloor.webp', '/astra/forestheight.webp', '/astra/forestnormal.webp', '/astra/relief.webp']);
    expect(material.defines.AS_ERODED).toBe(1);
    expect(shader.fragmentShader).toContain('vec4 asErosion(vec2 local, float px)');
    expect(shader.fragmentShader).toContain('+ asWorn;');
    expect(shader.vertexShader).toContain('vClimate = aClimate');
    expect(shader.vertexShader).toContain('vTint = aTint');
    expect(shader.vertexShader).toContain('vFlightLight = aLight');
    expect(shader.fragmentShader).toContain('void asStone(');
    expect(shader.fragmentShader).toContain('ivec2(asGrain.xy)');
    expect(shader.fragmentShader).toContain('float scale = asGrain.z;');
    expect(shader.fragmentShader).toContain('vec2 across = asRipple.zw;');
    expect(shader.fragmentShader).not.toContain('xz / 40.0');
    expect(shader.fragmentShader).not.toContain('xz / 7.0');
    expect(shader.uniforms.asGrain.value).toEqual(surfaceGrain(planet).grain);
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

  it('lays the erosion field by the whole chart, brings it in once it is here, and draws each level’s own copy', async () => {
    for (const [tier, name] of [['ultra', 'relief'], ['high', 'relief'], ['mid', 'relief-md'], ['low', 'relief-sm']]) {
      const load = vi.fn(async (url) => ({ url }));
      const { layer, shader, material } = prepare(planet, load, tier);
      // (before the map is in, the field leans nothing)
      layer.set(0, [0, 0, 0]);
      expect(shader.uniforms.asErode.value.w).toBe(0);
      await layer.ready;
      await settled();
      expect(shader.uniforms.asRelief.value).toEqual({ url: `/astra/${name}.webp` });
      const frame = erosionFrame(planet);
      expect(shader.uniforms.asErode.value.toArray().slice(0, 3)).toEqual([frame.radius, frame.periods, frame.metres]);
      expect(shader.uniforms.asGlobe.value.elements).toEqual(frame.globe);
      // The scans wrap every 32,768 m; the sphere is found from the place itself.
      layer.set(10, [40000.25, 12, -70000.5]);
      expect(shader.uniforms.asChart.value.x).toBe(localPhase(40000.25));
      expect(shader.uniforms.asSpot.value.toArray()).toEqual([40000.25, -70000.5]);
      expect(shader.uniforms.asErode.value.w).toBe(0);
      layer.set(10.5, [40000.25, 12, -70000.5]);
      expect(shader.uniforms.asErode.value.w).toBe(0.5);
      layer.set(12, [40000.25, 12, -70000.5]);
      expect(shader.uniforms.asErode.value.w).toBe(1);
      layer.dispose();
      material.dispose();
    }
    // a flight whose field never comes keeps the ground it has
    const { layer, shader, material } = prepare(planet, async (url) => { if (url.includes('relief')) throw new Error('offline'); return url; });
    await layer.ready;
    await settled();
    layer.set(5, [0, 0, 0]);
    expect(shader.uniforms.asRelief.value).toBeNull();
    expect(shader.uniforms.asErode.value.w).toBe(0);
    layer.dispose();
    material.dispose();
  });

  it('digs the scans’ own relief on every level, deeper searched on the stronger, and shades it by the sun', async () => {
    const steps = {};
    for (const tier of ['low', 'mid', 'high', 'ultra']) {
      const { layer, shader, material } = prepare(planet, async (url) => ({ url }), tier);
      const want = deepFor(planet, tier, scanFor(planet, tier, false));
      expect(material.defines.AS_DEEP).toBe(1);
      // no depth until the height is in: the scans lie flat till then
      expect(shader.uniforms.asDeep.value.toArray()).toEqual([0, want.most, want.range, want.steps]);
      await layer.ready;
      await settled();
      expect(shader.uniforms.asHeight.value).toEqual({ url: `/astra/${want.height}.webp` });
      expect(shader.uniforms.asDeep.value.x).toBe(want.share);
      // the sun by day, for the stones' shadows; none by night
      layer.set(1, [0, 0, 0], { sun: { dir: [0.6, 0.64, -0.48] }, clouds: { cover: 0, drift: 0 } });
      expect(shader.uniforms.asSun.value.toArray()).toEqual([0.6, 0.64, -0.48, want.shade]);
      layer.set(2, [0, 0, 0], { sun: { dir: [0.6, -0.2, -0.77] }, clouds: { cover: 0, drift: 0 } });
      expect(shader.uniforms.asSun.value.toArray()).toEqual([0, 0, 0, 0]);
      layer.set(3, [0, 0, 0]);
      expect(shader.uniforms.asSun.value.toArray()).toEqual([0, 0, 0, 0]);
      expect(shader.fragmentShader).toContain('vec2 asDig(vec2 lean, vec3 sun, float deep');
      expect(shader.fragmentShader).toContain('if (deep > 0.) shift = asDig(lean, sun, deep, w, uv, turn, gx, gy, sunk, lit);');
      expect(shader.fragmentShader).toContain('asKey *= lit;');
      steps[tier] = want.steps;
      layer.dispose();
      material.dispose();
    }
    expect(steps.low).toBeLessThan(steps.mid);
    expect(steps.mid).toBeLessThan(steps.high);
    expect(steps.high).toBeLessThan(steps.ultra);
    // the molten scan carries its own height: no file, the scan itself read
    const molten = { ...planet, type: 'lava' };
    const load = vi.fn(async (url) => ({ url }));
    const lava = prepare(molten, load);
    await lava.layer.ready;
    await settled();
    expect(load.mock.calls.map(([url]) => url).filter((u) => u.includes('height'))).toEqual([]);
    expect(lava.shader.uniforms.asHeight.value).toBe(lava.shader.uniforms.asScan.value);
    expect(lava.shader.uniforms.asDeep.value.x).toBe(deepFor(molten, 'high', ['melt', 'meltgrain']).share);
    // a height that never comes leaves the scans flat
    const flat = prepare(planet, async (url) => { if (url.includes('height')) throw new Error('offline'); return { url }; });
    await flat.layer.ready;
    await settled();
    expect(flat.shader.uniforms.asHeight.value).toBeNull();
    expect(flat.shader.uniforms.asDeep.value.x).toBe(0);
    for (const { layer, material } of [lava, flat]) {
      layer.dispose();
      material.dispose();
    }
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

  it('anchors seeded ice streams and crevasse rows to the same chart after each origin shift', () => {
    const axes = new Set();
    for (const seed of [0, .125, 12.98, 81, 242.25, 368.93, 799.1, 1023.5]) {
      const [x, z, rate, temp] = iceFrame({ k: 6, seed, air: .1, temp: 290 });
      expect([rate, temp]).toEqual([0, 0]);
      axes.add([x,z].join());
      for (const m of [x,z]) {
        const shift = m * 32768;
        expect(Number.isInteger(shift / 4096)).toBe(true);
        expect(Number.isInteger(.75 * shift / 1024)).toBe(true);
        expect(Number.isInteger(.75 * shift / 32 / 32)).toBe(true);
      }
    }
    expect(axes.size).toBeGreaterThan(4);
    const wet = { k: 1, seed: 253.5, air: .012, temp: 277 };
    const [, , rate, temp] = iceFrame(wet);
    expect(rate).toBeGreaterThanOrEqual(3.8);
    expect(rate).toBeLessThan(7.2);
    expect(temp).toBe(277);
    expect(iceFrame({ ...wet, air: 0 })[3]).toBe(0);
    expect(iceFrame({ ...wet, k: 2 })).toBeNull();
  });

  it('keeps glaciers on the fragment side of generated ice and snowy highlands without requiring a download', async () => {
    const icy = { ...planet, type: 'ice', astra: { ...planet.astra, k: 6, temp: 151 } };
    const offline = async () => null;
    const cold = prepare(icy, offline, 'ultra');
    const mid = prepare(icy, offline, 'mid');
    const wet = prepare(planet, offline);
    await Promise.all([cold.layer.ready, wet.layer.ready]);
    expect(cold.material.defines.AS_GLACIER).toBe(1);
    expect(cold.shader.uniforms.asIce.value.z).toBe(0);
    expect(wet.shader.uniforms.asIce.value.z).toBeGreaterThan(0);
    expect(cold.shader.uniforms.asScan.value).toBeNull();
    expect(cold.shader.fragmentShader).toContain('asGlacier(place, vGround.y, seaHeight');
    // Mid draws the same glacier: the flow is worked out per pixel, with no download behind it.
    expect(cold.shader.vertexShader).toEqual(mid.shader.vertexShader);
    expect(mid.material.defines.AS_GLACIER).toBe(1);
    expect(mid.shader.uniforms.asIce.value.toArray()).toEqual(cold.shader.uniforms.asIce.value.toArray());
    for (const { layer, material } of [cold, wet, mid]) {
      layer.dispose();
      material.dispose();
    }
  });

  it('separates rainfall, deposited snow, residual wetness and runoff across a freeze and thaw', () => {
    const { layer, shader, material } = prepare(planet, async () => null);
    const { asDeposit, asClimate, asShadow } = shader.uniforms;
    const sky = { sun: { dir: [.5,.5,.3] }, clouds: { drift: .002, cover: .8 } };
    const update = (t, weathering) => layer.set(t, [0,0,0], { ...sky, weathering });
    update(0, { wet:.8, snow:0, runoff:.4, dust:0, rain:.9, temp:9, wind:.7 });
    expect(asShadow.value.w).toBe(.9);
    expect(asDeposit.value.toArray()).toEqual([.8,0,.4,0]);
    update(8, { wet:.65, snow:.26, runoff:.15, dust:0, rain:0, temp:-4, wind:.3 });
    expect(asShadow.value.w).toBe(0);
    expect(asDeposit.value.toArray()).toEqual([.65,.26,.15,0]);
    expect(asClimate.value.y).toBe(-4);
    expect(asClimate.value.z).toBe(.3);
    update(25, { wet:.2, snow:.08, runoff:.35, dust:0, temp:7 });
    expect(asDeposit.value.toArray()).toEqual([.2,.08,.35,0]);
    update(60, { wind:2, wet:-.1, dust:.42, temp:21 });
    expect(asDeposit.value.toArray()).toEqual([0,0,0,.42]);
    expect(asClimate.value.z).toBe(1);
    layer.dispose();
    material.dispose();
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
