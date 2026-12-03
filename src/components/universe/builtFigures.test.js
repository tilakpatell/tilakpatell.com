import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BUILT_LOOKS, buildFigure } from './builtFigures';
import * as figures from './footFigures';
import { METRE } from './foot';

const boxOf = (fig) => {
  fig.update(1 / 60, 0);
  fig.model.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(fig.model);
};
const sizeOf = (mesh) => {
  mesh.geometry.computeBoundingBox();
  const s = mesh.geometry.boundingBox.getSize(new THREE.Vector3()).multiply(mesh.getWorldScale(new THREE.Vector3()));
  return s;
};

describe('people built from shapes', () => {
  it('knows how to dress the crews’ people, and dresses anyone else as Han', () => {
    for (const who of ['han', 'luke', 'chewie', 'stormtrooper', 'scout', 'jackscrew']) expect(BUILT_LOOKS).toContain(who);
    const han = buildFigure({ tall: 1.85, src: { built: 'han' } }, 1);
    const rick = buildFigure({ tall: 1.85, src: { built: 'rick' } }, 1);
    const colours = (fig) => {
      const out = [];
      fig.model.traverse((o) => o.isMesh && out.push(o.material.color.getHexString()));
      return out;
    };
    expect(colours(rick)).toEqual(colours(han));
    expect(colours(buildFigure({ tall: 2.28, src: { built: 'chewie' } }, 1))).not.toEqual(colours(han));
    han.dispose();
    rick.dispose();
  });

  it('stands every person the height asked, feet on the ground', () => {
    for (const who of BUILT_LOOKS) {
      const fig = buildFigure({ tall: 1.8, src: { built: who } }, 3);
      const box = boxOf(fig);
      expect(box.min.y, who).toBeGreaterThan(-0.05 * METRE);
      expect(box.min.y, who).toBeLessThan(0.05 * METRE);
      expect(box.max.y, who).toBeGreaterThan(1.7 * METRE);
      expect(box.max.y, who).toBeLessThan(1.95 * METRE);
      fig.dispose();
    }
  });

  it('gives a person a person’s shape: a head about an eighth of them, shoulders wider than the waist, a neck', () => {
    const fig = buildFigure({ tall: 1.85, src: { built: 'han' } }, 7);
    const box = boxOf(fig);
    const tall = box.max.y - box.min.y;
    const head = fig.bones.Head.children[0];
    const share = sizeOf(head).y / tall;
    // (a toy's head is a fifth of it; a person's between a ninth and a seventh)
    expect(share).toBeGreaterThan(1 / 9);
    expect(share).toBeLessThan(1 / 6.4);
    // the body: widest at the shoulders, narrower at the waist (a lathe's profile, not a capsule)
    const torso = fig.bones.Spine.children[0];
    expect(torso.geometry.type).toBe('LatheGeometry');
    const p = torso.geometry.attributes.position;
    let waist = 0;
    let shoulders = 0;
    for (let i = 0; i < p.count; i++) {
      const r = Math.hypot(p.getX(i), p.getZ(i));
      if (Math.abs(p.getY(i) + 0.07) < 0.01) waist = Math.max(waist, r);
      if (Math.abs(p.getY(i) - 0.13) < 0.01) shoulders = Math.max(shoulders, r);
    }
    expect(shoulders).toBeGreaterThan(waist * 1.25);
    // (every part its own shape and paint, all freed with it)
    let meshes = 0;
    fig.model.traverse((o) => o.isMesh && meshes++);
    expect(meshes).toBeGreaterThan(20);
    expect(meshes).toBeLessThan(32);
    fig.dispose();
  });

  it('hangs Han’s vest open down the front, and closes a harness all the way round', () => {
    const arc = (who) => {
      const fig = buildFigure({ tall: 1.85, src: { built: who } }, 2);
      const vest = fig.bones.Spine.children[1];
      const { phiStart, phiLength } = vest.geometry.parameters;
      fig.dispose();
      return [phiStart, phiLength];
    };
    const [from, round] = arc('han');
    expect(from).toBeGreaterThan(0.3);
    expect(round).toBeLessThan(Math.PI * 2 - 0.6);
    // (the gap is centred on the way it faces, +z: a lathe's sweep starts there)
    expect(from * 2 + round).toBeCloseTo(Math.PI * 2, 6);
    expect(arc('luke')).toEqual([0, Math.PI * 2]);
  });

  it('walks by the ground it covers and stands still when it doesn’t', () => {
    const fig = buildFigure({ tall: 1.85, src: { built: 'han' } }, 5);
    fig.update(0.1, 0, { speed: 0, side: 0 });
    expect(fig.bones.RightArm.rotation.x).toBeCloseTo(0, 6);
    let swung = 0;
    for (let i = 0; i < 30; i++) {
      fig.update(1 / 30, 1, { speed: 2 * METRE, side: 0 });
      swung = Math.max(swung, Math.abs(fig.bones.RightArm.rotation.x));
    }
    expect(swung).toBeGreaterThan(0.1);
    fig.dispose();
  });

  it('is what footFigures’ built hands out, each on a seed of its own', () => {
    const a = figures.built({ id: 'han', tall: 1.85, src: { built: 'han' } });
    expect(a.built).toBe(true);
    expect(a.bones.Head.name).toBe('Head');
    a.dispose();
    for (const kind of ['artoo', 'probe']) {
      const fig = buildFigure({ tall: 1.09, src: { built: kind } }, 4);
      expect(boxOf(fig).max.y).toBeGreaterThan(0.8 * METRE);
      fig.dispose();
    }
  });
});
