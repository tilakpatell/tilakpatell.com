import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { ATTACHMENT_LIMIT, attachmentCost, buildChain } from './passes';
import { createVolumetrics } from './volumetrics';
import { passesFor, upscaled } from './post';
import { gradeOf } from './grade';
import hoth from './fixtures/hoth.ve.json';

// Every kind builds into a node graph in Node (no GPU: the graph is made,
// not compiled); the browser half is scripts/light-fixture.mjs.
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
const light = new THREE.DirectionalLight();
light.castShadow = true;
const lut = new THREE.Data3DTexture(new Uint8Array(4 * 8 * 8 * 8), 8, 8, 8);
const renderer = { isWebGPURenderer: true };
// (SMAANode loads its two lookup pictures through Image; Node has none)
globalThis.Image ??= class {
  addEventListener() {}
  set src(v) {
    this._src = v;
  }
};

describe('buildChain', () => {
  for (const tier of ['ultra', 'high', 'mid', 'low']) {
    it(`builds ${tier}’s chain`, async () => {
      const passes = passesFor(tier, hoth.sunny, 'webgpu', { scene, camera, light, lut });
      const chain = await buildChain(renderer, passes);
      expect(chain.pipeline.outputNode).toBeTruthy();
      expect(chain.nodes.length).toBeGreaterThan(passes.length - 3);
      chain.dispose();
    });
  }
  it('allows a software surface to request a single-sample scene pass', async () => {
    const chain = await buildChain(renderer, [{ kind: 'render', scene, camera, antialias: false }, { kind: 'output' }]);
    expect(chain.parts.scenePass.options.samples).toBe(0);
    chain.dispose();
  });

  it('builds the volumes into ultra’s chain', async () => {
    const volumetrics = await createVolumetrics(scene, renderer, { tier: 'ultra' });
    const passes = passesFor('ultra', hoth.sunny, 'webgpu', { scene, camera, light, lut, volumetrics });
    expect(passes.map((p) => p.kind)).toContain('volumes');
    const chain = await buildChain(renderer, passes);
    expect(chain.pipeline.outputNode).toBeTruthy();
    chain.dispose();
    volumetrics.dispose();
  });
  it('builds the fog pass: the forward glow, and the media marched where a record turns them on', async () => {
    const interior = passesFor('ultra', hoth.interior, 'webgpu', { scene, camera, light, lut });
    const fog = interior.find((p) => p.kind === 'fog');
    expect(fog).toBeTruthy();
    const chain = await buildChain(renderer, interior);
    expect(chain.pipeline.outputNode).toBeTruthy();
    chain.dispose();
    const withMedia = { ...fog, media: { ...fog.media, media: true, depth: { ...fog.media.depth, extinction: 0.01, scattering: [0.005, 0.006, 0.008] } } };
    const marched = await buildChain(renderer, [{ kind: 'render', scene, camera }, withMedia, { kind: 'output' }]);
    expect(marched.nodes.length).toBeGreaterThan(1);
    marched.dispose();
  });
  it('builds motion blur over the camera’s motion and the cinematic depth of field', async () => {
    const passes = passesFor('high', hoth.sunny, 'webgpu', { scene, camera, light, lut, dof: { focus: 3, aperture: 2, focalLength: 50, maxblur: 4 } });
    expect(passes.map((p) => p.kind)).toEqual(expect.arrayContaining(['dof', 'motionBlur']));
    const chain = await buildChain(renderer, passes);
    expect(chain.pipeline.outputNode).toBeTruthy();
    chain.dispose();
  });
  it('builds the record’s picture: the five Gaussians tinted, the HBAO numbers, the linear tone map before the LUT', async () => {
    const grade = gradeOf(hoth.sunny.record);
    for (const tier of ['ultra', 'high', 'mid', 'low']) {
      const passes = passesFor(tier, hoth.sunny, 'webgpu', { scene, camera, light, lut, grade });
      const chain = await buildChain(renderer, passes);
      expect(chain.pipeline.outputNode).toBeTruthy();
      // (the tone map is the chain's: the pipeline's own transform is off)
      expect(chain.pipeline.outputColorTransform).toBe(false);
      const bloom = chain.nodes.find((n) => n.bloomTintColors);
      expect(bloom.strength.value).toBe(0.1);
      expect(bloom.threshold.value).toBe(0);
      expect(bloom.bloomTintColors[0].toArray()).toEqual([0, 0, 0]);
      expect(bloom.bloomTintColors[4].z * 0.2 * 0.1).toBeCloseTo(0.8148467 * 0.5 * 0.1, 6);
      const ao = chain.nodes.find((n) => n.distanceFallOff);
      if (tier !== 'low') expect([ao.radius.value, ao.scale.value, ao.distanceFallOff.value]).toEqual([1.5, 2, 0.7]);
      chain.dispose();
    }
  });
  it('builds the upscale under the screen: TAAU under TRAA, FSR1 after SMAA where the backend has no TRAA (lane U)', async () => {
    const refs = { scene, camera, light, lut };
    const sizes = (chain) => chain.nodes.map((n) => n.constructor.name);
    const taau = await buildChain(renderer, upscaled(passesFor('ultra', hoth.sunny, 'webgpu', refs), { scale: 0.77 }));
    expect(sizes(taau)).toContain('TAAUNode');
    expect(sizes(taau)).not.toContain('TRAANode');
    const scenePass = taau.nodes.find((n) => n.isPassNode);
    expect(scenePass.getResolutionScale()).toBe(0.77);
    // (TAAU reads the scene's velocity: the pass writes it)
    expect(Object.keys(scenePass.getMRT().outputNodes)).toContain('velocity');
    taau.dispose();
    const fsr = await buildChain(renderer, passesFor('mid', hoth.sunny, 'nodes-webgl', { ...refs, upscale: { scale: 0.67 } }));
    const names = sizes(fsr);
    expect(names.indexOf('FSR1Node')).toBeGreaterThan(names.indexOf('SMAANode'));
    // (SMAA sizes itself from the drawing buffer: held at the scale)
    const smaa = fsr.nodes.find((n) => n.constructor.name === 'SMAANode');
    smaa.setSize(1000, 500);
    expect(smaa._renderTargetEdges.width).toBe(670);
    expect(fsr.nodes.find((n) => n.constructor.name === 'GTAONode').resolutionScale).toBeCloseTo(0.335);
    expect(fsr.pipeline.outputNode).toBe(fsr.nodes.find((n) => n.constructor.name === 'FSR1Node'));
    fsr.dispose();
  });
  it('sharpens after TAAU with RCAS at the pass’s sharpness, the last node of the chain (lane N2)', async () => {
    const passes = upscaled(passesFor('ultra', hoth.sunny, 'webgpu', { scene, camera, light, lut }), { scale: 0.67 });
    const chain = await buildChain(renderer, passes);
    const names = chain.nodes.map((n) => n.constructor.name);
    expect(names.indexOf('SharpenNode')).toBeGreaterThan(names.indexOf('TAAUNode'));
    const sharpen = chain.nodes.find((n) => n.constructor.name === 'SharpenNode');
    expect(chain.pipeline.outputNode).toBe(sharpen);
    expect(sharpen.sharpness.value).toBeCloseTo(-Math.log2(0.332), 6);
    chain.dispose();
  });
  it('draws the scene with no multisampling under TRAA or TAAU, and at the renderer’s own otherwise (lane N2)', async () => {
    const samples = async (passes) => {
      const chain = await buildChain(renderer, passes);
      const n = chain.nodes.find((x) => x.isPassNode).options.samples;
      chain.dispose();
      return n;
    };
    expect(await samples(passesFor('ultra', hoth.sunny, 'webgpu', { scene, camera, light, lut }))).toBe(0);
    expect(await samples(upscaled(passesFor('ultra', hoth.sunny, 'webgpu', { scene, camera, light, lut }), { scale: 0.77 }))).toBe(0);
    // (every level ends in TRAA; a chain on SMAA, the backend without TRAA's, keeps the renderer's own)
    for (const tier of ['high', 'mid', 'low']) expect(await samples(passesFor(tier, hoth.sunny, 'webgpu', { scene, camera, light, lut }))).toBe(0);
    expect(await samples(passesFor('mid', hoth.sunny, 'nodes-webgl', { scene, camera, light, lut }))).toBe(undefined);
  });
  it('under a reversed depth buffer, gives the screen-space passes the standard depth and TRAA the buffer as it is (lane N2)', async () => {
    const reversed = { isWebGPURenderer: true, reversedDepthBuffer: true };
    const chain = await buildChain(reversed, passesFor('ultra', hoth.sunny, 'webgpu', { scene, camera, light, lut }));
    const std = chain.nodes.find((n) => n.isStandardDepth);
    expect(std).toBeTruthy();
    expect(std.renderTarget.texture.type).toBe(THREE.FloatType);
    const scenePass = chain.nodes.find((n) => n.isPassNode);
    const traa = chain.nodes.find((n) => n.constructor.name === 'TRAANode');
    expect(traa.depthTextureNode ?? traa.depthNode).toBe(scenePass.getTextureNode('depth'));
    const gtao = chain.nodes.find((n) => n.constructor.name === 'GTAONode');
    expect(gtao.depthNode).toBe(std);
    chain.dispose();
    // (and none on a standard buffer)
    const plain = await buildChain(renderer, passesFor('ultra', hoth.sunny, 'webgpu', { scene, camera, light, lut }));
    expect(plain.nodes.some((n) => n.isStandardDepth)).toBe(false);
    plain.dispose();
  });
  it('a shader pass still needs the webgl backend; an unknown kind is refused', async () => {
    await expect(buildChain(renderer, [{ kind: 'render', scene, camera }, { kind: 'shader' }])).rejects.toThrow('needs the webgl backend');
    await expect(buildChain(renderer, [{ kind: 'render', scene, camera }, { kind: 'vignette' }])).rejects.toThrow('unknown pass vignette');
    await expect(buildChain(renderer, [{ kind: 'ao' }])).rejects.toThrow('needs a render pass first');
  });
});

