import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import * as nodes from './grassNodes';
import { createGroundMap } from './groundmapNodes';
import { createWind } from './windNodes';

const AREA = { x0: -10, z0: -10, w: 20, d: 20 };
const paint = () => 1;
// a long array by its length, its sum and a few of its entries
const sampled = (a, at) => [a.length, [...a].reduce((s, v) => s + v, 0), ...at.map((i) => a[i])];

// what the GLSL original (./grass.js) made when it was deleted (2026-12-05):
// the blades of a 6 by 3 patch (aBlade, sampled), and its uniforms once set
const BLADES = [324, 59.551340052857995, -1.4942647218704224, -1.4696404933929443, 0.9769076108932495, -0.6574759483337402, -1.2444918155670166, 0.4055216908454895, -1.0526129007339478, 0.15798921883106232, 0.19037552177906036, 1.3944095373153687, 1.305955410003662, 0.8301389217376709];
const UNIFORMS = { uGrassCentre: [3, 4], uGrassSize: 3, uGrassHeight: 0.8, uGrassWidth: 0.1, uGrassRoot: 0.2 };

describe('grassNodes, the twin of grass', () => {
  it('the same blades', () => {
    expect(sampled(nodes.grassGeometry({ side: 6, size: 3 }).attributes.aBlade.array, [0, 1, 2, 9, 10, 11, 162, 163, 164, 321, 322, 323])).toEqual(BLADES);
  });

  it('the same mesh, flags and uniforms, centred and set the same', () => {
    const n = nodes.createGrass({ ground: createGroundMap({ area: AREA, size: 4, paint }), wind: createWind(), side: 6, size: 3 });
    expect(n.material.isMeshLambertNodeMaterial).toBe(true);
    expect(n.material.side).toBe(THREE.DoubleSide);
    expect(n.mesh).toMatchObject({ name: 'grass', frustumCulled: false, castShadow: false, receiveShadow: false });
    expect(Object.keys(n.uniforms).sort()).toEqual(Object.keys(UNIFORMS).sort());
    n.update({ x: 3, z: 4 });
    n.set({ height: 0.8, width: 0.1, root: 0.2 });
    for (const k of Object.keys(UNIFORMS)) expect(n.uniforms[k].value?.toArray?.() ?? n.uniforms[k].value).toEqual(UNIFORMS[k]);
    expect(n.material.customProgramCacheKey()).toContain('grass');
  });

  it('laid down near the camera only when asked: the same uniforms either way', () => {
    const ground = createGroundMap({ area: AREA, size: 4, paint });
    const a = nodes.createGrass({ ground, wind: createWind(), side: 6, size: 3 });
    const b = nodes.createGrass({ ground, wind: createWind(), side: 6, size: 3, near: 4 });
    expect(Object.keys(b.uniforms).sort()).toEqual(Object.keys(a.uniforms).sort());
    expect(b.mesh).toMatchObject({ name: 'grass', castShadow: false, receiveShadow: false });
  });

  it('grows curved blades when asked: five corners and three triangles each, tapering to one tip', () => {
    const g = nodes.grassGeometry({ side: 4, size: 2, shape: 'blade' });
    expect(g.getAttribute('position').count).toBe(16 * 5);
    expect(g.getIndex().count).toBe(16 * 9);
    const pos = g.getAttribute('position');
    // (the root two wide, the middle pair narrower, the tip a point)
    expect([pos.getX(0), pos.getX(1)]).toEqual([-1, 1]);
    expect(Math.abs(pos.getX(2))).toBeLessThan(1);
    expect([pos.getX(4), pos.getY(4)]).toEqual([0, 1]);
    // (and the one triangle a blade, as before, unless asked)
    expect(nodes.grassGeometry({ side: 4, size: 2 }).getIndex()).toBeNull();
  });

  it('gives every blade one normal, straight up, read once a draw: a hook that reads the geometry’s finds it', () => {
    for (const shape of ['tri', 'blade']) {
      const n = nodes.grassGeometry({ side: 4, size: 2, shape }).getAttribute('normal');
      expect(n.isInstancedBufferAttribute).toBe(true);
      expect(Array.from(n.array)).toEqual([0, 1, 0]);
    }
  });

  it('grows them four to a tuft: each two-by-two block of cells round one root, a few centimetres off it', () => {
    const side = 8;
    const size = 4;
    const g = nodes.grassGeometry({ side, size, shape: 'blade', tufts: true });
    const b = g.getAttribute('aBlade');
    const at = (k) => [b.getX(k * 5), b.getY(k * 5)];
    const { centres } = nodes.bladeLayout({ side, size });
    const cell = size / side;
    for (let iz = 0; iz < side; iz++)
      for (let ix = 0; ix < side; ix++) {
        const root = (iz - (iz % 2)) * side + (ix - (ix % 2));
        const [x, z] = at(iz * side + ix);
        expect(Math.hypot(x - centres[root * 2], z - centres[root * 2 + 1])).toBeLessThanOrEqual(0.8 * cell + 1e-6);
      }
  });

  it('keys a curved blade’s program apart from the triangle’s', () => {
    const ground = createGroundMap({ area: AREA, size: 4, paint });
    const a = nodes.createGrass({ ground, wind: createWind(), side: 6, size: 3 });
    const b = nodes.createGrass({ ground, wind: createWind(), side: 6, size: 3, shape: 'blade', tufts: true });
    expect(b.material.customProgramCacheKey()).toContain('blade');
    expect(a.material.customProgramCacheKey()).not.toContain('blade');
  });

  it('puts the root’s shade in the colour when asked, so a look reading dim light as shadow sees the blade as lit as its ground', () => {
    const make = (more = {}) => nodes.createGrass({ ground: createGroundMap({ area: AREA, size: 4, paint }), wind: createWind(), side: 6, size: 3, ...more });
    const lit = make();
    const own = make({ rootInColour: true });
    expect(lit.material.customProgramCacheKey()).toContain('grass:root');
    expect(own.material.customProgramCacheKey()).not.toContain('grass:root');
    expect(own.material.customProgramCacheKey()).toContain('grass:colour|root');
    // (the same uniform drives it either way)
    own.set({ root: 0.6 });
    expect(own.uniforms.uGrassRoot.value).toBe(0.6);
  });
});

