import { describe, expect, it } from 'vitest';
import { BLOOM } from '../bloom';
import { AMOUNT, antialias, applyVideo, arrange, COC, dofParams, headroom, motionBlurOf, NODE_PASSES, ORDER, passesFor, raysLight, SHARPEN, sharpenFor, shed, SSGI, SSR_ROUGHNESS, temporal, upscaled, upscaleKind } from './post';
import hoth from './fixtures/hoth.ve.json';
import { gradeOf } from './grade';

const kinds = (ps) => ps.map((p) => p.kind);
const refs = { scene: {}, camera: {}, light: { isDirectionalLight: true }, lut: { isData3DTexture: true, image: { width: 32 } } };

describe('the order', () => {
  it('a chain given out of order is put in it', () => {
    const out = arrange([{ kind: 'output' }, { kind: 'bloom' }, { kind: 'traa' }, { kind: 'render' }, { kind: 'ao' }]);
    expect(kinds(out)).toEqual(['render', 'ao', 'bloom', 'traa', 'output']);
    for (const k of kinds(out)) expect(ORDER).toContain(k);
  });
  it('ssgi without traa gains denoise and the non-temporal preset; with traa it is temporal', () => {
    const plain = arrange([{ kind: 'render' }, { kind: 'ssgi', preset: 'high', temporal: true }, { kind: 'smaa' }]);
    expect(kinds(plain)).toEqual(['render', 'ssgi', 'denoise', 'smaa']);
    expect(plain[1]).toMatchObject({ temporal: false, ...SSGI.plain.high });
    const temporal = arrange([{ kind: 'render' }, { kind: 'traa' }, { kind: 'ssgi', preset: 'high', temporal: false }]);
    expect(kinds(temporal)).toEqual(['render', 'ssgi', 'traa']);
    expect(temporal[1]).toMatchObject({ temporal: true, ...SSGI.temporal.high });
  });
  it('traa beats smaa; no bloom, no flare; no light, no god rays; no LUT, no grade', () => {
    expect(kinds(arrange([{ kind: 'render' }, { kind: 'smaa' }, { kind: 'traa' }]))).toEqual(['render', 'traa']);
    expect(kinds(arrange([{ kind: 'render' }, { kind: 'lensflare' }]))).toEqual(['render']);
    expect(kinds(arrange([{ kind: 'render' }, { kind: 'godrays', light: null }, { kind: 'lut', texture: null }]))).toEqual(['render']);
  });
  it('does not touch the chain it was given', () => {
    const ssgi = { kind: 'ssgi', preset: 'high', temporal: true };
    arrange([{ kind: 'render' }, ssgi]);
    expect(ssgi.temporal).toBe(true);
  });
});

