import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ChainBloomPass } from '../../lib/three/bloomChain';
import { HouseBloomPass } from '../../lib/three/bloomPass';
import { guard } from '../../lib/three/frameGuard';
import { LENS_V2, MAP_LENS, MSAA_4K, RCAS_STOPS, TRACE_PACE, aberrationFor, bloomSize, createPost, edgeWeight, haloLine, rcasStops, samplesFor, toe } from './post';
import { HoleTracePass } from './holeLens';
import { AGX_GREY, agxToneMap, glareLine } from '../../lib/three/filmTone';
import { CHAIN } from './look';

// (the device's row: High, unless a test says otherwise)
const row = { tier: 'high' };
vi.mock('../../lib/device', async (own) => ({ ...(await own()), budget: () => row }));

// (SMAA's two lookup pictures are images: enough of one for Node)
globalThis.Image ??= class {
  src = '';
};
import { SHADOW } from './holeTrace';

// just enough of a renderer for the composer to be built (nothing is drawn)
const renderer = () => ({
  getPixelRatio: () => 1,
  getSize: (v) => v.set(64, 64),
  getDrawingBufferSize: (v) => v.set(64, 64),
  getContext: () => ({}),
  getRenderTarget: () => null,
  setRenderTarget: vi.fn(),
  setPixelRatio: vi.fn(),
  setSize: vi.fn(),
  capabilities: { isWebGL2: true },
});

const bloomOf = (post) => post.composer.passes.find((p) => p instanceof UnrealBloomPass);
const gradeOf = (post) => post.composer.passes[post.composer.passes.length - 1];

describe('post.lite', () => {
  it('turns bloom off and keeps the grade, the post staying on', () => {
    const post = createPost(renderer(), new THREE.Scene(), new THREE.PerspectiveCamera());
    const bloom = bloomOf(post);
    expect(bloom.enabled).toBe(true);
    post.lite();
    expect(bloom.enabled).toBe(false);
    expect(gradeOf(post).enabled).toBe(true);
    expect(post.on).toBe(true);
    post.lite(); // harmless the second time
    expect(bloom.enabled).toBe(false);
    expect(gradeOf(post).enabled).toBe(true);
    expect(post.on).toBe(true);
  });

  it('leaves flare() nothing to do once bloom is off', () => {
    const post = createPost(renderer(), new THREE.Scene(), new THREE.PerspectiveCamera(), { tone: 'neutral' });
    const bloom = bloomOf(post);
    post.flare(2);
    expect(bloom.strength).toBeCloseTo(1.6);
    post.lite();
    const was = bloom.strength;
    post.flare(3);
    expect(bloom.strength).toBe(was);
  });
});

describe('a scene’s own bloom', () => {
  it('is the map’s when a scene names none, drawn the house’s way (the neutral tone: the picture before v2)', () => {
    const bloom = bloomOf(createPost(renderer(), new THREE.Scene(), new THREE.PerspectiveCamera(), { tone: 'neutral' }));
    expect(bloom).toBeInstanceOf(HouseBloomPass);
    expect([bloom.threshold, bloom.strength, bloom.radius]).toEqual([1.7, 0.8, 0.55]);
    // (the house's knee, a third of the threshold, and its peak; the mips falling by the radius)
    expect(bloom.knee).toBeCloseTo(1.7 / 3, 10);
    expect(bloom.peak).toBe(4);
    expect(bloom.falloff).toBe(null);
    expect(bloom.materialHighPassFilter.fragmentShader).toContain('finite(');
  });

  it('takes the scene’s numbers, its knee and how fast the wide glow falls off', () => {
    const look = { threshold: 1.4, knee: 0.5, strength: 0.5, radius: 0, falloff: [1, 0.6, 0.3, 0.12, 0.04] };
    const post = createPost(renderer(), new THREE.Scene(), new THREE.PerspectiveCamera(), { bloom: look, tone: 'neutral' });
    const bloom = bloomOf(post);
    expect([bloom.threshold, bloom.strength, bloom.radius]).toEqual([1.4, 0.5, 0]);
    expect(bloom.falloff).toEqual([1, 0.6, 0.3, 0.12, 0.04]);
    const bright = bloom.materialHighPassFilter;
    expect(bright.fragmentShader).toContain('uKnee');
    expect(bright.fragmentShader).toContain('finite(');
    expect(bright.uniforms.uKnee.value).toBe(0.5);
    expect(post.bloom.knee).toBe(0.5);
    post.bloom.knee = 0.3;
    expect(bright.uniforms.uKnee.value).toBe(0.3);
  });

  it('flares from the scene’s strength, never past its most', () => {
    const post = createPost(renderer(), new THREE.Scene(), new THREE.PerspectiveCamera(), { bloom: { threshold: 1.4, strength: 0.5, radius: 0, flareMax: 1.25 }, tone: 'neutral' });
    const bloom = bloomOf(post);
    post.flare(2);
    expect(bloom.strength).toBeCloseTo(0.625);
    post.flare(1);
    expect(bloom.strength).toBeCloseTo(0.5);
    post.bloom.strength = 0.4; // (the ?debug panel)
    post.flare(1.2);
    expect(bloom.strength).toBeCloseTo(0.48);
  });

  it('keeps one scene’s panel from moving another’s', () => {
    const a = createPost(renderer(), new THREE.Scene(), new THREE.PerspectiveCamera());
    const b = createPost(renderer(), new THREE.Scene(), new THREE.PerspectiveCamera());
    a.bloom.strength = 0.3;
    b.flare(1);
    expect(bloomOf(b).strength).toBeCloseTo(LENS_V2.bloom.strength);
  });

  it('combines the universe bloom amount with a capped flare and keeps the amount through a toggle', () => {
    const post = createPost(renderer(), new THREE.Scene(), new THREE.PerspectiveCamera(), { chain: true });
    const bloom = post.composer.passes.find((pass) => pass instanceof ChainBloomPass);
    const { strength, veil } = bloom;
    post.bloomAmount(0.5);
    expect(bloom.scale).toBe(0.5);
    post.flare(10);
    expect(bloom.scale).toBeCloseTo(0.5 * CHAIN.flareMax); // (the flare held to the chain's flareMax)
    post.bloomAmount(1.3);
    expect(bloom.scale).toBeCloseTo(1.3 * CHAIN.flareMax);
    expect(bloom.strength).toBe(strength);
    expect(bloom.veil).toBe(veil);
    post.glowing(false);
    expect(bloom.enabled).toBe(false);
    post.bloomAmount(0.5);
    post.glowing(true);
    expect(bloom.enabled).toBe(true);
    expect(bloom.scale).toBe(0.5);
  });
});

