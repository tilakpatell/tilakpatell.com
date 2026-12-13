import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SHAFT, createDeck, createLift } from './liftShaft';
import { LOOKS } from './insideScene';

const meshes = (root) => {
  const out = [];
  root.traverse((o) => o.isMesh && out.push(o));
  return out;
};
const yOf = (mesh, i) => new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().fromArray(mesh.instanceMatrix.array, i * 16)).y;

describe('the lift', () => {
  it('is five draws: the frame, the deck, the girders, the bands and the lamps', () => {
    const shaft = createLift(LOOKS.sw, { pad: { x: 3, z: -4 } });
    const names = meshes(shaft.lift).map((m) => m.name).sort();
    expect(names).toEqual(['lift-bands', 'lift-deck', 'lift-girders', 'lift-lamps', 'lift-shaft']);
    expect(shaft.lift.position.toArray()).toEqual([3, 0, -4]);
    shaft.dispose();
  });

  it('keeps its frame clear of the camera’s round, and runs the whole height so it reads the same at any depth', () => {
    const shaft = createLift(LOOKS.own);
    const frame = shaft.lift.getObjectByName('lift-shaft');
    frame.geometry.computeBoundingBox();
    const b = frame.geometry.boundingBox;
    expect(b.max.y - b.min.y).toBeCloseTo(SHAFT.tall);
    // (nothing of it inside the ring the lift's shot goes round, 10.5 m out)
    const pos = frame.geometry.attributes.position;
    let inner = Infinity;
    for (let i = 0; i < pos.count; i++) inner = Math.min(inner, Math.max(Math.abs(pos.getX(i)), Math.abs(pos.getZ(i))));
    expect(inner).toBeGreaterThan(10.5);
    shaft.dispose();
  });

  it('runs its girders and bands past the ship together, up going down and down going up', () => {
    const shaft = createLift(LOOKS.own);
    const girders = shaft.lift.getObjectByName('lift-girders');
    const bands = shaft.lift.getObjectByName('lift-bands');
    const g0 = yOf(girders, 0);
    const b0 = yOf(bands, 0);
    shaft.liftAt(0.1, null, 1);
    expect(yOf(girders, 0) - g0).toBeCloseTo(SHAFT.speed * 0.1);
    expect(yOf(bands, 0) - b0).toBeCloseTo(SHAFT.speed * 0.1);
    shaft.liftAt(0.1, null, -1);
    expect(yOf(girders, 0)).toBeCloseTo(g0);
    shaft.dispose();
  });

  it('stands its deck’s top at the floor, its rim under it', () => {
    const deck = createDeck(LOOKS.rm, { radius: 9.5, thick: 0.6 });
    deck.geometry.computeBoundingBox();
    expect(deck.geometry.boundingBox.max.y).toBeCloseTo(0);
    expect(deck.geometry.boundingBox.min.y).toBeCloseTo(-0.6);
    // (with no canvas, as under Node: the floor's steel, no paint)
    expect(deck.material.map).toBe(null);
    const flat = createDeck(LOOKS.rm, { radius: 9, thick: 0 });
    flat.geometry.computeBoundingBox();
    expect(flat.geometry.boundingBox.min.y).toBeCloseTo(0);
  });
});