describe('passesFor', () => {
  it('the tiers’ chains, as the design gives them', () => {
    expect(kinds(passesFor('ultra', hoth.sunny, 'webgpu', refs))).toEqual(['render', 'ssgi', 'ao', 'ssr', 'bloom', 'godrays', 'lensflare', 'motionBlur', 'lut', 'traa', 'output']);
    // (one chain for every level: nothing a level leaves out)
    for (const tier of ['high', 'mid', 'low']) expect(kinds(passesFor(tier, hoth.sunny, 'webgpu', refs))).toEqual(kinds(passesFor('ultra', hoth.sunny, 'webgpu', refs)));
  });
  it('a level differs by amount alone: steps, samples and the share of the screen a buffer takes', () => {
    const of = (tier, kind) => passesFor(tier, hoth.sunny, 'webgpu', refs).find((p) => p.kind === kind);
    expect(of('low', 'ssgi')).toMatchObject({ preset: 'least', slices: 1, steps: 6 });
    expect(of('mid', 'ssgi')).toMatchObject({ preset: 'low', temporal: true, slices: 1, steps: 12 });
    expect(of('high', 'ssgi')).toMatchObject({ preset: 'medium' });
    expect(['low', 'mid', 'high', 'ultra'].map((t) => of(t, 'ao').resolutionScale)).toEqual([0.25, 0.5, 0.5, 0.5]);
    expect(['low', 'mid', 'high', 'ultra'].map((t) => of(t, 'ssr').resolutionScale)).toEqual([0.25, 0.35, 0.5, 0.5]);
    expect(['low', 'mid', 'high', 'ultra'].map((t) => of(t, 'motionBlur').samples)).toEqual([6, 8, 16, 16]);
    expect(['low', 'mid', 'high', 'ultra'].map((t) => of(t, 'godrays').steps)).toEqual([16, 24, 40, 60]);
    expect(['low', 'mid', 'high', 'ultra'].map((t) => of(t, 'godrays').resolutionScale)).toEqual([0.25, 0.35, 0.5, 0.5]);
    // (a weather with no flare of its own: the level's ghosts; Hoth's day takes its record's)
    expect(['low', 'mid', 'high', 'ultra'].map((t) => passesFor(t, hoth.interior, 'webgpu', refs).find((p) => p.kind === 'lensflare').ghostSamples)).toEqual([2, 3, 4, 4]);
    expect(['low', 'mid', 'high', 'ultra'].map((t) => passesFor(t, hoth.interior, 'webgpu', refs).find((p) => p.kind === 'fog').steps)).toEqual([8, 12, 16, 32]);
    // (no amount is nothing, and none grows as the level falls)
    for (const k of ['ao', 'ssr', 'fog', 'motion', 'ghosts']) {
      const row = ['low', 'mid', 'high', 'ultra'].map((t) => AMOUNT[t][k]);
      expect(Math.min(...row)).toBeGreaterThan(0);
      expect([...row].sort((a, b) => a - b)).toEqual(row);
    }
  });
  it('ultra’s SSGI is the high temporal preset; the passes carry the record’s numbers', () => {
    const ultra = passesFor('ultra', hoth.sunny, 'webgpu', refs);
    expect(ultra.find((p) => p.kind === 'ssgi')).toMatchObject({ temporal: true, slices: 3, steps: 16 });
    expect(ultra.find((p) => p.kind === 'bloom').strength).toBeCloseTo(BLOOM.strength);
    expect(passesFor('ultra', hoth.interior, 'webgpu', refs).find((p) => p.kind === 'bloom').strength).toBeCloseTo(BLOOM.strength / 2);
    expect(ultra.find((p) => p.kind === 'render').camera).toBe(refs.camera);
  });
  it('a backend that cannot build a pass drops it: the classic renderer keeps render, bloom, output', () => {
    expect(kinds(passesFor('ultra', hoth.sunny, 'webgl', refs))).toEqual(['render', 'bloom', 'output']);
    for (const k of NODE_PASSES) expect(kinds(passesFor('ultra', hoth.sunny, 'webgl', refs))).not.toContain(k);
  });
  it('on the node renderer over WebGL 2: no SSR, SMAA for TRAA, and SSGI denoised in TRAA’s absence', () => {
    expect(kinds(passesFor('ultra', hoth.sunny, 'nodes-webgl', refs))).toEqual(['render', 'ssgi', 'denoise', 'ao', 'bloom', 'godrays', 'lensflare', 'motionBlur', 'lut', 'smaa', 'output']);
    for (const tier of ['high', 'mid', 'low']) expect(kinds(passesFor(tier, hoth.sunny, 'nodes-webgl', refs))).toEqual(['render', 'ssgi', 'denoise', 'ao', 'bloom', 'godrays', 'lensflare', 'motionBlur', 'lut', 'smaa', 'output']);
  });
  it('no light and no LUT given: ultra goes without god rays and the grade', () => {
    expect(kinds(passesFor('ultra', hoth.sunny, 'webgpu', { scene: {}, camera: {} }))).toEqual(['render', 'ssgi', 'ao', 'ssr', 'bloom', 'lensflare', 'motionBlur', 'traa', 'output']);
  });
});