describe('the finished render', () => {
  it('dithers in the final pass, and grains only when asked under the neutral tone (the picture before v2)', () => {
    const post = createPost(renderer(), new THREE.Scene(), new THREE.PerspectiveCamera(), { tone: 'neutral' });
    const u = gradeOf(post).uniforms;
    expect(u.tNoise.value).toBeTruthy();
    expect(u.uGrain.value).toBe(0);
    post.grain(0.03);
    expect(u.uGrain.value).toBeCloseTo(0.03);
    post.grain(0);
    expect(u.uGrain.value).toBe(0);
  });

  it('draws the bloom at half the target, capped', () => {
    expect(bloomSize(2560, 1440)).toEqual([640, 360]);
    expect(bloomSize(1280, 720)).toEqual([640, 360]);
    expect(bloomSize(800, 600, { small: true })).toEqual([200, 150]);
    expect(bloomSize(100, 80, { small: true })).toEqual([64, 64]);
  });

  it('aberration is off on low and grows with the rush and a hit', () => {
    expect(aberrationFor({ rush: 1, hit: 1, tier: 'low' })).toBe(0);
    expect(aberrationFor({})).toBeCloseTo(0.0006);
    expect(aberrationFor({ rush: 1 })).toBeCloseTo(0.006);
    expect(aberrationFor({ hit: 1 })).toBeCloseTo(0.004);
    expect(aberrationFor({ base: 0 })).toBe(0);
    expect(aberrationFor({ base: 0, rush: 1 })).toBeCloseTo(0.0054);
  });

  it('opens the exposure where it is asked, 1 by default', () => {
    const post = createPost(renderer(), new THREE.Scene(), new THREE.PerspectiveCamera());
    expect(gradeOf(post).uniforms.uExposure.value).toBe(1);
    post.exposure(1.2);
    expect(gradeOf(post).uniforms.uExposure.value).toBeCloseTo(1.2);
  });

  it('maps the map’s tone through its film when asked, the glare’s line following the exposure', () => {
    const plain = createPost(renderer(), new THREE.Scene(), new THREE.PerspectiveCamera(), { chain: true });
    expect(gradeOf(plain).material.defines.MAP_FILM).toBeUndefined();
    const chainOf = (post) => post.composer.passes.find((p) => p instanceof ChainBloomPass);
    plain.exposure(2);
    expect(chainOf(plain).threshold).toBeCloseTo(1.8);
    const post = createPost(renderer(), new THREE.Scene(), new THREE.PerspectiveCamera(), { chain: true, film: true });
    expect(gradeOf(post).material.defines.MAP_FILM).toBe(1);
    expect(gradeOf(post).material.fragmentShader).toContain('vec3 film(vec3 x)');
    post.exposure(1);
    expect(chainOf(post).threshold).toBeCloseTo(glareLine(1));
    post.exposure(2);
    expect(chainOf(post).threshold).toBeCloseTo(glareLine(1) / 2);
  });

  it('drops the flare at pace step 2 and the aberration at 3, and brings them back', () => {
    const post = createPost(renderer(), new THREE.Scene(), new THREE.PerspectiveCamera());
    const u = gradeOf(post).uniforms;
    post.aberration(0.004);
    expect(post.flareOn).toBe(true);
    post.setLevel(2);
    expect(post.flareOn).toBe(false);
    expect(u.uAberration.value).toBeCloseTo(0.004);
    post.setLevel(3);
    expect(u.uAberration.value).toBe(0);
    post.aberration(0.004); // (held off while the pace is down there)
    expect(u.uAberration.value).toBe(0);
    post.setLevel(0);
    expect(post.flareOn).toBe(true);
    post.aberration(0.004);
    expect(u.uAberration.value).toBeCloseTo(0.004);
  });

  it("draws the passes softer at a lower sharpness, the renderer's own ratio and the canvas left as they are", () => {
    const r = { ...renderer(), getPixelRatio: () => 1.5 };
    const post = createPost(r, new THREE.Scene(), new THREE.PerspectiveCamera());
    post.composer.render = () => {};
    const setRatio = vi.spyOn(post.composer, 'setPixelRatio');
    post.render(800, 600);
    expect(setRatio).toHaveBeenLastCalledWith(1.5);
    post.sharpness = 0.72;
    post.render(800, 600);
    expect(setRatio).toHaveBeenLastCalledWith(1.5 * 0.72);
    expect(post.ratio).toBeCloseTo(1.08);
    expect(r.setPixelRatio).not.toHaveBeenCalled();
    expect(r.setSize).not.toHaveBeenCalled();
  });

  it('resizes the bloom target instead of making a new one', () => {
    const post = createPost(renderer(), new THREE.Scene(), new THREE.PerspectiveCamera());
    const bloom = bloomOf(post);
    post.composer.render = () => {};
    post.render(800, 600);
    post.render(1200, 700);
    expect(bloomOf(post)).toBe(bloom);
  });
});

