import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SCAN_GLSL, TINTS, groundGeometry, groundMaterial, meansOf, sizesOf } from './draw';
import SCANS from '../../../../public/cc0/galaxy/index.json';
import { ROLES } from './splat';

const grid = { n: 3, step: 10, half: 10, heights: Float32Array.from([0, 1, 2, 0, 1, 2, 0, 1, 2]) };
const splat = new Float32Array(9 * 4).fill(0.25);

describe('the ground drawn', () => {
  it('is the grid as a mesh with its splat on each vertex', () => {
    const g = groundGeometry(THREE, { grid, splat });
    expect(g.attributes.position.count).toBe(9);
    expect(g.attributes.splat.itemSize).toBe(4);
    expect(g.index.count).toBe(24);
    expect(g.attributes.position.getY(2)).toBe(2);
    expect(g.attributes.position.getX(0)).toBe(-10);
  });

  it('wears each scan at its real size', () => {
    const sizes = sizesOf(SCANS);
    expect(sizes).toEqual(ROLES.map((r) => SCANS[r].metres));
    meansOf(SCANS).forEach((m) => expect(m).toBeGreaterThan(0.3));
    expect(groundMaterial(THREE, [], { sizes }).userData.groundUniforms.uSizes.value.x).toBe(sizes[0]);
    ROLES.forEach((r) => expect(TINTS[r]).toBeTypeOf('number'));
  });

  it('puts its blend into three’s own standard shader where three’s chunks still are', () => {
    const m = groundMaterial(THREE, []);
    const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    m.onBeforeCompile(sh);
    expect(sh.vertexShader).toContain(SCAN_GLSL.vertexBody);
    for (const part of ['color', 'arm', 'normal', 'occlusion']) expect(sh.fragmentShader).toContain(SCAN_GLSL[part]);
    expect(sh.fragmentShader).not.toContain('#include <roughnessmap_fragment>');
    expect(Object.keys(sh.uniforms)).toEqual(expect.arrayContaining(['uC0', 'uN3', 'uA2', 'uSizes', 'uMeans', 'uTints']));
  });
});