describe('volumes', () => {
  it('on every level after SSR and before the bloom, when a level’s volumetrics are given; never on the classic renderer', () => {
    const vols = { pass: () => null };
    const with_ = { ...refs, volumetrics: vols };
    expect(kinds(passesFor('ultra', hoth.sunny, 'webgpu', with_))).toEqual(['render', 'ssgi', 'ao', 'ssr', 'volumes', 'bloom', 'godrays', 'lensflare', 'motionBlur', 'lut', 'traa', 'output']);
    expect(kinds(passesFor('high', hoth.sunny, 'nodes-webgl', with_))).toEqual(['render', 'ssgi', 'denoise', 'ao', 'volumes', 'bloom', 'godrays', 'lensflare', 'motionBlur', 'lut', 'smaa', 'output']);
    expect(passesFor('ultra', hoth.sunny, 'webgpu', with_).find((p) => p.kind === 'volumes').volumetrics).toBe(vols);
    for (const tier of ['mid', 'low']) expect(kinds(passesFor(tier, hoth.sunny, 'webgpu', with_))).toContain('volumes');
    expect(kinds(passesFor('ultra', hoth.sunny, 'webgl', with_))).not.toContain('volumes');
  });
});

describe('fog with media', () => {
  it('Hoth’s interior and sunset (forward scattering on) take the fog pass on every level after the volumes; its day does not', () => {
    expect(kinds(passesFor('ultra', hoth.interior, 'webgpu', refs))).toEqual(['render', 'ssgi', 'ao', 'ssr', 'fog', 'bloom', 'godrays', 'lensflare', 'lut', 'traa', 'output']);
    expect(kinds(passesFor('high', hoth.sunset, 'nodes-webgl', refs))).toContain('fog');
    for (const tier of ['mid', 'low']) expect(kinds(passesFor(tier, hoth.interior, 'webgpu', refs))).toContain('fog');
    expect(kinds(passesFor('ultra', hoth.sunny, 'webgpu', refs))).not.toContain('fog');
    const fog = passesFor('high', hoth.interior, 'webgpu', refs).find((p) => p.kind === 'fog');
    expect(fog).toMatchObject({ mode: 'volume', steps: 16 });
    expect(fog.media.forward.presence).toBe(0.714);
    expect(fog.fog.curve).toHaveLength(4);
  });
});

describe('the record’s sun flare and the rays’ light', () => {
  it('Hoth’s day’s lensflare takes its ghosts from the record’s five elements and carries them for the alpha', () => {
    const lf = passesFor('ultra', hoth.sunny, 'webgpu', refs).find((p) => p.kind === 'lensflare');
    expect(lf).toMatchObject({ ghostSamples: 2, ghostSpacing: 0.45 });
    expect(lf.flare.elements).toHaveLength(5);
    expect(lf.sunDir).toHaveLength(3);
    // a weather without the record keeps lane R's ghosts
    expect(passesFor('ultra', hoth.interior, 'webgpu', refs).find((p) => p.kind === 'lensflare')).toEqual({ kind: 'lensflare', threshold: 0.5, ghostSamples: 4, ghostSpacing: 0.25 });
  });
  it('B2: the rays helper when there is one; a plain DirectionalLight sun with its own shadow; never a CSMShadowNode sun', () => {
    const rays = { isDirectionalLight: true };
    expect(raysLight({ rays, light: {} })).toBe(rays);
    const plain = { isDirectionalLight: true, castShadow: true, shadow: {} };
    expect(raysLight({ rays: null, light: plain })).toBe(plain);
    expect(raysLight({ rays: null, light: { ...plain, shadow: { shadowNode: { isCSMShadowNode: true } } } })).toBe(null);
    expect(raysLight({ rays: null, light: { isSunLight: true, castShadow: true } })).toBe(null);
  });
});