describe('the temporal resolve (the map’s: lib/three/temporalResolve.js)', () => {
  const names = (post) => post.composer.passes.map((p) => p.constructor.name);

  it('is off by default: the galaxy’s chain has no resolve, and its scene’s pass is not jittered', () => {
    const post = createPost(renderer(), new THREE.Scene(), new THREE.PerspectiveCamera(), { upscale: true, ratio: 1.5, top: () => 1.5 });
    expect(names(post)).not.toContain('TemporalResolvePass');
    expect(post.finish.temporal).toBeUndefined();
  });

  it('sits after the scene and the black hole’s trace and before the cockpit, the bloom and the grade, on the high tier', () => {
    const post = createPost(renderer(), new THREE.Scene(), new THREE.PerspectiveCamera(), { upscale: true, ratio: 1.5, top: () => 1.5, chain: true, temporal: true });
    const n = names(post);
    expect(n.indexOf('TemporalResolvePass')).toBe(n.indexOf('HoleTracePass') + 1);
    expect(n.indexOf('OverPass')).toBe(n.indexOf('TemporalResolvePass') + 1);
    expect(post.finish.temporal).toBe(true);
  });

  it('goes with the visitor’s anti-aliasing off (or the map at its floor), and while another scene is drawn in the first’s place', () => {
    const post = createPost(renderer(), new THREE.Scene(), new THREE.PerspectiveCamera(), { upscale: true, ratio: 1.5, top: () => 1.5, chain: true, temporal: true });
    post.maxSamples(0);
    expect(post.finish.temporal).toBe(false);
    post.maxSamples(Infinity);
    expect(post.finish.temporal).toBe(true);
    post.view(new THREE.Scene(), new THREE.PerspectiveCamera());
    expect(post.finish.temporal).toBe(false);
    post.view(null);
    expect(post.finish.temporal).toBe(true);
    // (a check's before: held off on the same build, and let be again)
    post.holdTemporal(true);
    expect(post.finish.temporal).toBe(false);
    post.holdTemporal(false);
    expect(post.finish.temporal).toBe(true);
  });

  it('runs below the high tier too, its history read more cheaply (every level the same picture, made to run)', () => {
    row.tier = 'mid';
    try {
      const post = createPost(renderer(), new THREE.Scene(), new THREE.PerspectiveCamera(), { upscale: true, ratio: 1.5, top: () => 1.5, chain: true, temporal: true });
      expect(post.finish.temporal).toBe(true);
      expect(post.composer.passes.find((p) => p.constructor.name === 'TemporalResolvePass').material.defines.CHEAP).toBe(1);
    } finally {
      row.tier = 'high';
    }
  });
});