describe('the scene pass’s colour targets', () => {
  it('cost under WebGPU’s default limit a sample, by the spec’s byte costs', () => {
    // rgba16f colour, rgba8 normal and diffuse, rg8 metal-rough, rg16f velocity
    const ultra = [{ channels: 4, half: true }, { channels: 4 }, { channels: 4 }, { channels: 2 }, { channels: 2, half: true }];
    expect(attachmentCost(ultra)).toBe(30);
    expect(attachmentCost(ultra)).toBeLessThanOrEqual(ATTACHMENT_LIMIT);
    // the five at four channels each, what a chip refused (a black frame)
    expect(attachmentCost([{ channels: 4, half: true }, { channels: 4 }, { channels: 4 }, { channels: 4 }, { channels: 4, half: true }])).toBe(40);
  });
  it('ultra’s render pass writes two channels for velocity and metal-rough', async () => {
    const passes = passesFor('ultra', hoth.sunny, 'webgpu', { scene, camera, light, lut });
    const chain = await buildChain(renderer, passes);
    const scenePass = chain.nodes.find((n) => n.isPassNode);
    expect(scenePass.getTexture('velocity').format).toBe(THREE.RGFormat);
    expect(scenePass.getTexture('velocity').type).toBe(THREE.HalfFloatType);
    expect(scenePass.getTexture('metalRough').format).toBe(THREE.RGFormat);
    chain.dispose();
  });
});