describe('motion blur and depth of field as data', () => {
  it('the weather’s record: Hoth’s day on at scale 1; a weather without the component, or with it off, none', () => {
    expect(motionBlurOf(hoth.sunny)).toEqual({ enabled: true, scale: 1 });
    expect(motionBlurOf(hoth.interior)).toEqual({ enabled: false, scale: 0 });
    expect(motionBlurOf({ record: { MotionBlurComponentData: [{ MotionBlurEnable: false, MotionBlurScale: 1 }] } }).enabled).toBe(false);
    // lighting.json's row (MotionBlurEnable not among its numbers)
    expect(motionBlurOf({ motionBlur: { MotionBlurScale: 0.5 } })).toEqual({ enabled: true, scale: 0.5 });
  });
  it('on every level after the flare, before the grade, where the record asks for it', () => {
    const ultra = passesFor('ultra', hoth.sunny, 'webgpu', refs);
    expect(ultra.find((p) => p.kind === 'motionBlur')).toMatchObject({ scale: 1, samples: 16 });
    for (const tier of ['mid', 'low']) expect(kinds(passesFor(tier, hoth.sunny, 'webgpu', refs))).toContain('motionBlur');
    expect(kinds(passesFor('ultra', hoth.interior, 'webgpu', refs))).not.toContain('motionBlur');
  });
  it('depth of field only when a cinematic camera asks: the thin lens’s range round its focus', () => {
    expect(kinds(passesFor('ultra', hoth.sunny, 'webgpu', refs))).not.toContain('dof');
    // the deploy cameras: 35 mm, f/8, focused at 1,000 m (everything sharp); a close-up at 3 m, 50 mm, f/2
    const d = dofParams({ focus: 3, aperture: 2, focalLength: 50, maxblur: 4 });
    expect(d).toEqual({ focusDistance: 3, range: expect.closeTo((2 * COC * 9) / 0.0025, 6), bokehScale: 4 });
    expect(d.range).toBeCloseTo(0.216, 3);
    expect(dofParams({ focus: 0.5, aperture: 1.4, focalLength: 85 }).range).toBe(0.1);
    const cine = passesFor('mid', hoth.sunny, 'webgpu', { ...refs, dof: { focus: 3, aperture: 2, focalLength: 50, maxblur: 4 } });
    expect(kinds(cine)).toEqual(['render', 'ssgi', 'ao', 'ssr', 'bloom', 'godrays', 'lensflare', 'dof', 'motionBlur', 'lut', 'traa', 'output']);
    expect(cine.find((p) => p.kind === 'dof')).toMatchObject({ focusDistance: 3, bokehScale: 4 });
  });
});

describe('shed', () => {
  it('drops SSGI, then SSR, then god rays and flare, then AO', () => {
    const ultra = passesFor('ultra', hoth.sunny, 'webgpu', refs);
    expect(kinds(shed(ultra, 0))).toEqual(kinds(ultra));
    expect(kinds(shed(ultra, 1))).toEqual(['render', 'ao', 'ssr', 'bloom', 'godrays', 'lensflare', 'motionBlur', 'lut', 'traa', 'output']);
    expect(kinds(shed(ultra, 2))).toEqual(['render', 'ao', 'bloom', 'godrays', 'lensflare', 'motionBlur', 'lut', 'traa', 'output']);
    expect(kinds(shed(ultra, 3))).toEqual(['render', 'ao', 'bloom', 'motionBlur', 'lut', 'traa', 'output']);
    expect(kinds(shed(ultra, 4))).toEqual(['render', 'bloom', 'motionBlur', 'lut', 'traa', 'output']);
    // (high's denoise goes with its SSGI)
    expect(kinds(shed(passesFor('high', hoth.sunny, 'webgpu', refs), 1))).not.toContain('denoise');
  });
});