describe('the finish (the map’s: FSR 1 up to a canvas of the screen’s pixels; its numbers are lib/three/finish’s)', () => {
  it('is off by default: the galaxy’s last pass is the plain grade, as it was', () => {
    const post = createPost(renderer(), new THREE.Scene(), new THREE.PerspectiveCamera());
    expect(gradeOf(post).easu).toBeUndefined();
    expect(post.finish.up).toBe(false);
  });

  it('draws sharper than the canvas at the top, folded down by the grade, and brings a softer one up through EASU and RCAS', () => {
    const r = { ...renderer(), getPixelRatio: () => 1 };
    const post = createPost(r, new THREE.Scene(), new THREE.PerspectiveCamera(), { upscale: true, ratio: 1.5, top: () => 1.5 });
    post.composer.render = () => {};
    const grade = gradeOf(post);
    expect(grade.easu.fragmentShader).toContain('lanczos');
    expect(grade.rcas.uniforms.uSharp.value).toBeCloseTo(2 ** -RCAS_STOPS);
    post.render(800, 600);
    expect(post.ratio).toBe(1.5);
    expect(post.finish).toEqual({ up: false, samples: 2, cap: Infinity, smaa: false });
    post.sharpness = 0.6;
    post.render(800, 600);
    expect(post.ratio).toBeCloseTo(0.9);
    expect(post.finish).toEqual({ up: true, samples: 4, cap: Infinity, smaa: false });
    expect([grade.up.graded.width, grade.up.graded.height]).toEqual([720, 540]);
    expect([grade.up.wide.width, grade.up.wide.height]).toEqual([64, 64]); // (the renderer's drawing buffer)
    expect(grade.rcas.uniforms.uSharp.value).toBeCloseTo(2 ** -rcasStops(0.9)); // (brought up a little: sharpened gently)
    post.sharpness = 1;
    post.render(800, 600);
    expect(post.finish.up).toBe(false);
    expect(r.setPixelRatio).not.toHaveBeenCalled();
  });

  it('puts SMAA after the grade on a retina screen, where it takes no samples, and only at the canvas’s own pixels and on High', () => {
    const r = { ...renderer(), getPixelRatio: () => 2 };
    const post = createPost(r, new THREE.Scene(), new THREE.PerspectiveCamera(), { upscale: true, ratio: 2, top: () => 2, smaa: true });
    post.composer.render = () => {};
    post.render(800, 600);
    expect(post.finish).toMatchObject({ up: false, samples: 0, smaa: true });
    expect(post.composer.passes.at(-1).constructor.name).toBe('SMAAPass');
    // (brought up: RCAS is the edge, and the samples come back under 1.75)
    post.sharpness = 0.8;
    post.render(800, 600);
    expect(post.finish).toMatchObject({ up: true, samples: 2, smaa: false });
    // (the galaxy, which doesn't ask, and Mid: none)
    const galaxy = createPost(r, new THREE.Scene(), new THREE.PerspectiveCamera(), { upscale: true, ratio: 2, top: () => 2 });
    galaxy.composer.render = () => {};
    galaxy.render(800, 600);
    expect(galaxy.finish.smaa).toBe(false);
    row.tier = 'mid';
    const mid = createPost(r, new THREE.Scene(), new THREE.PerspectiveCamera(), { upscale: true, ratio: 2, top: () => 2, smaa: true });
    mid.composer.render = () => {};
    mid.render(800, 600);
    expect(mid.finish.smaa).toBe(false);
    row.tier = 'high';
  });

  it('sizes its wide picture again when the canvas comes to its size after the first frame brought up', () => {
    // (the canvas's own 300 × 150 till the page sizes it: a frame brought up before then, and the
    // canvas's drawing buffer sized after it with nothing else changed, kept the 300 × 150 picture
    // and stretched it over the whole screen, grey bands down it)
    const buffer = [300, 150];
    const r = { ...renderer(), getPixelRatio: () => 1, getDrawingBufferSize: (v) => v.set(...buffer) };
    const post = createPost(r, new THREE.Scene(), new THREE.PerspectiveCamera(), { upscale: true, top: () => 1 });
    post.composer.render = () => {};
    post.sharpness = 0.5;
    post.render(1280, 720);
    const grade = gradeOf(post);
    expect([grade.up.wide.width, grade.up.wide.height]).toEqual([300, 150]);
    buffer.splice(0, 2, 1280, 720);
    post.render(1280, 720);
    expect([grade.up.wide.width, grade.up.wide.height]).toEqual([1280, 720]);
    expect([grade.up.graded.width, grade.up.graded.height]).toEqual([768, 432]);
  });

  it('restores upscaling after the adaptive floor without a canvas resize', () => {
    const post = createPost(renderer(), new THREE.Scene(), new THREE.PerspectiveCamera(), { upscale: true });
    post.composer.render = () => {};
    post.sharpness = 0.75;
    post.render(800, 600);
    expect(post.finish.up).toBe(true);
    post.lite({ fold: false });
    post.render(800, 600);
    expect(post.finish.up).toBe(false);
    post.restoreUpscaling();
    post.render(800, 600);
    expect(post.finish.up).toBe(true);
  });

  it('resolves supersampled coverage only for the universe and uses the output pixel size', () => {
    const r = { ...renderer(), getDrawingBufferSize: (v) => v.set(801, 603) };
    const opts = { upscale: true, top: () => 1.25 };
    const post = createPost(r, new THREE.Scene(), new THREE.PerspectiveCamera(), { ...opts, chain: true });
    const grade = gradeOf(post);
    post.composer.render = () => {};
    post.render(801, 603);
    expect(grade.material.defines.UNIVERSE_FOLD).toBe(1);
    expect(grade.uniforms.uFoldTexel.value.toArray()).toEqual([1 / 801, 1 / 603]);
    post.sharpness = 0.8;
    post.render(801, 603);
    expect(grade.uniforms.uFoldTexel.value.toArray()).toEqual([0, 0]);
    const galaxy = createPost(r, new THREE.Scene(), new THREE.PerspectiveCamera(), opts);
    expect(gradeOf(galaxy).material.defines.UNIVERSE_FOLD).toBeUndefined();
  });

  it('takes the visitor’s cap on samples at the next frame', () => {
    const post = createPost({ ...renderer(), getPixelRatio: () => 1 }, new THREE.Scene(), new THREE.PerspectiveCamera(), { upscale: true, top: () => 1 });
    post.composer.render = () => {};
    post.render(400, 300);
    expect(post.finish.samples).toBe(4);
    post.maxSamples(0);
    post.render(400, 300);
    expect(post.finish.samples).toBe(0);
    post.maxSamples(Infinity);
    post.render(400, 300);
    expect(post.finish.samples).toBe(4);
  });

  it('follows the most it may draw at as the visitor moves it', () => {
    let most = 1;
    const post = createPost({ ...renderer(), getPixelRatio: () => 1 }, new THREE.Scene(), new THREE.PerspectiveCamera(), { upscale: true, top: () => most });
    post.composer.render = () => {};
    post.render(400, 300);
    expect(post.ratio).toBe(1);
    most = 2;
    post.render(400, 300);
    expect(post.ratio).toBe(2);
    expect(post.finish.samples).toBe(0);
  });

  it('names its buffers the frame’s to the renderer’s frame guard, whatever their size, and lets go on dispose', () => {
    const r = renderer();
    const g = guard(r);
    const frames = vi.spyOn(g, 'frames');
    const post = createPost(r, new THREE.Scene(), new THREE.PerspectiveCamera(), { upscale: true, top: () => 1.5 });
    const [isFrame] = frames.mock.calls[0];
    expect(isFrame(post.composer.renderTarget1)).toBe(true);
    expect(isFrame(post.composer.renderTarget2)).toBe(true);
    expect(isFrame(new THREE.WebGLRenderTarget(4, 4))).toBe(false);
    const undo = frames.mock.results[0].value;
    expect(typeof undo).toBe('function');
    // (the galaxy's, without the finish, names none, as it never has)
    frames.mockClear();
    createPost(r, new THREE.Scene(), new THREE.PerspectiveCamera());
    expect(frames).not.toHaveBeenCalled();
  });

  it('turns its bloom off and back for the video settings', () => {
    const post = createPost(renderer(), new THREE.Scene(), new THREE.PerspectiveCamera(), { upscale: true });
    const bloom = bloomOf(post);
    post.glowing(false);
    expect(bloom.enabled).toBe(false);
    expect(gradeOf(post).uniforms.uHalo.value).toBe(0); // (no glow drawn: the halation is not read)
    post.flare(2);
    expect(bloom.strength).toBeCloseTo(LENS_V2.bloom.strength);
    post.glowing(true);
    expect(bloom.enabled).toBe(true);
    expect(gradeOf(post).uniforms.uHalo.value).toBe(LENS_V2.halation.strength);
    post.flare(2);
    expect(bloom.strength).toBeCloseTo(2 * LENS_V2.bloom.strength);
  });
});

