import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { DENSITY, LEAST, PCSS, PCSS_UNIFORMS, SEARCH_MOST, angularRadius, densityTable, filterRadius, pcssChunk, pcssOf, penumbraScale, penumbraWidth, searchRadius, setStar, tapsOf, teachPcss, texelsPer } from './starShadow';

describe('the star’s size', () => {
  it('is the half-angle its disc fills: the Sun from Earth, a quarter of a degree', () => {
    const deg = (angularRadius(696_000, 149_600_000) * 180) / Math.PI;
    expect(deg).toBeCloseTo(0.2666, 3);
  });
  it('fills half the sky from inside it, and nothing with no size', () => {
    expect(angularRadius(10, 5)).toBe(Math.PI / 2);
    expect(angularRadius(0, 5)).toBe(0);
  });
});

describe('the band', () => {
  it('is 2·gap·tan θ: a wing 2 m over the hull under the Sun, 1.9 cm', () => {
    const theta = angularRadius(696_000, 149_600_000);
    expect(penumbraWidth(2, theta)).toBeCloseTo(2 * 2 * Math.tan(theta), 9);
    expect(penumbraWidth(2, theta) * 100).toBeCloseTo(1.86, 2);
  });
  it('is nothing at contact and grows with the gap and the star', () => {
    expect(penumbraWidth(0, 0.1)).toBe(0);
    expect(penumbraWidth(-1, 0.1)).toBe(0);
    expect(penumbraWidth(4, 0.1)).toBeGreaterThan(penumbraWidth(2, 0.1));
    expect(penumbraWidth(2, 0.2)).toBeGreaterThan(penumbraWidth(2, 0.1));
  });
  it('in a cube’s UV is tan θ a unit of normalised depth', () => {
    expect(penumbraScale({ theta: 0.3 })).toBeCloseTo(Math.tan(0.3), 12);
    expect(penumbraScale({ theta: 0.3, depth: 2, width: 1 })).toBeCloseTo(2 * Math.tan(0.3), 12);
    expect(setStar(0.3)).toBeCloseTo(Math.tan(0.3), 12);
    expect(PCSS_UNIFORMS.uSlPenumbra.value).toBeCloseTo(Math.tan(0.3), 12);
  });
  it('is never filtered under LEAST texels, nor past the search that found its blockers', () => {
    const size = 4096;
    const scale = Math.tan(0.01);
    const search = searchRadius(0.8, scale, size);
    expect(search).toBeCloseTo(0.8 * scale, 12);
    expect(filterRadius(0, scale, size, search)).toBe(LEAST / size);
    expect(filterRadius(0.5, scale, size, search)).toBeCloseTo(0.5 * scale, 12);
    // (a blocker can't be further in front than the box's near face: its band never wider than the search)
    for (const gap of [0, 0.1, 0.4, 0.8, 2]) expect(filterRadius(gap, scale, size, search)).toBeLessThanOrEqual(search);
    expect(searchRadius(1, Math.tan(1.2), size)).toBe(SEARCH_MOST);
  });
});

describe('texels by class', () => {
  it('states a texel for a fighter, a capital and a moon-sized station at each level', () => {
    const t = densityTable();
    expect(Object.keys(t)).toEqual(Object.keys(DENSITY));
    // a 12 m fighter on Ultra: 3.1 mm; Low: 2.5 cm; a 1,600 m capital on Ultra: 41 cm
    expect(t.fighter.ultra * 1000).toBeCloseTo(3.08, 2);
    expect(t.fighter.low * 100).toBeCloseTo(2.46, 2);
    expect(t.capital.ultra).toBeCloseTo(0.41, 2);
    expect(t.fighter.ultra).toBeCloseTo(texelsPer(6, 4096), 12);
  });
});

describe('PCSS taps', () => {
  it('rise with the level, Low near three’s PCF', () => {
    const order = ['low', 'mid', 'high', 'ultra'].map((l) => tapsOf(PCSS[l]));
    for (let i = 1; i < order.length; i++) expect(order[i]).toBeGreaterThan(order[i - 1]);
    expect(tapsOf(PCSS.low)).toBeLessThanOrEqual(28);
    expect(pcssOf('nonsense')).toBe(PCSS.low);
  });
});

describe('the kernel in three’s chunk', () => {
  it('goes in before three’s basic getShadow, once', () => {
    const chunk = pcssChunk();
    expect(chunk).toBeTruthy();
    expect(chunk.match(/#elif defined\( SL_PCSS \)/g)).toHaveLength(1);
    expect(chunk.match(/float getShadow\( sampler2D shadowMap/g)).toHaveLength(3); // (VSM's, the kernel's and basic's)
    expect(chunk.match(/float getShadow\(/g)).toHaveLength(4); // (PCF, VSM, SL_PCSS, basic: zero duplicate getShadow overloads in SL_PCSS)
    expect(chunk.match(/float slDetailShadow\( sampler2DShadow shadowMap/g)).toHaveLength(1);
    expect(chunk.indexOf('SL_PCSS')).toBeLessThan(chunk.lastIndexOf('float getShadow( sampler2D shadowMap'));
    expect(pcssChunk(chunk)).toBe(chunk);
    expect(pcssChunk('nothing to hang on')).toBeNull();
  });
  it('rides the finish’s one compile hook: taught once, only on a finished material, its taps in the program key', async () => {
    const { teachFinish } = await import('./finish');
    const bare = new THREE.MeshStandardMaterial();
    expect(teachPcss(bare, 'ultra')).toBe(false); // (no finish, no second hook)
    const m = new THREE.MeshStandardMaterial();
    let before = 0;
    m.onBeforeCompile = () => (before += 1);
    m.userData.maskSafe = true;
    expect(teachFinish(m)).toBe(true);
    const hook = m.onBeforeCompile;
    expect(teachPcss(m, 'ultra')).toBe(true);
    expect(teachPcss(m, 'ultra')).toBe(false);
    expect(m.onBeforeCompile).toBe(hook); // (no hook of its own)
    const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader, uniforms: {}, defines: {} };
    m.onBeforeCompile(shader, null);
    expect(before).toBe(1);
    expect(shader.fragmentShader).toContain('#elif defined( SL_PCSS )');
    expect(shader.defines).toMatchObject({ SL_PCSS: '', SL_PCSS_SEARCH: 16, SL_PCSS_FILTER: 32 });
    expect(shader.uniforms.uSlPenumbra).toBe(PCSS_UNIFORMS.uSlPenumbra);
    expect(m.customProgramCacheKey()).toContain('pcss16.32');
  });
});
