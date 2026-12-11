import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { MODELS, appendAO, checkFile } from './bake-ao.mjs';

const FILE = 'public/models/universe/tie-interceptor.glb';
// the file unbaked, as it is; null once it's baked
const original = () => {
  const now = new Uint8Array(fs.readFileSync(FILE));
  const json = JSON.parse(new TextDecoder().decode(now.subarray(20, 20 + new DataView(now.buffer).getUint32(12, true))));
  if (!json.meshes.some((m) => m.primitives.some((p) => p.attributes._AO != null))) return now;
  return null;
};

describe('appendAO', () => {
  it('adds an _AO a primitive, readable as it was written, and leaves the binary as it was before it', async () => {
    await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
    const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
    // (a model unbaked: one baked has its _AO dropped by reading it into a fresh document and out again)
    let bytes = original();
    if (!bytes) {
      const doc = await io.read(FILE);
      for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) p.setAttribute('_AO', null);
      bytes = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder }).writeBinary(doc);
    }
    const doc = await io.readBinary(bytes);
    const prims = doc.getRoot().listMeshes().flatMap((m, mesh) => m.listPrimitives().map((p, primitive) => ({ mesh, primitive, n: p.getAttribute('POSITION').getCount() })));
    const entries = prims.map((p) => ({ mesh: p.mesh, primitive: p.primitive, occlusion: Float32Array.from({ length: p.n }, (_, i) => (i % 5) / 4) }));
    const out = appendAO(bytes, { entries, mean: 0.8123456 });
    const back = await io.readBinary(out);
    back.getRoot().listMeshes().forEach((m, mesh) =>
      m.listPrimitives().forEach((p, primitive) => {
        const a = p.getAttribute('_AO');
        const e = entries.find((x) => x.mesh === mesh && x.primitive === primitive);
        const v = [];
        for (let i = 0; i < a.getCount(); i += 7) expect(a.getElement(i, v)[0]).toBeCloseTo(e.occlusion[i], 2);
        expect(p.getExtras().aoMean).toBe(0.8123);
      }),
    );
    // (what was in the binary chunk is still there, byte for byte, ahead of what's added)
    const binAt = (b) => 20 + new DataView(b.buffer, b.byteOffset).getUint32(12, true) + 8;
    const oldBin = bytes.subarray(binAt(bytes));
    expect(Buffer.compare(Buffer.from(out.subarray(binAt(out), binAt(out) + oldBin.length)), Buffer.from(oldBin))).toBe(0);
    expect(() => appendAO(out, { entries, mean: 0.8 })).toThrow(/already baked/);
  });
});

describe('the map’s models', () => {
  // (the small ones here, to stay under a second; `node scripts/bake-ao.mjs --check` reads them all)
  it('are baked', async () => {
    for (const f of MODELS.filter((m) => /tie-interceptor|xwing-traffic|cr90/.test(m))) expect(await checkFile(f)).toBe(true);
  });
});