describe('the record’s picture (lane Q6, refs.grade)', () => {
  const grade = gradeOf(hoth.sunny.record);
  it('the LUT after the tone map, the tone map after the bloom, in the game’s order, on every tier with a chain', () => {
    const ultra = kinds(passesFor('ultra', hoth.sunny, 'webgpu', { ...refs, grade }));
    expect(ultra).toEqual(['render', 'ssgi', 'ao', 'ssr', 'bloom', 'godrays', 'lensflare', 'motionBlur', 'tonemap', 'lut', 'traa', 'output']);
    expect(ultra.indexOf('bloom')).toBeLessThan(ultra.indexOf('tonemap'));
    expect(ultra.indexOf('tonemap')).toBeLessThan(ultra.indexOf('lut'));
    // a chain given with the LUT first is put back in the game's order
    expect(kinds(arrange([{ kind: 'render' }, { kind: 'lut', texture: {} }, { kind: 'tonemap', method: 'linear' }, { kind: 'bloom' }]))).toEqual(['render', 'bloom', 'tonemap', 'lut']);
    expect(kinds(passesFor('high', hoth.sunny, 'nodes-webgl', { ...refs, grade }))).toEqual(['render', 'ssgi', 'denoise', 'ao', 'bloom', 'godrays', 'lensflare', 'motionBlur', 'tonemap', 'lut', 'smaa', 'output']);
    for (const tier of ['mid', 'low']) expect(kinds(passesFor(tier, hoth.sunny, 'webgpu', { ...refs, grade }))).toEqual(ultra);
    // the classic renderer keeps its own
    expect(kinds(passesFor('ultra', hoth.sunny, 'webgl', { ...refs, grade }))).toEqual(['render', 'bloom', 'output']);
    expect(passesFor('ultra', hoth.sunny, 'webgpu', { ...refs, grade }).find((p) => p.kind === 'tonemap').method).toBe('linear');
  });
  it('the bloom is the five Gaussians at the record’s scale and no threshold; the AO the HBAO numbers', () => {
    const ps = passesFor('ultra', hoth.sunny, 'webgpu', { ...refs, grade });
    const bloom = ps.find((p) => p.kind === 'bloom');
    expect(bloom).toMatchObject({ gaussians: true, strength: 0.1, threshold: 0, radius: 0, levels: [1, 2, 3, 4, 5] });
    expect(bloom.tints).toHaveLength(5);
    expect(bloom.tints[0]).toEqual([0, 0, 0]);
    expect(ps.find((p) => p.kind === 'ao')).toMatchObject({ radius: 1.5, scale: 2, falloff: 0.7, blur: 8 });
  });
  it('without refs.grade the chain is as it was', () => {
    expect(passesFor('ultra', hoth.sunny, 'webgpu', refs)).toEqual(passesFor('ultra', hoth.sunny, 'webgpu', { ...refs, grade: null }));
    expect(kinds(passesFor('ultra', hoth.sunny, 'webgpu', refs))).not.toContain('tonemap');
  });
});

