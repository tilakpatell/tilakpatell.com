import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { createFigureBatch } from './batch';
import { bend, fixtureFigure } from './fixture';
import { ROW, flatten, solve } from './pose';

const make = (n, opts) => {
  const figs = Array.from({ length: n }, () => fixtureFigure({ segments: 3 }));
  const batch = createFigureBatch({ mesh: figs[0].mesh, max: 8, ...opts });
  return { figs, batch };
};

describe('createFigureBatch', () => {
  it('draws the figures shown, compacted, each its own rows and place', () => {
    const { figs, batch } = make(3);
    const ids = figs.map((f) => batch.add(f.model, f.mesh));
    figs.forEach((f, i) => {
      bend(f.bones, i + 0.5);
      f.model.position.set(i * 2, 0, 0);
    });
    batch.show(ids[1], false);
    batch.update();
    expect(batch.count).toBe(2);
    // instance 1 is the third figure: its rows and place
    const want = solve(flatten(figs[2].model, figs[2].mesh), new Float32Array(figs[2].mesh.skeleton.bones.length * ROW));
    const span = want.length;
    expect([...batch.palette.data.subarray(span, span * 2)]).toEqual([...want]);
    const m = new THREE.Matrix4();
    batch.mesh.getMatrixAt(1, m);
    expect(m.elements[12]).toBeCloseTo(4);
  });

  it('writes nothing for a held figure, and everything once instances move', () => {
    const { figs, batch } = make(2);
    const [a, b] = figs.map((f) => batch.add(f.model, f.mesh));
    batch.update();
    const span = figs[0].mesh.skeleton.bones.length * ROW;
    const before = batch.palette.data.slice(0, span);
    bend(figs[0].bones, 2);
    batch.hold(a);
    batch.update();
    expect([...batch.palette.data.subarray(0, span)]).toEqual([...before]); // (held: last frame's)
    batch.update();
    expect([...batch.palette.data.subarray(0, span)]).not.toEqual([...before]); // (the hold was for a frame)
    // b leaves: a's instance is unchanged, but every drawn figure is written again
    batch.remove(b);
    batch.hold(a);
    bend(figs[0].bones, 4);
    const was = batch.palette.data.slice(0, span);
    batch.update();
    expect(batch.count).toBe(1);
    expect([...batch.palette.data.subarray(0, span)]).not.toEqual([...was]);
  });

  it('finds a clone’s skin by its body’s geometry', () => {
    const { model, mesh } = fixtureFigure({ segments: 3 });
    const batch = createFigureBatch({ mesh, max: 4 });
    const copy = clone(model);
    const id = batch.add(copy);
    batch.update();
    expect(batch.has(id)).toBe(true);
    expect(batch.count).toBe(1);
  });

  it('refuses another body or none', () => {
    const { batch } = make(1);
    expect(() => batch.add(new THREE.Group())).toThrow();
    const other = fixtureFigure({ segments: 5 });
    expect(() => batch.add(other.model, other.mesh)).toThrow();
    expect(() => createFigureBatch({ mesh: new THREE.Mesh() })).toThrow();
  });

  it('skins its shadows when it casts them', () => {
    const { batch } = make(1, { castShadow: true });
    expect(batch.mesh.customDepthMaterial).toBeTruthy();
    expect(batch.mesh.customDistanceMaterial).toBeTruthy();
    batch.dispose();
  });
});