describe('the toe', () => {
  it('takes what is under 0.02 to black and leaves 0.08 and over as drawn', () => {
    expect(toe(0.02, 0.02, 0.08)).toBe(0);
    expect(toe(0.01, 0.02, 0.08)).toBe(0);
    expect(toe(0.08, 0.02, 0.08)).toBeCloseTo(0.08, 4);
    expect(Math.abs(toe(0.08, 0.02, 0.08) - 0.08) / 0.08).toBeLessThan(0.01);
    expect(toe(0.5, 0.02, 0.08)).toBe(0.5);
  });

  it('is monotone', () => {
    let last = -1;
    for (let l = 0; l <= 0.2; l += 0.001) {
      const v = toe(l, 0.02, 0.08);
      expect(v).toBeGreaterThanOrEqual(last);
      last = v;
    }
  });

  it('is off by default (the galaxy keeps its picture), and the universe map turns it on with its contrast', () => {
    const post = createPost(renderer(), new THREE.Scene(), new THREE.PerspectiveCamera());
    const u = gradeOf(post).uniforms;
    expect(u.uToe.value.toArray()).toEqual([0, 0]);
    expect(u.uContrast.value).toBe(0.07);
    post.setToe(0.02, 0.08);
    post.contrast(0.18);
    expect(u.uToe.value.toArray()).toEqual([0.02, 0.08]);
    expect(u.uContrast.value).toBe(0.18);
  });
});

describe('the soft edge', () => {
  it('is nothing at the centre and whole at a corner, at any aspect', () => {
    for (const aspect of [16 / 9, 1, 9 / 16]) {
      expect(edgeWeight([0.5, 0.5], aspect)).toBe(0);
      expect(edgeWeight([0.6, 0.55], aspect)).toBe(0);
      expect(edgeWeight([0, 0], aspect)).toBe(1);
      expect(edgeWeight([1, 1], aspect)).toBe(1);
    }
  });

  it('is off by default and keeps the visitor’s choice across pace changes', () => {
    const post = createPost(renderer(), new THREE.Scene(), new THREE.PerspectiveCamera());
    const u = gradeOf(post).uniforms;
    expect(u.uDefocus.value).toBe(0);
    post.defocus(1);
    expect(u.uDefocus.value).toBe(1);
    post.lite();
    expect(u.uDefocus.value).toBe(1);
    post.setLevel(3);
    expect(u.uDefocus.value).toBe(1);
    post.defocus(0);
    expect(u.uDefocus.value).toBe(0);
  });
});

// the map's own lens: the toe takes only what's darker than the dark between
// the stars. A rock or a ship in shadow, a planet's night side, sit at 0.01 to
// 0.08 linear (10 to 30 % grey on screen) and must come through as drawn, and
// so must the sky's own blue-black and the faint stars over it, as the Star
// Wars galaxy draws them
describe("the map's lens", () => {
  const [lo, hi] = MAP_LENS.toe;
  // (the sky shader's dark between, sky/shaders.js's and galaxy/sky.js's vec3(0.0035, 0.005, 0.011), as a luminance)
  const dark = 0.2126 * 0.0035 + 0.7152 * 0.005 + 0.0722 * 0.011;
  it('keeps the dark between the stars as the Star Wars galaxy draws it, and blacks out what is darker', () => {
    expect(toe(dark, lo, hi)).toBe(dark);
    expect(toe(0.0002, lo, hi)).toBe(0);
  });
  it('leaves a dim lit surface and a night side as they are', () => {
    for (const l of [0.012, 0.02, 0.05, 0.08]) expect(toe(l, lo, hi)).toBe(l);
    expect(toe(0.008, lo, hi) / 0.008).toBeGreaterThan(0.6);
  });
  it('keeps the contrast gentle', () => {
    expect(MAP_LENS.contrast).toBeLessThanOrEqual(0.1);
  });
});