describe('upscale (lane U)', () => {
  const ultra = () => passesFor('ultra', hoth.sunny, 'webgpu', refs);
  it('is the last pass before the output', () => {
    expect(ORDER.slice(-2)).toEqual(['sharpen', 'output']); // (the sharpen after TAAU is the one pass after it: lane N2)
    expect(ORDER.at(-3)).toBe('upscale');
    const p = upscaled(passesFor('high', hoth.sunny, 'webgpu', refs), { kind: 'fsr1', scale: 0.67 });
    expect(kinds(p).slice(-3)).toEqual(['smaa', 'upscale', 'output']);
    expect(p.at(-2)).toMatchObject({ upscaler: 'fsr1', scale: 0.67, sharpness: 0.2 });
  });
  it('keeps TAAU alone with TRAA: it anti-aliases as it upscales', () => {
    expect(upscaleKind(ultra())).toBe('taau');
    const p = upscaled(ultra(), { scale: 0.77 });
    expect(kinds(p)).not.toContain('traa');
    expect(kinds(p)).not.toContain('smaa');
    expect(p.find((x) => x.kind === 'upscale')).toMatchObject({ kind: 'upscale', upscaler: 'taau', scale: 0.77, camera: refs.camera });
    // (no TRAA left: SSGI takes its plain preset and its denoise)
    expect(p.find((x) => x.kind === 'ssgi')).toMatchObject({ temporal: false, ...SSGI.plain.high });
    expect(kinds(p)).toContain('denoise');
    // (a TAAU asked for beside an SMAA chain drops the SMAA)
    expect(kinds(upscaled(passesFor('high', hoth.sunny, 'webgpu', refs), { kind: 'taau', scale: 0.67 }))).not.toContain('smaa');
  });
  it('pairs FSR1 with SMAA, in TRAA’s place when the chain had TRAA', () => {
    const p = upscaled(ultra(), { kind: 'fsr1', scale: 0.77 });
    expect(kinds(p).slice(-4)).toEqual(['lut', 'smaa', 'upscale', 'output']);
    expect(kinds(p)).not.toContain('traa');
    expect(upscaleKind(passesFor('ultra', hoth.sunny, 'nodes-webgl', refs))).toBe('fsr1');
  });
  it('is no pass at scale 1, or of an unknown kind, and replaces an earlier one', () => {
    expect(kinds(upscaled(ultra(), { scale: 1 }))).toEqual(kinds(ultra()));
    expect(kinds(arrange([...ultra(), { kind: 'upscale', upscaler: 'dlss', scale: 0.5 }]))).toEqual(kinds(ultra()));
    const twice = upscaled(upscaled(ultra(), { scale: 0.77 }), { scale: 0.5 });
    expect(twice.filter((x) => x.kind === 'upscale')).toHaveLength(1);
    expect(twice.find((x) => x.kind === 'upscale').scale).toBe(0.5);
  });
  it('comes from passesFor’s refs on the node renderer, never on the classic one', () => {
    expect(passesFor('high', hoth.sunny, 'nodes-webgl', { ...refs, upscale: { scale: 0.67 } }).at(-2)).toMatchObject({ upscaler: 'fsr1', scale: 0.67 });
    expect(kinds(passesFor('high', hoth.sunny, 'webgl', { ...refs, upscale: { scale: 0.67 } }))).not.toContain('upscale');
  });
  it('lowers the resolution before any pass is shed (headroom)', () => {
    const full = kinds(shed(ultra(), 0)).filter((k) => k !== 'traa');
    const under = headroom(ultra(), { scale: 0.67, shed: 0 });
    expect(kinds(under).filter((k) => k !== 'upscale' && k !== 'sharpen' && k !== 'denoise')).toEqual(full);
    const shedToo = headroom(ultra(), { scale: 0.5, shed: 2 });
    expect(kinds(shedToo)).not.toContain('ssgi');
    expect(kinds(shedToo)).not.toContain('ssr');
    expect(shedToo.find((x) => x.kind === 'upscale')).toMatchObject({ upscaler: 'taau', scale: 0.5 });
  });
});

