import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { Quaternion } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { prepareStrides } from './castStride';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
async function cycle(asset, name) {
  const bytes = await readFile(`public/games/meshy/${asset}-${name}.glb`);
  const gltf = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  return gltf.animations[0];
}

const track = (clip, name) => clip.tracks.find((t) => t.name === name);
const turn = (t, i) => new Quaternion().fromArray(t.values, i * 4).normalize();

describe('the cast’s own walking and running cycles', () => {
  for (const asset of ['rick', 'morty', 'councilrick-a', 'evilmorty']) {
    it(`keeps ${asset} stepping through the seam and leaves the foot poses intact`, async () => {
      const clips = {};
      for (const name of ['walk', 'run']) {
        const original = await cycle(asset, name);
        clips[name] = original;
        prepareStrides(asset, clips);
        const clip = clips[name];
        expect(clip.duration).toBe(original.duration);
        const leg = track(clip, 'LeftLeg.quaternion');
        expect(leg.times[0]).toBe(0);
        expect(leg.times.at(-1)).toBeCloseTo(clip.duration);
        expect(turn(leg, 0).angleTo(turn(leg, 1))).toBeGreaterThan(0.001);
        for (const t of clip.tracks) {
          const source = track(original, t.name);
          if (/^(Spine02|Spine|neck)\.quaternion$/.test(t.name)) {
            expect(turn(t, 0).angleTo(turn(t, t.times.length - 1))).toBeLessThan(0.0001);
            const angles = Array.from(t.times, (_, i) => turn(t, i).angleTo(turn(source, i)));
            expect(Math.max(...angles)).toBeGreaterThan(0.02);
            expect(Math.max(...angles)).toBeLessThan(0.15);
          } else expect(t.values).toEqual(source.values);
        }
        prepareStrides(asset, clips);
        expect(clips[name]).toBe(clip);
      }
    });
  }

  it('leaves a seat, a missing clip and another figure borrowing a cycle alone', async () => {
    const walk = await cycle('rick', 'walk');
    const sit = await cycle('rick', 'sit');
    const clips = { walk, sit, run: null };
    prepareStrides('jerry', clips);
    expect(clips.walk).toBe(walk);
    prepareStrides('rick', clips);
    expect(clips.walk).not.toBe(walk);
    expect(walk.tracks[0].times[0]).toBeGreaterThan(0);
    expect(clips.sit).toBe(sit);
    expect(clips.run).toBeNull();
  });
});