describe('a black hole traced round', () => {
  const aim = (camera) => ({ camera, at: new THREE.Vector3(0, 0, -500), n: new THREE.Vector3(0, 1, 0), u: new THREE.Vector3(1, 0, 0), r: 50, inner: 1.155, outer: 10, bound: 12, mix: 1, steps: 160, time: 3 });
  it('is the universe map’s pass, after the scene and before the bloom, off till a hole is aimed', () => {
    const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 5000);
    camera.updateMatrixWorld();
    const post = createPost(renderer(), new THREE.Scene(), camera, { chain: true });
    const passes = post.composer.passes;
    const i = passes.findIndex((p) => p instanceof HoleTracePass);
    expect(i).toBe(passes.findIndex((p) => p instanceof RenderPass) + 1);
    expect(passes.findIndex((p) => p instanceof ChainBloomPass)).toBeGreaterThan(i);
    expect(passes[i].enabled).toBe(false);
    expect(post.hole(aim(camera))).toBe(true);
    expect(passes[i].enabled).toBe(true);
    const u = passes[i].uniforms;
    // (in its horizons: the shadow's 50 is 3√3/2 of them, and the hole 500 ahead)
    expect(u.uRs.value).toBeCloseTo(50 / SHADOW, 6);
    expect(u.uC.value.z).toBeCloseTo(-500 / (50 / SHADOW), 4);
    expect(u.uInner.value).toBeCloseTo(1.155 * SHADOW, 6);
    expect(u.uSteps.value).toBe(160);
    expect(post.hole(null)).toBe(false);
    expect(passes[i].enabled).toBe(false);
  });
  it('takes fewer steps as the pace steps down, and none in another scene’s view', () => {
    const camera = new THREE.PerspectiveCamera();
    camera.updateMatrixWorld();
    const post = createPost(renderer(), new THREE.Scene(), camera, { chain: true });
    const pass = post.composer.passes.find((p) => p instanceof HoleTracePass);
    post.setLevel(3);
    post.hole(aim(camera));
    expect(pass.uniforms.uSteps.value).toBe(Math.round(160 * TRACE_PACE[3]));
    post.view(new THREE.Scene(), camera);
    expect(post.hole(aim(camera))).toBe(false);
  });
  it('is the galaxy’s too, with the house’s bloom, when it asks for it', () => {
    const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 5000);
    camera.updateMatrixWorld();
    const post = createPost(renderer(), new THREE.Scene(), camera, { hole: true });
    const passes = post.composer.passes;
    expect(passes.findIndex((p) => p instanceof HoleTracePass)).toBe(passes.findIndex((p) => p instanceof RenderPass) + 1);
    expect(passes.some((p) => p instanceof ChainBloomPass)).toBe(false);
    expect(post.hole(aim(camera))).toBe(true);
    expect(post.hole(null)).toBe(false);
  });
  it('has no hole where none is asked for', () => {
    const post = createPost(renderer(), new THREE.Scene(), new THREE.PerspectiveCamera());
    expect(post.composer.passes.some((p) => p instanceof HoleTracePass)).toBe(false);
    expect(post.hole(aim(new THREE.PerspectiveCamera()))).toBe(false);
    expect(gradeOf(post).material.fragmentShader).not.toContain('uLens');
  });
});

describe('a game’s grade', () => {
  it('samples its LUT in the final pass, the house’s contrast and saturation stepping aside, and gives them back', () => {
    const post = createPost(renderer(), new THREE.Scene(), new THREE.PerspectiveCamera());
    const u = gradeOf(post).uniforms;
    expect(u.uLutMix.value).toBe(0);
    const lut = new THREE.Data3DTexture(new Uint8Array(17 * 17 * 17 * 4), 17, 17, 17);
    post.grading({ lut, size: 17 });
    expect(u.tLut.value).toBe(lut);
    expect(u.uLutSize.value).toBe(17);
    expect(u.uLutMix.value).toBe(1);
    expect(u.uContrast.value).toBe(0);
    expect(u.uSat.value).toBe(1);
    expect(gradeOf(post).material.fragmentShader).toContain('tLut');
    post.grading(null);
    expect(u.uLutMix.value).toBe(0);
    expect(u.tLut.value).toBeNull();
    expect(u.uContrast.value).toBeCloseTo(0.07);
    expect(u.uSat.value).toBeCloseTo(1.06);
  });
});