describe('sharpen after TAAU, and the samples rule (lane N2)', () => {
  const ultra = () => passesFor('ultra', hoth.sunny, 'webgpu', refs);
  it('follows TAAU as the last pass before the output, strength 0.2 + 0.4 × (1 − scale) to at most 0.4', () => {
    expect(ORDER.slice(-3)).toEqual(['upscale', 'sharpen', 'output']);
    const p = upscaled(ultra(), { scale: 0.77 });
    expect(kinds(p).slice(-3)).toEqual(['upscale', 'sharpen', 'output']);
    expect(p.at(-2).strength).toBeCloseTo(0.2 + 0.4 * 0.23, 6);
    expect(upscaled(ultra(), { scale: 0.5 }).at(-2).strength).toBe(0.4);
    expect(sharpenFor(0.67)).toBeCloseTo(0.332, 6);
    expect(SHARPEN._source).toMatch(/spec/);
  });
  it('gives RCAS its sharpness in stops, so the lobe’s weight is the strength (2^−sharpness)', () => {
    const s = upscaled(ultra(), { scale: 0.5 }).at(-2);
    expect(2 ** -s.sharpness).toBeCloseTo(s.strength, 6);
  });
  it('is no pass under FSR1 (its RCAS is its own sharpen), nor at native', () => {
    expect(kinds(upscaled(ultra(), { kind: 'fsr1', scale: 0.77 }))).not.toContain('sharpen');
    expect(kinds(ultra())).not.toContain('sharpen');
    expect(kinds(upscaled(upscaled(ultra(), { scale: 0.77 }), { scale: 1 }))).not.toContain('sharpen');
    expect(kinds(arrange([...ultra(), { kind: 'sharpen', strength: 0.3 }]))).not.toContain('sharpen');
  });
  it('a temporal chain draws its scene with no multisampling; any other keeps it', () => {
    expect(temporal(ultra())).toBe(true);
    expect(antialias(ultra())).toBe(false);
    expect(antialias(upscaled(ultra(), { scale: 0.77 }))).toBe(false);
    expect(antialias(upscaled(ultra(), { kind: 'fsr1', scale: 0.77 }))).toBe(true);
    // (every level ends in TRAA, so each is temporal)
    for (const tier of ['high', 'mid', 'low']) expect(antialias(passesFor(tier, hoth.sunny, 'webgpu', refs))).toBe(false);
    expect(antialias(passesFor('ultra', hoth.sunny, 'nodes-webgl', refs))).toBe(true);
  });
});

describe('a world’s own grade', () => {
  it('sits after the motion blur and before the anti-aliasing, and stands for the tone map and the LUT', () => {
    const node = () => null;
    const out = arrange([{ kind: 'render' }, { kind: 'smaa' }, { kind: 'lut', texture: {} }, { kind: 'tonemap', method: 'linear' }, { kind: 'grade', node }, { kind: 'bloom' }, { kind: 'output' }]);
    expect(out.map((p) => p.kind)).toEqual(['render', 'bloom', 'grade', 'smaa', 'output']);
  });

  it('is dropped without its node, and is a node pass the classic backend cannot build', () => {
    expect(arrange([{ kind: 'render' }, { kind: 'grade' }, { kind: 'output' }]).map((p) => p.kind)).toEqual(['render', 'output']);
    expect(NODE_PASSES.has('grade')).toBe(true);
    expect(ORDER.indexOf('grade')).toBe(ORDER.indexOf('motionBlur') + 1);
  });
});

describe('SSR’s roughness cut (lane N3)', () => {
  it('the ssr row reflects only under Lumen’s 0.4; rougher is the material’s environment', () => {
    expect(SSR_ROUGHNESS).toBe(0.4);
    const ssr = passesFor('ultra', hoth.sunny, 'webgpu', refs).find((p) => p.kind === 'ssr');
    expect(ssr.roughnessCutoff).toBe(0.4);
  });
});

