import { readFile } from 'node:fs/promises';
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { forgetFigures } from '../cast/figures';
import { createYou } from './you';

describe('the first-year on foot', () => {
  it('reverses the stride when backing up and turns the hips when strafing', async () => {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    loader.register((parser) => ({
      name: 'pose-only',
      beforeRoot() {
        for (const mesh of parser.json.meshes ?? [])
          for (const primitive of mesh.primitives) delete primitive.material;
      },
    }));
    // Read the production first-year and clips, omitting the embedded skin texture.
    const rt = { quality: { tier: 'low' }, assets: { async gltf(url) {
      const bytes = await readFile(`public${url}`);
      return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
    } } };
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 1.45, 0);
    const world = { floorAt: () => 0 };
    const people = [];
    const pose = async (vx, vz, yaw = 0) => {
      camera.rotation.set(0, yaw, 0);
      const you = createYou({ rt, scene: new THREE.Scene(), camera });
      people.push(you);
      await vi.waitFor(() => expect(you.group.getObjectByName('Hips')).toBeDefined());
      for (let frame = 0; frame < 18; frame++)
        you.frame(1 / 60, { feet: [vx * frame / 60, 0, vz * frame / 60], yaw, vx, vz, world })();
      return ['LeftUpLeg', 'Hips'].map((bone) => you.group.getObjectByName(bone).quaternion.clone().normalize());
    };
    try {
      const [forward] = await pose(0, -1);
      const [backward] = await pose(0, 1);
      const [, left] = await pose(-1, 0);
      const [, right] = await pose(1, 0);
      expect(forward.angleTo(backward)).toBeGreaterThan(0.05);
      expect(left.angleTo(right)).toBeGreaterThan(0.6);
      // A right sidestep after a quarter turn travels north.
      const [, turnedRight] = await pose(0, -1, Math.PI / 2);
      expect(right.angleTo(turnedRight)).toBeLessThan(0.001);
    } finally {
      people.forEach((you) => you.dispose());
      forgetFigures();
    }
  });
});
