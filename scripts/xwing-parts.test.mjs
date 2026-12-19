import { describe, expect, it } from 'vitest';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { join } from 'node:path';
import { INNER } from '../src/lib/flight/foilSplit.js';
import { PARTS, facesByPart, parentOf, partOf } from './xwing-parts.mjs';

const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const hull = { node: 'Fuselage', material: 'xwing_fuselage' };
const wing = { node: 'S_045FoilStarboardTop', material: 'xwing_wings' };

describe('the X-wing cut into its parts', () => {
  it('gives a wing’s piece to its gun out past the tip, to its engine round the engine’s axis, else to the wing', () => {
    expect(partOf([5.02, 0.37, -2.28, 5.28, 0.63, 2.21], 0, wing)).toBe('gun-upper-port');
    expect(partOf([1.22, -1.05, 4.08, 1.77, -0.49, 5.99], 1, wing)).toBe('engine-lower-port');
    expect(partOf([-1.77, 0.49, 4.08, -1.22, 1.05, 5.99], 2, wing)).toBe('engine-upper-starboard');
    // (the plate, root to tip, and the pylon under the can)
    expect(partOf([-5.34, -0.44, 2.57, -0.97, 0, 4.93], 3, wing)).toBe('foil-lower-starboard');
    expect(partOf([1.08, 0.03, 2.61, 1.91, 0.42, 4.61], 0, wing)).toBe('foil-upper-port');
    expect(partOf([0.05, 0.01, 2.56, 0.97, 0.43, 4.69], INNER, wing)).toBe('foil-upper-port-inner');
  });

  it('gives the hull’s pieces to the cockpit by its nodes and materials, to the droid in its socket, else to the body', () => {
    expect(partOf([-0.2, 0.5, -1, 0.2, 0.9, 0], -1, { node: 'ForwardCanopy', material: 'xwing_fittings' })).toBe('cockpit');
    expect(partOf([-0.2, 0.2, -1, 0.2, 0.9, 0.7], -1, { node: 'Fuselage', material: 'xwing_cockpit_steel' })).toBe('cockpit');
    expect(partOf([-0.4, 0.86, 1.18, 0.4, 1.05, 1.39], -1, hull)).toBe('droid');
    expect(partOf([-0.5, -1, -6, 0.5, 1, 6], -1, hull)).toBe('body');
  });

  it('hangs each wing’s engine, gun and inner half under the wing, and the rest at the top', () => {
    expect(parentOf('engine-upper-port')).toBe('foil-upper-port');
    expect(parentOf('gun-lower-starboard')).toBe('foil-lower-starboard');
    expect(parentOf('foil-lower-port-inner')).toBe('foil-lower-port');
    for (const p of ['body', 'cockpit', 'droid', 'foil-upper-starboard']) expect(parentOf(p)).toBeNull();
  });

  it('moves a piece whole: two faces that share a corner’s place go to one part, even across a seam’s doubled corner', () => {
    // a can's face round the engine's axis, joined by a doubled corner to a long plate out to the tip
    const pos = new Float32Array([1.4, 0.7, 5, 1.6, 0.7, 5, 1.5, 0.9, 5, 1.6, 0.7, 5, 5.3, 0.2, 4, 1.5, 0.1, 3]);
    const parts = facesByPart(pos, new Uint32Array([0, 1, 2, 3, 4, 5]), I, wing);
    expect(Object.keys(parts)).toEqual(['foil-upper-port']);
    expect(parts['foil-upper-port']).toEqual([0, 1]);
  });

  describe('the files', async () => {
    await MeshoptDecoder.ready;
    const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
    const hero = join(import.meta.dirname, '../public/models/galaxy/hero');
    for (const file of ['xwing.glb', 'xwing.lo.glb']) {
      it(`${file}: one node a part, named as shipParts.js names them, each wing carrying its engine, gun and inner half, at the file’s own origin`, async () => {
        const doc = await io.read(join(hero, file));
        const scene = doc.getRoot().listScenes()[0];
        const named = new Map(doc.getRoot().listNodes().filter((n) => !n.getName().includes('--')).map((n) => [n.getName(), n]));
        expect([...named.keys()].sort()).toEqual([...PARTS].sort());
        for (const part of PARTS) {
          const n = named.get(part);
          expect(n.getMatrix(), part).toEqual(I);
          const up = parentOf(part);
          expect(up ? n.getParentNode()?.getName() : scene.listChildren().includes(n), part).toBe(up ?? true);
        }
      });

      it(`${file}: no piece cut in two: within each of the file’s meshes, no corner’s place in two parts`, async () => {
        const doc = await io.read(join(hero, file));
        const owner = new Map();
        for (const n of doc.getRoot().listNodes()) {
          const m = n.getMesh();
          if (!m) continue;
          const [part, own] = n.getName().split('--');
          for (const p of m.listPrimitives()) {
            const P = p.getAttribute('POSITION');
            const v = [0, 0, 0];
            for (let i = 0; i < P.getCount(); i++) {
              P.getElement(i, v);
              const key = `${own}|${p.getMaterial().getName()}|${v.map((c) => Math.round(c * 1e4)).join(',')}`;
              const was = owner.get(key);
              if (was && was !== part) throw new Error(`${key} is in ${was} and ${part}`);
              owner.set(key, part);
            }
          }
        }
        expect(owner.size).toBeGreaterThan(0);
      });
    }
  });
});
