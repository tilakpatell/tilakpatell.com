import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { rimToon } from './ink';
import { ENV_SHEET, TOON_SKY, setToonSky, skyOnFigure, skyOnToon, toonSkyShader, turnOf } from './toonSky';

const TOON = THREE.ShaderLib.toon.fragmentShader;
const sheet = (w = ENV_SHEET.width, h = ENV_SHEET.height) => ({ image: { width: w, height: h } });
const sceneWith = (environment, intensity = 0.36) => ({ environment, environmentIntensity: intensity, environmentRotation: new THREE.Euler(0, 0.7, 0) });

describe('the sky’s light written into a toon material’s shader', () => {
  const out = toonSkyShader(TOON);
  it('reads the environment along the normal, in the world’s axes, into the indirect term before it is spent', () => {
    expect(out).toContain('irradiance += PI * textureCubeUV( uToonEnv, uToonEnvTurn * toonSkyNormal, 1.0 ).rgb * uToonEnvLevel;');
    expect(out).toContain('inverseTransformDirection( normal, viewMatrix )');
    expect(out.indexOf('irradiance += PI * textureCubeUV')).toBeGreaterThan(out.indexOf('#include <lights_fragment_begin>'));
    expect(out.indexOf('irradiance += PI * textureCubeUV')).toBeLessThan(out.indexOf('#include <lights_fragment_end>'));
  });
  it('brings three’s own reader and the sizes of a 256 environment’s sheet, after the common chunk', () => {
    expect(out.indexOf('#include <cube_uv_reflection_fragment>')).toBeGreaterThan(out.indexOf('#include <common>'));
    expect(out).toContain('#define CUBEUV_MAX_MIP 8.0');
    expect(out).toContain(`#define CUBEUV_TEXEL_HEIGHT ${1 / 1024}`);
    expect(out).toContain(`#define CUBEUV_TEXEL_WIDTH ${1 / 768}`);
  });
  it('leaves the steps of the direct light and everything else as three wrote them', () => {
    const stripped = out.replace(/\n#ifndef ENVMAP_TYPE_CUBE_UV[\s\S]*?uniform mat3 uToonEnvTurn;/, '').replace(/\nvec3 toonSkyGradient[\s\S]*?#define getGradientIrradiance toonSkyGradient/, '').replace(/\n#if defined\( RE_IndirectDiffuse \)\n\tif \( uToonEnvLevel[\s\S]*?#endif\n/, '');
    expect(stripped).toBe(TOON);
  });
  it('stretches the ramp so its dark end is nought where the sky is on, and leaves it be where it is not', () => {
    const at = out.indexOf('vec3 toonSkyGradient(');
    expect(at).toBeGreaterThan(out.indexOf('#include <gradientmap_pars_fragment>'));
    expect(out.indexOf('#define getGradientIrradiance toonSkyGradient')).toBeLessThan(out.indexOf('#include <lights_toon_pars_fragment>'));
    expect(out).toContain('if ( uToonEnvLevel <= 0.0 ) return ramp;');
    expect(out).toContain('max( ( ramp - toonSkyFloor ) / max( 1.0 - toonSkyFloor, 0.001 ), 0.0 )');
    // (the stretch itself: the floor to nought, the top kept, the order between kept)
    const stretch = (r, lo) => Math.max((r - lo) / Math.max(1 - lo, 0.001), 0);
    expect(stretch(133 / 255, 133 / 255)).toBe(0);
    expect(stretch(1, 133 / 255)).toBeCloseTo(1, 12);
    expect(stretch(0.8, 0.52)).toBeGreaterThan(stretch(0.6, 0.52));
  });
  it('is written once, and not at all into a shader without the places for it', () => {
    expect(toonSkyShader(out)).toBe(out);
    expect(toonSkyShader('void main() {}')).toBe('void main() {}');
  });
  it('adds nothing where the level is nought: a scene lit by a probe is not lit twice', () => {
    expect(out).toContain('if ( uToonEnvLevel > 0.0 ) {');
  });
});

describe('a toon material taught the sky', () => {
  it('is patched as it compiles, after whatever patched it before, with the shared uniforms', () => {
    const m = new THREE.MeshToonMaterial();
    const seen = [];
    m.onBeforeCompile = (s) => seen.push(s.fragmentShader.includes('uToonEnvLevel'));
    skyOnToon(m);
    const shader = { uniforms: {}, fragmentShader: TOON };
    m.onBeforeCompile(shader, null);
    expect(seen).toEqual([false]);
    expect(shader.fragmentShader).toBe(toonSkyShader(TOON));
    expect(shader.uniforms.uToonEnvLevel).toBe(TOON_SKY.uToonEnvLevel);
    expect(shader.uniforms.uToonEnv).toBe(TOON_SKY.uToonEnv);
  });
  it('has a program of its own, and is taught once', () => {
    const plain = new THREE.MeshToonMaterial();
    const m = skyOnToon(new THREE.MeshToonMaterial());
    expect(m.customProgramCacheKey()).not.toBe(plain.customProgramCacheKey());
    const key = m.customProgramCacheKey();
    expect(skyOnToon(m).customProgramCacheKey()).toBe(key);
  });
  it('leaves any other material alone, and a copy unmarked', () => {
    const std = new THREE.MeshStandardMaterial();
    const hook = std.onBeforeCompile;
    expect(skyOnToon(std).onBeforeCompile).toBe(hook);
    const m = skyOnToon(new THREE.MeshToonMaterial());
    expect(m.userData.toonSky).toBe(true);
    expect(m.clone().userData.toonSky).toBeUndefined();
  });
});

describe('the scene’s environment handed to them each frame', () => {
  it('is the scene’s own, at its strength', () => {
    const env = sheet();
    expect(setToonSky(sceneWith(env, 0.36))).toBe(0.36);
    expect(TOON_SKY.uToonEnv.value).toBe(env);
    expect(TOON_SKY.uToonEnvLevel.value).toBe(0.36);
  });
  it('is nought where the scene says its diffuse light comes from elsewhere', () => {
    expect(setToonSky(sceneWith(sheet()), false)).toBe(0);
  });
  it('is nought, and not read, for no environment or one of another size', () => {
    expect(setToonSky(sceneWith(null))).toBe(0);
    expect(setToonSky(sceneWith(sheet(1536, 2048)))).toBe(0);
    expect(TOON_SKY.uToonEnv.value).toBe(null);
  });
  it('turns as three turns an environment for its own materials', () => {
    const rotation = new THREE.Euler(0, 0.7, 0);
    const want = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, -0.7, 0)));
    const got = turnOf(rotation);
    for (let i = 0; i < 9; i++) expect(got.elements[i]).toBeCloseTo(want.elements[i], 12);
    // (the scene's own rotation is not written over)
    expect(rotation.y).toBe(0.7);
  });
});

describe('a figure handed to the sky', () => {
  it('teaches every toon material under it, puts its rim out, and leaves the rest', () => {
    const toon = rimToon(new THREE.MeshToonMaterial(), { strength: 0.35 });
    const plain = new THREE.MeshToonMaterial();
    const std = new THREE.MeshStandardMaterial();
    const root = new THREE.Group();
    root.add(new THREE.Mesh(new THREE.BufferGeometry(), toon), new THREE.Mesh(new THREE.BufferGeometry(), [plain, std]));
    expect(skyOnFigure(root)).toBe(2);
    expect(toon.userData.toonSky).toBe(true);
    expect(plain.userData.toonSky).toBe(true);
    expect(toon.userData.rim.rimStrength.value).toBe(0);
    expect(std.userData.toonSky).toBeUndefined();
    // (the rim's own patch still runs, then the sky's)
    const shader = { uniforms: {}, fragmentShader: THREE.ShaderLib.toon.fragmentShader };
    toon.onBeforeCompile(shader, null);
    expect(shader.fragmentShader).toContain('rimStrength');
    expect(shader.fragmentShader).toContain('uToonEnvLevel');
  });
  it('is nothing for nobody', () => {
    expect(skyOnFigure(null)).toBe(0);
  });
});
