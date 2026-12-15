// node scripts/corridor-finish.mjs <original-venator-corridor.glb>
// The 2K source and cut selection are recorded in docs/assets/venator-corridor.md.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { rand } from './lib/platesBake.mjs';

const size = 4096;
const unit = (v) => Math.max(0, Math.min(1, v));

// Brush the sheet in the direction of rolling. Traffic leaves clusters of
// short drag marks in the deck wax. Wrap strokes across the repeating floor.
function grain(random, floor) {
  const marks = new Int8Array(size * size);
  for (let i = 0; i < 86000; i++) {
    const x = Math.floor(random() * size), y = Math.floor(random() * size);
    const run = 10 + random() * 142;
    const strength = (random() - 0.5) * 15;
    for (let j = 0; j < run; j++) {
      const k = floor ? y * size + (x + j) % size : ((y + j) % size) * size + x;
      marks[k] += strength * Math.sin(Math.PI * j / run);
    }
  }
  for (let i = 0; i < (floor ? 1600 : 650); i++) {
    const x = random() * size, y = random() * size;
    const angle = random() * Math.PI;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const length = (floor ? 95 : 45) * random() ** 2 + 8;
    const count = Math.ceil(random() * 5);
    for (let j = 0; j < count; j++) {
      const offset = random() * 15;
      const strength = 16 + random() * 32;
      for (let s = 0; s < length; s++) {
        if (random() < 0.26) continue;
        const u = (size + Math.round(x + s * dx - offset * dy)) % size;
        const v = (size + Math.round(y + s * dy + offset * dx)) % size;
        marks[v * size + u] = strength * (1 - s / length);
      }
    }
  }
  return marks;
}

async function finish(material) {
  const base = material.getBaseColorTexture();
  const floor = material.getName() === 'Venator_Floor';
  if (base.getSize()?.join('x') !== '2048x2048') throw new Error('Use the original 2K corridor kit.');
  const random = rand(material.getName());
  const marks = grain(random, floor);
  const original = sharp(base.getImage()).removeAlpha();
  const paint = await original.clone().resize(size, size).raw().toBuffer();
  const local = await original.blur(2).greyscale().raw().toBuffer();
  const data = await sharp(material.getMetallicRoughnessTexture().getImage()).raw().toBuffer();
  const lamp = material.getEmissiveTexture();
  const emission = lamp && await sharp(lamp.getImage()).greyscale().raw().toBuffer();
  const colour = new Uint8ClampedArray(paint.length);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    const j = (y >> 1) * (size >> 1) + (x >> 1);
    const tone = paint[3 * i + 1];
    // Preserve the seams and diffusers. Only exposed rims catch chipped
    // paint and the visible grain follows the original metal and polish.
    const face = unit((tone - 12) / 24) * (emission?.[j] ? 0 : 1);
    const edge = unit((tone - local[j] - 4) / 14);
    const polish = (255 - data[j * 3 + 1] + data[j * 3 + 2]) / 255;
    const chip = edge * (random() > 0.71 ? 32 : 2);
    const change = face * (chip + marks[i] * (0.4 + 0.72 * polish));
    for (let c = 0; c < 3; c++) colour[3 * i + c] = paint[3 * i + c] + change;
  }
  const image = await sharp(colour, { raw: { width: size, height: size, channels: 3 } })
    .webp({ quality: 84, effort: 5, smartSubsample: true }).toBuffer();
  base.setImage(image);
  console.log(material.getName(), image.length);
}

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const source = readFileSync(process.argv[2]);
if (createHash('sha256').update(source).digest('hex') !== 'b96272153489025447ff6734ff5f3d30a72b1766e0d66f29d02e6988c838c31f') {
  throw new Error('Expected the 5,657,436 byte corridor from 2026-12-14.');
}
const doc = await io.readBinary(source);
for (const material of doc.getRoot().listMaterials()) await finish(material);
doc.createExtension(EXTMeshoptCompression).setRequired(true)
  .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
const result = await io.writeBinary(doc);
writeFileSync('public/models/galaxy/kits/venator-corridor.glb', result);
console.log(result.length, 'bytes');
