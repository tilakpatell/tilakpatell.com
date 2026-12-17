import { describe, expect, it } from 'vitest';
import { ShaderChunk, ShaderLib } from 'three';
import { hullLightShader } from './hullLightShader';

const standard = () => ({ fragmentShader: ShaderLib.standard.fragmentShader });

describe("the rest of the Star Destroyer's bake, read in the plating's shader", () => {
  it('multiplies contact occlusion into the indirect light and dims the reflection by sky visibility, after three’s own occlusion', () => {
    const { fragmentShader: fs, swapped } = hullLightShader(standard(), { chunks: ShaderChunk });
    expect(swapped).toEqual({ pars: true, ao: true, probe: true, ibl: true });
    const ao = fs.indexOf('#include <aomap_fragment>');
    expect(fs.indexOf('reflectedLight.indirectDiffuse *= hlBake.b')).toBeGreaterThan(ao);
    expect(fs).toContain('reflectedLight.indirectSpecular *= mix( 1.0, hlBake.g, uHlSky )');
  });

  it('turns the probe’s and the environment’s irradiance to the bent normal, and never the sun’s or the reflection’s', () => {
    const { fragmentShader: fs } = hullLightShader(standard(), { bent: true, chunks: ShaderChunk });
    expect(fs).toContain('#define HULL_BENT');
    expect(fs).toContain('getLightProbeIrradiance( lightProbe, hlSkyNormal )');
    expect(fs).toContain('getIBLIrradiance( hlSkyNormal )');
    expect(fs).not.toContain('getLightProbeIrradiance( lightProbe, geometryNormal )');
    // (the reflection keeps the surface's normal, the direct lights theirs)
    expect(fs).toContain('getIBLRadiance( geometryViewDir, geometryNormal, material.roughness )');
    expect(fs).toContain('RE_Direct( directLight, geometryPosition, geometryNormal');
    // (the sky normal is set before any light is summed)
    expect(fs.indexOf('vec3 hlSkyNormal = geometryNormal')).toBeLessThan(fs.indexOf('getLightProbeIrradiance( lightProbe, hlSkyNormal )'));
  });

  it('declares the bent map only when it is bound, and reads it from the second UVs', () => {
    const without = hullLightShader(standard(), { chunks: ShaderChunk }).fragmentShader;
    expect(without).not.toContain('#define HULL_BENT');
    const withBent = hullLightShader(standard(), { bent: true, chunks: ShaderChunk }).fragmentShader;
    expect(withBent).toContain('texture2D( uHlBent, vAoMapUv )');
  });

  it('swaps nothing in a shader with no occlusion or light chunk', () => {
    const plain = { fragmentShader: 'void main() { gl_FragColor = vec4( 1.0 ); }' };
    const out = hullLightShader(plain, { bent: true, chunks: ShaderChunk });
    expect(out.fragmentShader).toBe(plain.fragmentShader);
    expect(Object.values(out.swapped).some(Boolean)).toBe(false);
  });
});