describe('the video settings (lane V1)', () => {
  const high = () => passesFor('high', hoth.sunny, 'webgpu', refs);
  it('high ends in TRAA on WebGPU and in SMAA on nodes-webgl, where TRAA cannot be built', () => {
    expect(kinds(high()).at(-2)).toBe('traa');
    expect(kinds(passesFor('high', hoth.sunny, 'nodes-webgl', refs)).at(-2)).toBe('smaa');
  });
  it('aa off drops both; smaa swaps TRAA out and SSGI falls to its plain preset with a denoiser', () => {
    const off = applyVideo(high(), { aa: 'off' });
    expect(kinds(off)).not.toContain('traa');
    expect(kinds(off)).not.toContain('smaa');
    const smaa = applyVideo(high(), { aa: 'smaa' });
    expect(kinds(smaa)).toContain('smaa');
    expect(kinds(smaa)).toContain('denoise');
    expect(smaa.find((p) => p.kind === 'ssgi')).toMatchObject({ temporal: false, slices: 3, steps: 8 });
  });
  it('gi: ssao keeps ao and drops ssgi; off drops both; a preset sets the SSGI preset', () => {
    expect(kinds(applyVideo(high(), { gi: 'ssao' }))).toEqual(expect.arrayContaining(['ao']));
    expect(kinds(applyVideo(high(), { gi: 'ssao' }))).not.toContain('ssgi');
    const none = kinds(applyVideo(high(), { gi: 'off' }));
    expect(none).not.toContain('ssgi');
    expect(none).not.toContain('ao');
    expect(applyVideo(high(), { gi: 'high' }).find((p) => p.kind === 'ssgi')).toMatchObject({ preset: 'high', temporal: true, slices: 3, steps: 16 });
  });
  it('Low’s and Mid’s amounts have names a video row can give: least, quarter, third, less', () => {
    expect(applyVideo(high(), { gi: 'least' }).find((p) => p.kind === 'ssgi')).toMatchObject({ preset: 'least', slices: 1, steps: 6 });
    expect(applyVideo(high(), { reflections: 'quarter' }).find((p) => p.kind === 'ssr').resolutionScale).toBe(0.25);
    expect(applyVideo(high(), { reflections: 'third' }).find((p) => p.kind === 'ssr').resolutionScale).toBe(0.35);
    const fogged = () => passesFor('high', hoth.interior, 'webgpu', refs);
    expect(applyVideo(fogged(), { fogQuality: 'least' }).find((p) => p.kind === 'fog').steps).toBe(8);
    expect(applyVideo(fogged(), { fogQuality: 'less' }).find((p) => p.kind === 'fog').steps).toBe(12);
    expect(applyVideo(fogged(), { fogQuality: 'low' }).find((p) => p.kind === 'fog').steps).toBe(16);
    expect(applyVideo(fogged(), { fogQuality: 'high' }).find((p) => p.kind === 'fog').steps).toBe(32);
  });
  it('reflections: probes drops ssr; half and full set its scale', () => {
    expect(kinds(applyVideo(high(), { reflections: 'probes' }))).not.toContain('ssr');
    expect(applyVideo(high(), { reflections: 'half' }).find((p) => p.kind === 'ssr').resolutionScale).toBe(0.5);
    expect(applyVideo(high(), { reflections: 'full' }).find((p) => p.kind === 'ssr').resolutionScale).toBe(1);
  });
  it('the post switches drop their pass; motion blur off is a scale of 0 and goes', () => {
    const k = kinds(applyVideo(high(), { bloom: 'off', lensFlare: 'off', godRays: 'off', motionBlur: 'off' }));
    for (const x of ['bloom', 'lensflare', 'godrays', 'motionBlur']) expect(k).not.toContain(x);
  });
  it('every field missing changes nothing', () => {
    expect(applyVideo(high(), {})).toEqual(high());
    expect(applyVideo(high(), null)).toEqual(high());
  });
  it('through passesFor, a video setting starts from every pass: mid with gi high gains SSGI, and CANNOT still wins over aa traa on nodes-webgl', () => {
    expect(kinds(passesFor('mid', hoth.sunny, 'webgpu', { ...refs, video: { gi: 'high', aa: 'traa' } }))).toEqual(expect.arrayContaining(['ssgi', 'traa']));
    const k = kinds(passesFor('high', hoth.sunny, 'nodes-webgl', { ...refs, video: { aa: 'traa' } }));
    expect(k).not.toContain('traa');
    expect(k).toContain('smaa');
  });
});
