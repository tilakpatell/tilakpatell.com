import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { OPEN, SHEET_DEPTH, castBothSides, openShare, sheetDepthMaterial } from './sheetShadow';

const casting = (mesh) => Object.assign(mesh, { castShadow: true, receiveShadow: true });

describe('a ship’s open sheets in its own shadow', () => {
  it('tells an open sheet from a closed hull, its seams welded', () => {
    expect(openShare(new THREE.PlaneGeometry(3, 3, 8, 8))).toBeGreaterThan(OPEN);
    expect(openShare(new THREE.BoxGeometry(1, 1, 1, 4, 4, 4))).toBe(0);
    expect(openShare(new THREE.SphereGeometry(1, 32, 16))).toBe(0);
    expect(openShare(new THREE.BoxGeometry(1, 1, 1).toNonIndexed())).toBe(0);
  });

  it('casts a material only open parts wear from both sides, each with its own slope-pushed depth', () => {
    const group = new THREE.Group();
    const hull = casting(new THREE.Mesh(new THREE.BoxGeometry(4, 1, 10), new THREE.MeshStandardMaterial()));
    const fin = casting(new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 4, 4), new THREE.MeshStandardMaterial()));
    const plate = casting(new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), hull.material));
    const grille = casting(new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 4, 4), new THREE.MeshStandardMaterial({ map: new THREE.Texture(), alphaTest: 0.5 })));
    group.add(hull, fin, plate, grille);
    castBothSides(group);
    expect(fin.material.shadowSide).toBe(THREE.DoubleSide);
    expect(fin.customDepthMaterial).toBe(sheetDepthMaterial(fin.material));
    expect(fin.customDepthMaterial).toMatchObject({ polygonOffset: true, polygonOffsetFactor: SHEET_DEPTH.factor, polygonOffsetUnits: SHEET_DEPTH.units, depthPacking: THREE.RGBADepthPacking });
    // (a cut-out sheet keeps a depth material of its own, so its holes stay its own)
    expect(grille.customDepthMaterial).not.toBe(fin.customDepthMaterial);
    // (a closed hull, and a sheet sharing its material, keep three's back faces and depth pass)
    expect(hull.material.shadowSide).toBeNull();
    expect(hull.customDepthMaterial).toBeUndefined();
    expect(plate.customDepthMaterial).toBeUndefined();
  });

  it('leaves what does not cast, and is the same the second time', () => {
    const group = new THREE.Group();
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial());
    const fin = casting(new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 2, 2), new THREE.MeshStandardMaterial()));
    group.add(glass, fin);
    castBothSides(group);
    const depth = fin.customDepthMaterial;
    castBothSides(group);
    expect(glass.material.shadowSide).toBeNull();
    expect(glass.customDepthMaterial).toBeUndefined();
    expect(fin.customDepthMaterial).toBe(depth);
  });

  it('matches exact open-edge ratios for empty, partial and large-coordinate meshes', () => {
    const empty = new THREE.BufferGeometry();
    empty.setAttribute('position', new THREE.Float32BufferAttribute([], 3));
    expect(openShare(empty)).toBe(0);

    // One quad (2 tris, 5 unique edges: 4 boundary, 1 shared)
    const quad = new THREE.BufferGeometry();
    quad.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3));
    quad.setIndex([0, 1, 2, 0, 2, 3]);
    expect(openShare(quad)).toBeCloseTo(4 / 5, 12);

    // Same quad shifted past Int32 quantized range (uses fallback Map cleanly)
    const far = new THREE.BufferGeometry();
    const big = 3e6; // 3e6 * 1e4 = 3e10 > 2^31 - 1
    far.setAttribute('position', new THREE.Float32BufferAttribute([big, 0, 0, big + 1, 0, 0, big + 1, 1, 0, big, 1, 0], 3));
    far.setIndex([0, 1, 2, 0, 2, 3]);
    expect(openShare(far)).toBeCloseTo(4 / 5, 12);
  });
});
