// lay.mjs <old.glb> <retex.glb> <out.glb> [colourPx] [otherPx]: the re-texture's maps on the old rigged body (same UVs), webp
import fs from 'node:fs';
import { io } from '/home/user/tilakpatell.com/scripts/gen3d/web.mjs';
import { textureCompress, meshopt, dedup, prune } from '/home/user/tilakpatell.com/node_modules/@gltf-transform/functions/dist/index.js';

import { createRequire } from 'node:module'; const sharp = createRequire('/home/user/tilakpatell.com/')('sharp');
const [oldF, newF, outF, cpx = '4096', opx = '2048', keepColour] = process.argv.slice(2);
const nio = await io();
const a = await nio.read(oldF), b = await nio.read(newF);
const bm = b.getRoot().listMaterials()[0];
const grab = (t) => ({ img: t.getImage(), mime: t.getMimeType() });
const src = { color: grab(bm.getBaseColorTexture()), mr: grab(bm.getMetallicRoughnessTexture()), normal: grab(bm.getNormalTexture()) };
const mk = (doc, name, s) => doc.createTexture(name).setImage(s.img).setMimeType(s.mime);
for (const m of a.getRoot().listMaterials()) {
  if (!keepColour) m.setBaseColorTexture(mk(a, 'color', src.color)).setBaseColorFactor([1, 1, 1, 1]);
  m.setMetallicRoughnessTexture(mk(a, 'mr', src.mr)).setMetallicFactor(1).setRoughnessFactor(1);
  m.setNormalTexture(mk(a, 'normal', src.normal)).setNormalScale(1);
}
await a.transform(prune(), dedup(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /baseColor/, resize: [+cpx, +cpx], quality: 88 }),
  textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /normal|metallicRoughness/, resize: [+opx, +opx], quality: 90 }));
fs.writeFileSync(outF, await nio.writeBinary(a));
console.log(outF, (fs.statSync(outF).size / 1e6).toFixed(1), 'MB');