describe('lighting engine v2’s lens (the house’s tone: AgX Punchy, the selective bloom, the halation, TPDF, grain)', () => {
  it('draws every scene that keeps the house’s tone through AgX Punchy, and the map’s film through its film', () => {
    const post = createPost(renderer(), new THREE.Scene(), new THREE.PerspectiveCamera());
    const m = gradeOf(post).material;
    expect(m.defines.AGX).toBe(1);
    expect(m.defines.AGX_PUNCHY).toBe(1);
    expect(m.fragmentShader).toContain('vec3 agx(vec3 x)');
    expect(m.fragmentShader).toContain(`agx(lin * ${AGX_GREY.toFixed(2)})`);
    const neutral = gradeOf(createPost(renderer(), new THREE.Scene(), new THREE.PerspectiveCamera(), { tone: 'neutral' })).material;
    expect(neutral.defines.AGX).toBeUndefined();
    const film = gradeOf(createPost(renderer(), new THREE.Scene(), new THREE.PerspectiveCamera(), { chain: true, film: true })).material;
    expect(film.defines.MAP_FILM).toBe(1);
    expect(film.defines.AGX).toBeUndefined();
  });

  it('keeps an 18 % grey card where the shoulder had it, and black at nought', () => {
    const [r, g, b] = agxToneMap([0.18 * AGX_GREY, 0.18 * AGX_GREY, 0.18 * AGX_GREY], { punchy: true });
    expect(g).toBeCloseTo(0.18, 3);
    expect(Math.abs(r - g)).toBeLessThan(1e-3);
    expect(Math.abs(b - g)).toBeLessThan(1e-3);
    expect(agxToneMap([0, 0, 0], { punchy: true })).toEqual([0, 0, 0]);
    // (and the highlights roll off: a sun's core is never clipped flat at the white of lit paint)
    expect(agxToneMap([5 * AGX_GREY, 5 * AGX_GREY, 5 * AGX_GREY], { punchy: true })[1]).toBeGreaterThan(agxToneMap([2 * AGX_GREY, 2 * AGX_GREY, 2 * AGX_GREY], { punchy: true })[1]);
  });

  it('glows only what is over 2.8, at 0.14, the scene’s falloff and peak kept', () => {
    const look = { threshold: 1.4, knee: 0.5, strength: 0.35, radius: 0, falloff: [1, 0.6, 0.3, 0.12, 0.04], peak: Infinity };
    const bloom = bloomOf(createPost(renderer(), new THREE.Scene(), new THREE.PerspectiveCamera(), { bloom: look }));
    expect([bloom.threshold, bloom.strength]).toEqual([2.8, 0.14]);
    expect(bloom.knee).toBeCloseTo(2.8 / 3, 10);
    expect(bloom.falloff).toEqual(look.falloff);
    expect(bloom.peak).toBeGreaterThan(1e8);
  });

  it('grains at 1.2 % by default, triangular, and dithers TPDF with nothing on black', () => {
    const post = createPost(renderer(), new THREE.Scene(), new THREE.PerspectiveCamera());
    const m = gradeOf(post).material;
    expect(m.uniforms.uGrain.value).toBe(0.012);
    expect(m.fragmentShader).toContain('noise(uFrame) + noise(uFrame + vec2(29.0, 7.0)) - 1.0');
    expect(m.fragmentShader).toContain('c += tpdf(tNoise, uNoiseSize, c)');
    expect(m.fragmentShader).toContain('clamp(max(c.r, max(c.g, c.b)) * 255.0, 0.0, 1.0)');
    const up = gradeOf(createPost(renderer(), new THREE.Scene(), new THREE.PerspectiveCamera(), { upscale: true }));
    expect(up.rcas.fragmentShader).toContain('c += tpdf(tNoise, uNoiseSize, c)');
  });

  it('starts the halation where the scene’s light passed 5, at the exposure held, off the bloom’s own first level', () => {
    // the house's: the light over the line, under its peak
    expect(haloLine({ threshold: 2.8, peak: Infinity })).toBeCloseTo(2.2);
    expect(haloLine({ threshold: 2.8, peak: 4 })).toBeCloseTo(2.2 / (1 + 2.2 / 4));
    // (exposed twice as far, half the light is the core)
    expect(haloLine({ threshold: 1.8, peak: Infinity, exposure: 2 })).toBeCloseTo(0.7);
    // the chain's: its veil of all of it and its glare's share over the line
    expect(haloLine({ chain: true, threshold: 1.8, strength: 0.85, veil: 0.012 })).toBeCloseTo(0.012 * 5 + 0.85 * 3.2);
    // (a core under the line: never nought, so nothing divides by it)
    expect(haloLine({ threshold: 9 })).toBeGreaterThan(0);
    const post = createPost(renderer(), new THREE.Scene(), new THREE.PerspectiveCamera());
    post.composer.render = () => {};
    post.render(64, 64);
    const u = gradeOf(post).uniforms;
    const bloom = bloomOf(post);
    expect(u.tGlow.value).toBe(bloom.renderTargetsHorizontal[0].texture);
    expect(u.uHalo.value).toBe(LENS_V2.halation.strength);
    post.exposure(2);
    expect(u.uHaloLine.value).toBeCloseTo(haloLine({ threshold: 2.8, peak: bloom.peak, exposure: 2 }));
    post.lite();
    expect(u.uHalo.value).toBe(0);
    const chained = createPost(renderer(), new THREE.Scene(), new THREE.PerspectiveCamera(), { chain: true, film: true });
    chained.composer.render = () => {};
    chained.render(64, 64);
    const chain = chained.composer.passes.find((p) => p instanceof ChainBloomPass);
    expect(gradeOf(chained).uniforms.tGlow.value).toBe(chain.downs[1].texture);
  });
});

