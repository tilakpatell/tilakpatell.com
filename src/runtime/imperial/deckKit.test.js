import { describe, expect, it } from 'vitest';
import { Scene } from 'three';
import { FACE, LAMP, PALETTE, createKit } from './deckKit';
import { dressed } from './deckSurface';

const kit = () => createKit({ scan: { isTexture: true }, floors: [0] });

describe('the decks’ kit', () => {
  it('keeps the bridge’s own paints and lamp colour, so a new room belongs beside it', () => {
    expect(PALETTE).toMatchObject({ black: 0x11151a, dark: 0x282e37, gun: 0x434951, light: 0x939aa4, trim: 0x747a85, paint: 0x69717c });
    expect(LAMP).toEqual([0.59, 0.8, 1]);
    expect(FACE).toEqual([2.2, 3.3, 5.1]);
  });
  it('dresses every metal it hands out with the scan: none is bare', () => {
    const k = kit();
    for (const [name, material] of Object.entries(k.m)) expect(dressed(material), name).toBeTruthy();
  });
  it('builds a desk, a seat and a rack of many parts each, one instanced mesh a material and shape', () => {
    const k = kit();
    k.desk(0, 0, 0, k.lit(1, 1, 1));
    const desk = k.count();
    expect(desk).toBeGreaterThan(60);
    k.seat(0, 0, 1);
    expect(k.count() - desk).toBeGreaterThanOrEqual(10);
    const before = k.count();
    k.rack(3, 0, 0, 1.5, 2.6);
    expect(k.count() - before).toBeGreaterThan(40);
    const scene = new Scene();
    const meshes = k.build(scene);
    expect(meshes.reduce((n, mesh) => n + mesh.count, 0)).toBe(k.count());
    expect(meshes.length).toBeLessThan(24);
    expect(scene.children.length).toBe(meshes.length);
  });
  it('puts a thing where its frame says: turned a quarter, a box ahead lands to the side', () => {
    const k = kit();
    k.frame(10, 0, 0, Math.PI / 2, () => k.box(k.m.gun, 0, 0, 2, 1, 1, 1));
    const [mesh] = k.build(new Scene());
    const e = mesh.instanceMatrix.array;
    expect(e[12]).toBeCloseTo(12);
    expect(e[14]).toBeCloseTo(0);
  });
});
