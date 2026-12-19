import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { rimToon } from './ink';
import { TOON_SKY, isPmrem, setToonSky, skyOnFigure, skyOnToon, toonSkyShader, turnOf } from './toonSky';

const TOON = THREE.ShaderLib.toon.fragmentShader;
// (a prefiltered cube as three r187's PMREMGenerator hands one over: fromScene's 256, its mips to 8 × 8)
const pmrem = (size = 256) => ({ isPMREMTexture: true, image: [], mipmaps: Array.from({ length: Math.log2(size) - 2 }, (_, i) => ({ width: size >> i, height: size >> i })) });
const sceneWith = (environment, intensity = 0.36) => ({ environment, environmentIntensity: intensity, environmentRotation: new THREE.Euler(0, 0.7, 0) });

describe('the sky’s light written into a toon material’s shader', () => {
  const out = toonSkyShader(TOON);
  it('reads the environment along the normal, in the world’s axes, into the indirect term before it is spent', () => {
    expect(out).toContain('irradiance += PI * textureLod( uToonEnv, uToonEnvTurn * toonSkyNormal, uToonEnvLod ).rgb * uToonEnvLevel;');
    expect(out).toContain('transformNormalByInverseViewMatrix( normal, viewMatrix )');
    expect(out.indexOf('irradiance += PI * textureLod')).toBeGreaterThan(out.indexOf('#include <lights_fragment_begin>'));
    expect(out.indexOf('irradiance += PI * textureLod')).toBeLessThan(out.indexOf('#include <lights_fragment_end>'));
  });
  it('reads a prefiltered cube at its roughest mip, as three’s getIBLIrradiance does, its sampler declared after the common chunk', () => {
    expect(out.indexOf('uniform samplerCube uToonEnv;')).toBeGreaterThan(out.indexOf('#include <common>'));
    expect(out).toContain('uniform float uToonEnvLod;');
    // (three r187 has no cube-UV sheet and no reader of one: an include of it would not compile)
    expect(out).not.toContain('cube_uv_reflection_fragment');
    expect(THREE.ShaderChunk.cube_uv_reflection_fragment).toBeUndefined();
    expect(THREE.ShaderChunk.envmap_physical_pars_fragment).toContain('textureLod( envMap, envMapRotation * worldNormal, ENVMAP_MAX_LOD )');
  });
  it('leaves the steps of the direct light and everything else as three wrote them', () => {
    const stripped = out.replace(/\nuniform samplerCube uToonEnv;[\s\S]*?uniform mat3 uToonEnvTurn;/, '').replace(/\nvec3 toonSkyGradient[\s\S]*?#define getGradientIrradiance toonSkyGradient/, '').replace(/\n#if defined\( RE_IndirectDiffuse \)\n\tif \( uToonEnvLevel[\s\S]*?#endif\n/, '');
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
  it('is the scene’s own, at its strength, read at its roughest mip', () => {
    const env = pmrem();
    expect(setToonSky(sceneWith(env, 0.36))).toBe(0.36);
    expect(TOON_SKY.uToonEnv.value).toBe(env);
    expect(TOON_SKY.uToonEnvLevel.value).toBe(0.36);
    expect(TOON_SKY.uToonEnvLod.value).toBe(5);
    // (a PMREM of another size is read too, at its own roughest)
    expect(setToonSky(sceneWith(pmrem(512), 1))).toBe(1);
    expect(TOON_SKY.uToonEnvLod.value).toBe(6);
  });
  it('is nought where the scene says its diffuse light comes from elsewhere', () => {
    expect(setToonSky(sceneWith(pmrem()), false)).toBe(0);
  });
  it('is nought, and not read, for no environment or one three has not prefiltered', () => {
    expect(setToonSky(sceneWith(null))).toBe(0);
    expect(setToonSky(sceneWith({ image: { width: 768, height: 1024 } }))).toBe(0);
    expect(TOON_SKY.uToonEnv.value).toBe(null);
    expect(isPmrem({ isPMREMTexture: true, mipmaps: [] })).toBe(false);
  });
  it('knows a PMREM three makes for what it is', () => {
    const gen = new THREE.PMREMGenerator({});
    const target = gen._allocateTarget.call({ _cubeSize: 256 });
    expect(isPmrem(target.texture)).toBe(true);
    expect(target.texture.mipmaps).toHaveLength(6);
    target.dispose();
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