describe('precompileFinish, deferred hole tracing and warmDraw', () => {
  const compilingRenderer = (ratio = 1, bw = 1280, bh = 720) => {
    const compiled = [];
    const props = new WeakMap();
    const r = {
      ...renderer(),
      getPixelRatio: () => ratio,
      getDrawingBufferSize: (v) => v.set(bw, bh),
      getContext: () => ({ isContextLost: () => false }),
      properties: {
        get(o) {
          if (!props.has(o)) props.set(o, {});
          return props.get(o);
        },
      },
      compile(root) {
        const mats = new Set();
        root.traverse((o) => {
          if (!o.material) return;
          mats.add(o.material);
          compiled.push(o.material);
          const p = r.properties.get(o.material);
          p.currentProgram = { isReady: () => true };
          p.version = o.material.version;
        });
        return mats;
      },
    };
    return { r, compiled };
  };

  it('precompiles resolve.copyMaterial and eager SMAA passes, while deferring holePass until hole() activates it', async () => {
    const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 5000);
    camera.updateMatrixWorld();
    const { r, compiled } = compilingRenderer(2, 1280, 720);
    const post = createPost(r, new THREE.Scene(), camera, { upscale: true, ratio: 2, top: () => 2, chain: true, temporal: true, smaa: true });
    const holePass = post.composer.passes.find((p) => p instanceof HoleTracePass);
    const resolvePass = post.composer.passes.find((p) => p.constructor.name === 'TemporalResolvePass');
    // SMAA is not attached to composer until rendered at native ratio, so grade stays last before render
    expect(post.composer.passes.at(-1).constructor.name).toBe('FinishPass');
    await post.precompileFinish(camera);
    expect(compiled).toContain(resolvePass.material);
    expect(compiled).toContain(resolvePass.copyMaterial);
    expect(compiled).not.toContain(holePass.material);
    // SMAA's three materials were compiled eagerly
    const smaaMats = compiled.filter((m) => m.vertexShader?.includes('SMAA') || m.fragmentShader?.includes('SMAA') || m.defines?.SMAA_THRESHOLD !== undefined);
    expect(smaaMats.length).toBeGreaterThanOrEqual(3);
    const beforeHole = compiled.length;
    expect(post.hole({ camera, at: new THREE.Vector3(0, 0, -500), n: new THREE.Vector3(0, 1, 0), u: new THREE.Vector3(1, 0, 0), r: 50, inner: 1.155, outer: 10, bound: 12, mix: 1, steps: 160, time: 1 })).toBe(true);
    expect(compiled.slice(beforeHole)).toContain(holePass.material);
    // second activation does not recompile again
    const afterFirst = compiled.length;
    expect(post.hole({ camera, at: new THREE.Vector3(0, 0, -500), n: new THREE.Vector3(0, 1, 0), u: new THREE.Vector3(1, 0, 0), r: 50, inner: 1.155, outer: 10, bound: 12, mix: 1, steps: 160, time: 2 })).toBe(true);
    expect(compiled.length).toBe(afterFirst);
  });

  it('warmDraw uses the given viewport size or canvas drawing buffer instead of forcing 64×64', () => {
    const r = { ...renderer(), getPixelRatio: () => 1, getDrawingBufferSize: (v) => v.set(1280, 720) };
    const post = createPost(r, new THREE.Scene(), new THREE.PerspectiveCamera());
    post.composer.render = () => {};
    const setSize = vi.spyOn(post.composer, 'setSize');
    post.warmDraw(1024, 576);
    expect(setSize).toHaveBeenCalledTimes(1);
    expect(setSize).toHaveBeenLastCalledWith(1024, 576);
    post.render(1024, 576);
    expect(setSize).toHaveBeenCalledTimes(1);

    const postAuto = createPost(r, new THREE.Scene(), new THREE.PerspectiveCamera());
    postAuto.composer.render = () => {};
    const autoSize = vi.spyOn(postAuto.composer, 'setSize');
    postAuto.warmDraw();
    expect(autoSize).toHaveBeenCalledWith(1280, 720);
  });
});

// (two half-float buffers multisampled eight times at 3840 × 2160 are over half a gigabyte, their resolve the
// frame's cost: four at the most on a 4K-class target, whatever is asked; any other size takes what it's asked)
describe('the finish’s multisampling at 4K', () => {
  it('is four at the most on a target 3,000 wide or 1,700 tall, as drawn', () => {
    expect(MSAA_4K).toBe(4);
    expect(samplesFor(8, 3840, 2160)).toBe(4);
    expect(samplesFor(8, 3000, 1000)).toBe(4);
    expect(samplesFor(8, 1200, 1700)).toBe(4);
    expect(samplesFor(4, 3840, 2160)).toBe(4);
    expect(samplesFor(2, 3840, 2160)).toBe(2);
    expect(samplesFor(0, 3840, 2160)).toBe(0);
  });

  it('takes what it is asked below that', () => {
    expect(samplesFor(8, 2560, 1440)).toBe(8);
    expect(samplesFor(4, 1920, 1080)).toBe(4);
    expect(samplesFor(8)).toBe(8);
  });
});
