import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createCubeDraw, keep } from './cube';
import { fakeRenderer } from './fixtures/renderer';
import { FACES } from './shaders';

describe('a cube drawn a face at a time', () => {
  it('draws the face asked for into its own target, and leaves the renderer as it was', () => {
    const cube = createCubeDraw({ size: 16, fragmentShader: 'void main() {}', uniforms: { uSeed: { value: 3 } } });
    const r = fakeRenderer();
    cube.face(r, 3);
    expect(r.render).toHaveBeenCalledTimes(1);
    expect(r.faces[0]).toEqual({ target: cube.target, face: 3 });
    expect(cube.material.uniforms.uFace.value.equals(FACES[3])).toBe(true);
    expect(r.drew).toEqual({ autoClear: true, toneMapping: THREE.NoToneMapping, xr: false });
    expect(r.target).toBe(r.before);
    expect(r.autoClear).toBe(false);
    expect(r.toneMapping).toBe(THREE.ACESFilmicToneMapping);
    expect(r.xr.enabled).toBe(true);
    cube.dispose();
  });

  it('is linear, 8 bits and without mipmaps unless told, and keeps the uniforms it was handed', () => {
    const shared = { uSeed: { value: 3 } };
    const cube = createCubeDraw({ size: 16, fragmentShader: 'void main() {}', uniforms: shared, defines: { FIELD_B: 1 } });
    expect(cube.texture.isCubeTexture).toBe(true);
    expect(cube.target.width).toBe(16);
    expect(cube.texture.type).toBe(THREE.UnsignedByteType);
    expect(cube.texture.colorSpace).toBe(THREE.NoColorSpace);
    expect(cube.texture.generateMipmaps).toBe(false);
    expect(cube.material.uniforms.uSeed).toBe(shared.uSeed);
    expect(cube.material.defines.FIELD_B).toBe(1);
    expect(cube.material.blending).toBe(THREE.NoBlending);
    cube.dispose();
  });

  it('draws nothing once disposed, or with no renderer', () => {
    const cube = createCubeDraw({ size: 16, fragmentShader: 'void main() {}' });
    cube.face(null, 0);
    cube.dispose();
    const r = fakeRenderer();
    cube.face(r, 0);
    expect(r.render).not.toHaveBeenCalled();
  });

  it('puts the renderer back even when the draw throws', () => {
    const r = fakeRenderer();
    expect(() =>
      keep(r, () => {
        r.setRenderTarget(null);
        throw new Error('lost');
      }),
    ).toThrow('lost');
    expect(r.target).toBe(r.before);
    expect(r.autoClear).toBe(false);
  });
});
