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

  it('draws a strip of a face and no more of it when asked, and leaves the target whole after', () => {
    const cube = createCubeDraw({ size: 16, fragmentShader: 'void main() {}' });
    const r = fakeRenderer();
    for (let k = 0; k < 4; k++) cube.face(r, 2, cube.target, [k, 4]);
    cube.face(r, 2);
    cube.face(r, 2, cube.target, [0, 1]);
    expect(r.strips).toEqual([[0, 0, 16, 4], [0, 4, 16, 4], [0, 8, 16, 4], [0, 12, 16, 4], null, null]);
    expect(cube.target.scissorTest).toBe(false);
    expect(cube.target.scissor.toArray()).toEqual([0, 0, 16, 16]);
    // (a size the strips do not divide: the last runs past the edge, and nothing is missed)
    const odd = createCubeDraw({ size: 10, fragmentShader: 'void main() {}' });
    for (let k = 0; k < 3; k++) odd.face(r, 0, odd.target, [k, 3]);
    expect(r.strips.slice(6)).toEqual([[0, 0, 10, 4], [0, 4, 10, 4], [0, 8, 10, 4]]);
    cube.dispose();
    odd.dispose();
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
