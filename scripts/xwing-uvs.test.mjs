import { describe, expect, it } from 'vitest';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { join } from 'node:path';
import sharp from 'sharp';
import { GENERATOR } from './lib/lighter-cuts.mjs';
import { faultsOf } from './skin-audit.mjs';
import { GLASS, METAL, PAINT, PATCH, RING, engineOf, factorsFor, patchMean, splitByUv, targets, weld } from './xwing-uvs.mjs';

describe('the X-wing’s surfaces given texture coordinates', () => {
  it('welds corners by place, whatever else differs', () => {
    const { weld: w, count } = weld(new Int16Array([0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0]));
    expect(Array.from(w)).toEqual([0, 1, 0, 1, 2]);
    expect(count).toBe(3);
  });

  it('splits a vertex only where its corners are given different coordinates, in the order first used', () => {
    // two faces share vertices 1 and 2; vertex 2 is on an island's edge (two coordinates), vertex 1 is not
    const index = [0, 1, 2, 2, 1, 3];
    const uv = [0, 0, 1, 0, 1, 1, 0.5, 0.5, 1, 0, 0, 1];
    const s = splitByUv(index, uv);
    expect(s.order).toEqual([0, 1, 2, 2, 3]);
    expect(Array.from(s.index)).toEqual([0, 1, 2, 3, 1, 4]);
    expect(s.uvs[2 * 3]).toBe(Math.round(0.5 * 65535));
  });

  it('names each engine as the wings are named: +x port, +y upper', () => {
    expect(engineOf(1.5, 0.48)).toBe('upper-port');
    expect(engineOf(1.5, -0.48)).toBe('lower-port');
    expect(engineOf(-1.5, 0.48)).toBe('upper-starboard');
    expect(engineOf(-1.5, -0.48)).toBe('lower-starboard');
  });

  it('keeps a paint over a patch: factors under 1, the hue kept where one would pass it', () => {
    const frame = factorsFor(PAINT.xwing_canopy_frame, [0.44, 0.51, 0.5], 0.6);
    frame.colour.forEach((f, k) => expect(f * [0.44, 0.51, 0.5][k]).toBeCloseTo(PAINT.xwing_canopy_frame.colour[k], 3));
    expect(frame.roughness * 0.6).toBeCloseTo(0.45, 3);
    // the nose's paint is lighter than the patch: scaled down together, it stays grey
    const nose = factorsFor(PAINT.xwing_nose, [0.44, 0.51, 0.5], 0.6);
    expect(Math.max(...nose.colour)).toBe(1);
    const drawn = nose.colour.map((f, k) => f * [0.44, 0.51, 0.5][k]);
    expect(Math.max(...drawn) - Math.min(...drawn)).toBeLessThan(1e-3);
  });

  it('takes a patch’s mean, sRGB decoded where asked', () => {
    const data = new Uint8Array([255, 255, 255, 0, 0, 0, 255, 255, 255, 0, 0, 0]);
    const img = { data, width: 2, height: 2, channels: 3 };
    expect(patchMean(img, [0, 0, 1, 1])[0]).toBeCloseTo(0.5);
    expect(patchMean(img, [0, 0, 0.5, 0.5], { linear: true })[0]).toBeCloseTo(1);
  });

  describe('the files', async () => {
    await MeshoptDecoder.ready;
    const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
    const hero = join(import.meta.dirname, '../public/models/galaxy/hero');
    const within = (prim, [u0, v0, u1, v1]) => {
      const uv = prim.getAttribute('TEXCOORD_0');
      const a = [0, 0];
      for (let i = 0; i < uv.getCount(); i++) {
        uv.getElement(i, a);
        if (a[0] < u0 - 1e-4 || a[0] > u1 + 1e-4 || a[1] < v0 - 1e-4 || a[1] > v1 + 1e-4) return false;
      }
      return true;
    };
    for (const file of ['xwing.glb', 'xwing.lo.glb']) {
      it(`${file}: every surface with a map has texture coordinates (none left to give), and the audit finds it unbound no more`, async () => {
        const doc = await io.read(join(hero, file));
        expect(targets(doc)).toEqual([]);
        for (const n of doc.getRoot().listNodes())
          for (const p of n.getMesh()?.listPrimitives() ?? []) {
            const m = p.getMaterial();
            if (m.getBaseColorTexture() || m.getNormalTexture() || m.getMetallicRoughnessTexture()) expect(p.getAttribute('TEXCOORD_0'), `${n.getName()} ${m.getName()}`).toBeTruthy();
          }
        const { readFileSync } = await import('node:fs');
        const bytes = readFileSync(join(hero, file));
        const json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
        expect(faultsOf(json, [], `models/galaxy/hero/${file}`)).not.toContain('unbound');
      });

      it(`${file}: the engines’ intakes on their patch, the nose and the frame on theirs, both with the fuselage’s maps and their paint kept`, async () => {
        const doc = await io.read(join(hero, file));
        const fus = doc.getRoot().listMaterials().find((m) => m.getName() === RING.material);
        let rings = 0;
        for (const n of doc.getRoot().listNodes())
          for (const p of n.getMesh()?.listPrimitives() ?? []) {
            const name = p.getMaterial().getName();
            if (n.getName().split('--').pop() === RING.node && name === RING.material) (rings++, expect(within(p, PATCH.engine), n.getName()).toBe(true));
            if (PAINT[name]) expect(within(p, PATCH.paint), `${n.getName()} ${name}`).toBe(true);
          }
        expect(rings).toBeGreaterThan(0);
        const { data, info } = await sharp(Buffer.from(fus.getMetallicRoughnessTexture().getImage())).raw().toBuffer({ resolveWithObject: true });
        const rough = patchMean({ data, width: info.width, height: info.height, channels: info.channels }, PATCH.paint)[1];
        for (const name of Object.keys(PAINT)) {
          const m = doc.getRoot().listMaterials().find((x) => x.getName() === name);
          expect(m.getBaseColorTexture(), name).toBe(fus.getBaseColorTexture());
          expect(m.getMetallicRoughnessTexture(), name).toBe(fus.getMetallicRoughnessTexture());
          expect(m.getOcclusionTexture(), name).toBe(fus.getOcclusionTexture());
          expect(m.getNormalTexture(), name).toBe(fus.getNormalTexture());
          expect(m.getMetallicFactor(), name).toBeLessThanOrEqual(METAL);
          expect(m.getRoughnessFactor() * rough, name).toBeCloseTo(PAINT[name].roughness, 2);
          for (const f of m.getBaseColorFactor()) expect(f).toBeLessThanOrEqual(1);
        }
      });

      it(`${file}: the glass dark and smooth, with the full cut’s clearcoat and index of refraction`, async () => {
        const doc = await io.read(join(hero, file));
        const g = doc.getRoot().listMaterials().find((m) => m.getName() === GLASS);
        expect(g.getRoughnessFactor()).toBeLessThanOrEqual(0.06);
        expect(g.getExtension('KHR_materials_clearcoat')).toBeTruthy();
        expect(g.getExtension('KHR_materials_ior')?.getIOR()).toBeCloseTo(1.376);
      });
    }

    it('xwing.lo.glb keeps scripts/lighter-cuts.mjs’s stamp, which the light cuts’ list is made from', async () => {
      const { readFileSync } = await import('node:fs');
      const bytes = readFileSync(join(hero, 'xwing.lo.glb'));
      expect(JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString()).asset.generator).toBe(GENERATOR);
    });
  });
});
