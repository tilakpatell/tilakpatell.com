import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, ShaderLib } from 'three';
import { bakeHull, hullGeometry, hullSignature } from '../../../scripts/destroyer-ao.mjs';
import { applyDestroyerAO } from './destroyerAO';
import { liftFor } from './light/aoBake';
import { teachFinish } from './light/finish';

const file = new URL('./destroyerAO.bin', import.meta.url);
const bake = () => readFileSync(file);

describe('the Imperial II’s baked occlusion', () => {
  it('distinguishes a part in a recess from another copy in the open', async () => {
    const root = new Group();
    const roof = new Mesh(new PlaneGeometry(50, 50), new MeshStandardMaterial({ name: 'Painted alloy' }));
    roof.name = 'Hull';
    roof.rotation.x = Math.PI;
    roof.position.z = 3;
    const parts = new InstancedMesh(new PlaneGeometry(), new MeshStandardMaterial(), 2);
    parts.name = 'panels';
    parts.setMatrixAt(0, new Matrix4());
    parts.setMatrixAt(1, new Matrix4().makeTranslation(200, 0, 0));
    root.add(roof, parts);
    root.updateMatrixWorld(true);
    await applyDestroyerAO(root, () => bakeHull(root));
    const ao = parts.geometry.attributes._ao;
    expect(ao.getX(0)).toBeGreaterThan(0.9);
    expect(ao.getX(1)).toBe(0);
  });

  it('never fetches the bake for an unrelated model and leaves the ship flyable on a failed download', async () => {
    const load = vi.fn().mockRejectedValue(new Error('offline'));
    const other = new Group();
    expect(await applyDestroyerAO(other, load)).toBe(other);
    expect(load).not.toHaveBeenCalled();
    const ship = await hullGeometry();
    expect(await applyDestroyerAO(ship, load)).toBe(ship);
    expect(load).toHaveBeenCalledOnce();
    expect(ship.getObjectByName('Hull').geometry.attributes._ao).toBeUndefined();
  });

  it.each(['', '.lo'])('lights the actual %s mesh in the vertex and instance order of the bake', async (cut) => {
    const ship = await hullGeometry(cut);
    const data = bake();
    const { signature } = JSON.parse(data.subarray(0, data.indexOf(10)).toString());
    expect(hullSignature(ship)).toBe(signature);
    const load = vi.fn().mockResolvedValue(data);
    const hull = ship.getObjectByName('Hull');
    const paint = hull.geometry.attributes.color;
    const machinery = ship.getObjectByName('box').instanceColor;
    await applyDestroyerAO(ship, load);
    const baked = hull.geometry.attributes._ao;
    await applyDestroyerAO(ship, load);
    expect(load).toHaveBeenCalledOnce();
    expect(hull.geometry.attributes._ao).toBe(baked);
    expect(hull.geometry.attributes.color).toBe(paint);
    expect(ship.getObjectByName('box').instanceColor).toBe(machinery);
    const receivers = ['Reactor_and_bells', 'Hull', 'cast', 'tube', 'box', 'cyl'];
    for (const mesh of ship.children) {
      const { geometry, material } = mesh;
      const ao = geometry.attributes._ao;
      if (!receivers.includes(mesh.name)) {
        expect(ao, mesh.name).toBeUndefined();
        continue;
      }
      expect(ao.normalized).toBe(true);
      expect(Boolean(ao.isInstancedBufferAttribute)).toBe(Boolean(mesh.isInstancedMesh));
      expect(ao.count).toBe(mesh.isInstancedMesh ? mesh.count : geometry.attributes.position.count);
      expect(ao.array.some((v) => v > 80), mesh.name).toBe(true);
      expect(ao.array.some((v) => v < 150), mesh.name).toBe(true);
      expect(geometry.userData.aoMean).toBeGreaterThan(0);
      expect(geometry.userData.aoMean).toBeLessThan(1);
      teachFinish(material, { ao: true, lift: liftFor(geometry.userData.aoMean) });
      const shader = { ...ShaderLib.standard, uniforms: {} };
      material.onBeforeCompile(shader);
      expect(material.defines).toHaveProperty('SL_AO');
      expect(shader.vertexShader).toContain('1.0 - _ao.x');
      expect(shader.fragmentShader).toContain('slMultiBounce( material.diffuseColor, slO )');
    }
    expect(baked.array.some((v) => v === 0)).toBe(true);
    expect(baked.array.some((v) => v > 200)).toBe(true);
  });

  it('keeps the signature of the model it was baked for on the plating, for the light baked on its second UVs', async () => {
    const ship = await hullGeometry();
    const data = bake();
    const { signature } = JSON.parse(data.subarray(0, data.indexOf(10)).toString());
    await applyDestroyerAO(ship, () => data);
    expect(ship.getObjectByName('Hull').geometry.userData.aoSignature).toBe(signature);
    expect(ship.getObjectByName('box').geometry.userData.aoSignature).toBeUndefined();
  });

  it('refuses a truncated bake or a different mesh without applying any partial shadows', async () => {
    const ship = await hullGeometry();
    await applyDestroyerAO(ship, () => bake().subarray(0, -1));
    expect(ship.children.some((m) => m.geometry.attributes._ao)).toBe(false);
    ship.getObjectByName('cyl').count--;
    await applyDestroyerAO(ship, bake);
    expect(ship.children.some((m) => m.geometry.attributes._ao)).toBe(false);
  });
});
