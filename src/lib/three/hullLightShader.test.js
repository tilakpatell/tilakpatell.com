import { describe, expect, it } from 'vitest';
import { ShaderChunk, ShaderLib } from 'three';
import { hullLightShader } from './hullLightShader';
import { finishShader } from './light/finish';

const standard = () => ({ vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader });

describe("the rest of the Star Destroyer's bake, read in the plating's shader", () => {
  it('multiplies contact occlusion into the indirect light and dims the reflection by sky visibility, after three’s own occlusion', () => {
    const { fragmentShader: fs, swapped } = hullLightShader(standard());
    expect(swapped).toEqual({ pars: true, ao: true, sky: true });
    const ao = fs.indexOf('#include <aomap_fragment>');
    expect(fs.indexOf('reflectedLight.indirectDiffuse *= hlBake.b')).toBeGreaterThan(ao);
    expect(fs).toContain('reflectedLight.indirectSpecular *= mix( 1.0, hlBake.g, uHlSky )');
  });

  it('wraps the probe’s and the environment’s irradiance after three declares them, and leaves its chunks as includes', () => {
    const { fragmentShader: fs } = hullLightShader(standard(), { bent: true });
    expect(fs).toContain('#define HULL_BENT');
    const pars = fs.indexOf('#include <lights_pars_begin>');
    expect(fs.indexOf('#define getLightProbeIrradiance( probe, n ) hlProbeIrradiance( probe, n )')).toBeGreaterThan(pars);
    expect(fs).toContain('#define getIBLIrradiance( n ) hlIBLIrradiance( n )');
    // (the chunks stay for the space light's finish to expand)
    expect(fs).toContain('#include <lights_fragment_begin>');
    expect(fs).toContain('#include <lights_fragment_maps>');
  });

  it('composes with the space light’s finish in either order: its traced shadow and this sky both stand', () => {
    for (const order of ['hull first', 'finish first']) {
      let sh = standard();
      const hull = (s) => ({ ...s, fragmentShader: hullLightShader(s, { bent: true }).fragmentShader });
      const finish = (s) => {
        const out = finishShader(s, ShaderChunk);
        expect(out.swapped.traced, order).toBe(true);
        return { vertexShader: out.vertexShader, fragmentShader: out.fragmentShader };
      };
      sh = order === 'hull first' ? finish(hull(sh)) : hull(finish(sh));
      expect(sh.fragmentShader, order).toContain('hlProbeIrradiance');
      expect(sh.fragmentShader, order).toContain('slTrace'); // (the finish's traced key, ./light/traced.js)
      expect(sh.fragmentShader, order).toContain('hlBake.g');
    }
  });

  it('declares the bent map only when it is bound, and reads it from the second UVs', () => {
    expect(hullLightShader(standard()).fragmentShader).not.toContain('#define HULL_BENT');
    const bentFs = hullLightShader(standard(), { bent: true }).fragmentShader;
    expect(bentFs).toContain('texture2D( uHlBent, vAoMapUv )');
    expect(bentFs).toContain('dot( b, b ) > 0.01');
  });

  it('swaps nothing in a shader with no occlusion or light chunk', () => {
    const plain = { fragmentShader: 'void main() { gl_FragColor = vec4( 1.0 ); }' };
    const out = hullLightShader(plain, { bent: true });
    expect(out.fragmentShader).toBe(plain.fragmentShader);
    expect(Object.values(out.swapped).some(Boolean)).toBe(false);
  });
});
