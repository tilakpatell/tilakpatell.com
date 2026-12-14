// Called by astra-assets.mjs. Decode the shipped scene, including meshopt
// transforms, so a bad quantisation or LOD export cannot enlarge the solid.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';

export async function checkWoodland() {
  const root = new URL('../public/astra/woodland/', import.meta.url);
  const files = (await readdir(root)).sort();
  const binary = files.filter(n => !n.endsWith('.txt'));
  assert.equal(binary.filter(n => n.endsWith('.glb')).length, 34);
  assert.match(await readFile(new URL('EZ-Tree-LICENSE.txt', root), 'utf8'), /Copyright \(c\) 2024 Daniel Greenheck/);
  const hash = createHash('sha256');
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  let bytes = 0, maxNear = 0, maxMid = 0;
  for (const name of binary) {
    const data = await readFile(new URL(name, root));
    bytes += data.length;
    hash.update(name).update(data);
    if (name.endsWith('.webp')) {
      const { info } = await sharp(data, { failOn: 'warning' }).raw().toBuffer({ resolveWithObject: true });
      const bark = name.startsWith('bark');
      assert.equal(info.width, bark ? 4096 : 1024);
      assert.equal(info.width, info.height);
      assert.equal(info.channels, bark ? 3 : 4);
      continue;
    }
    const scene = await io.readBinary(data);
    const levels = { near: 0, mid: 0 };
    let radius = 0, height = 0;
    for (const node of scene.getRoot().listNodes()) {
      const [level, part] = node.getName().split('_');
      assert.ok(Object.hasOwn(levels, level) && ['bark','ash','oak','pine','moss','cover'].includes(part), name);
      const mat = node.getWorldMatrix(), p = [0,0,0];
      for (const primitive of node.getMesh().listPrimitives()) {
        const pos = primitive.getAttribute('POSITION');
        for (const key of ['NORMAL','TEXCOORD_0','COLOR_0']) assert.equal(primitive.getAttribute(key).getCount(), pos.getCount(), name);
        levels[level] += primitive.getIndices().getCount() / 3;
        for (let i = 0; i < pos.getCount(); i++) {
          const [x,y,z] = pos.getElement(i,p);
          const coordinate = j => mat[j]*x + mat[j+4]*y + mat[j+8]*z + mat[j+12];
          radius = Math.max(radius, Math.hypot(coordinate(0), coordinate(2)));
          height = Math.max(height, coordinate(1));
        }
      }
    }
    assert.ok(Math.abs(radius-1) < .001 && Math.abs(height-1) < .001, name + ' lost its normalised footprint');
    assert.ok(levels.mid > 0 && levels.mid < levels.near, name + ' lost its simpler LOD');
    maxNear = Math.max(maxNear, levels.near);
    maxMid = Math.max(maxMid, levels.mid);
  }
  assert.equal(hash.digest('hex'), '0c99f9a060f8a0a43d5d83ed6381df869f091a807f2ae76caad39b2c1b43c977');
  console.log('Verified 18 Astra trees, 16 ground plants and five maps,', bytes, 'bytes, peak triangles near/mid', maxNear, maxMid);
}
