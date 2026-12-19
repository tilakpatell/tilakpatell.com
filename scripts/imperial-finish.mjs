// Bake the Imperial fleet’s exterior materials from the original GLBs.
// node scripts/imperial-finish.mjs <source-folder> [star-destroyer|tie-striker|tie-advanced|tie-fighter]
// The source folder holds the unmodified masters. See docs/assets/imperial-fleet.md
// for the source revision and the separate command for making the lighter cuts.
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { statSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { panelLayout, plateFields, rand } from './lib/platesBake.mjs';

const dir = 'public/models/imperial';
const n = 4096;
const bytes = (width) => new Uint8ClampedArray(width * width * 3);
const unit = (v) => Math.min(1, Math.max(0, v));

async function webp(pixels, width, quality, target = width) {
  return sharp(pixels, { raw: { width, height: width, channels: 3 } })
    .resize(target, target)
    .webp({ quality, effort: 5, smartSubsample: true }).toBuffer();
}

async function bind(doc, m, normal, arm, size, target = size) {
  const texture = (t, name, data) => (t ?? doc.createTexture()).setMimeType('image/webp').setImage(data).setName(name);
  const label = m.getName();
  const relief = texture(m.getNormalTexture(), label + ' relief', await webp(normal, size, 79, target));
  const finish = texture(m.getMetallicRoughnessTexture(), label + ' occlusion, roughness and metal', await webp(arm, size, 73, target));
  m.setNormalTexture(relief).setMetallicRoughnessTexture(finish).setOcclusionTexture(finish).setRoughnessFactor(1).setMetallicFactor(1);
}

// The master has separately painted armour, engine bells and service galleries.
// Measure the local recess of each joint against the surrounding plate so that
// two panels with different paint do not get different depths. Bake rivets and
// vents from the native 8K artwork and the galleries from their own machinery.
async function alloy(doc, m, gallery) {
  const size = gallery ? 1024 : n;
  const image = sharp(m.getBaseColorTexture().getImage()).resize(size, size).greyscale();
  const relief = await image.clone().raw().toBuffer();
  const surface = await image.blur(gallery ? 2 : 5).raw().toBuffer();
  const height = new Float32Array(size * size);
  const normal = bytes(size), arm = bytes(size);
  for (let i = 0; i < height.length; i++) {
    const v = relief[i];
    const depth = unit((surface[i] - v - 13) / (gallery ? 95 : 65));
    const exposed = unit((v - surface[i] - 18) / 36);
    height[i] = 0.36 * exposed - (gallery ? 0.62 : 1.27) * depth;
    // Dull paint and satin bare edges above a darker, rougher gasket.
    arm[i * 3] = 255 - 88 * depth;
    arm[i * 3 + 1] = (gallery ? 159 : 181) + 42 * depth - 50 * exposed - 0.19 * (v - 185);
    arm[i * 3 + 2] = (gallery ? 90 : 46) + 74 * exposed - 29 * depth;
  }
  // Central differences wrap across tiles. The glTF UV origin is at the top.
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    const nx = height[y * size + (x + size - 1) % size] - height[y * size + (x + 1) % size];
    const ny = height[(i + size * size - size) % height.length] - height[(i + size) % height.length];
    const k = 127.5 / Math.sqrt(4 + nx * nx + ny * ny);
    normal[i * 3] = 127.5 + nx * k;
    normal[i * 3 + 1] = 127.5 + ny * k;
    normal[i * 3 + 2] = 127.5 + 2 * k;
  }
  await bind(doc, m, normal, arm, size);
}

async function destroyer(doc) {
  const get = (name) => doc.getRoot().listMaterials().find((m) => m.getName() === name);
  const hull = get('Painted alloy');
  await alloy(doc, hull, false);
  await alloy(doc, get('Service galleries'), true);
  // Casings share the hull's plating UVs. Give them a darker steel finish
  // without duplicating any texture.
  get('Drive casings').setNormalTexture(hull.getNormalTexture()).setNormalScale(0.68)
    .setOcclusionTexture(hull.getOcclusionTexture()).setMetallicRoughnessTexture(hull.getMetallicRoughnessTexture())
    .setRoughnessFactor(0.8).setMetallicFactor(1);
}

// The striker has a tint at every vertex and tiles the same metre-wide sheet.
// Replace both 512 px images outright. Cut its inspection covers, louvres and
// rivets in relief and nick the enamel at the raised ends of the fittings.
function panels() {
  const seed = 'striker inspection panels';
  const fields = plateFields({
    n, panels: panelLayout({ n, seed, min: 768 }), seed,
    worn: 0.28, tone: 0.035, hatches: 0.25, rivets: 0.55, louvres: 0.15,
  });
  const colour = bytes(n), normal = bytes(n), arm = bytes(n);
  const random = rand(seed);
  for (let i = 0; i < n * n; i++) {
    const k = 3 * i;
    const chip = fields.height[i] > 0.125 && random() < 0.76;
    const worn = chip ? 0.48 : 1;
    const value = fields.colour[k] * worn * 254;
    colour[k] = value;
    colour[k + 1] = value;
    colour[k + 2] = value * 0.994;
    normal[k] = 127.5 * (1 + fields.normal[k]);
    normal[k + 1] = 127.5 * (1 - fields.normal[k + 1]);
    normal[k + 2] = 127.5 * (1 + fields.normal[k + 2]);
    arm[k] = fields.ao[i] * 255;
    arm[k + 1] = chip ? 95 : 70 + 160 * fields.rough[i];
    arm[k + 2] = chip ? 196 : 44 * fields.metal[i];
  }
  return { colour, normal, arm };
}

// Ribs run along the wing's long axis. Each covers a bank of eight parallel
// collector tracks, broken by slim transverse conductors. The same profile
// that separates the strips in the paint catches glancing highlights.
function collectors() {
  const colour = bytes(n), normal = bytes(n), arm = bytes(n);
  for (let y = 0; y < n; y++) {
    const edge = Math.min(y % 256, 255 - y % 256);
    const rib = unit((18 - edge) / 9);
    const groove = unit((6 - Math.min(y % 32, 31 - y % 32)) / 4);
    const slope = edge >= 9 && edge < 18 ? 0.59 : edge >= 18 && groove > 0 ? 0.12 : 0;
    const ny = slope * ((y & 16) ? -1 : 1);
    for (let x = 0; x < n; x++) {
      const k = (y * n + x) * 3;
      const contact = Math.min(x % 1024, 1023 - x % 1024) < 8 ? (1 - rib) : 0;
      const value = 25 - 15 * rib - 9 * groove + 16 * contact;
      colour[k] = value;
      colour[k + 1] = value + 3;
      colour[k + 2] = value + 8;
      normal[k] = 128;
      normal[k + 1] = 127.5 * (1 + ny);
      normal[k + 2] = 127.5 * (1 + Math.sqrt(1 - ny * ny));
      arm[k] = 255 - 110 * rib;
      arm[k + 1] = 138 + 34 * groove - 32 * contact;
      arm[k + 2] = 63 + 125 * contact;
    }
  }
  return { colour, normal, arm };
}

async function striker(doc) {
  for (const m of doc.getRoot().listMaterials()) {
    const tex = m.getBaseColorTexture();
    if (!tex) continue;
    const { colour, normal, arm } = m.getName() === 'solar' ? collectors() : panels();
    tex.setImage(await webp(colour, n, 91));
    await bind(doc, m, normal, arm, n, 2048);
  }
}

// The fighter and Advanced already have individual UV islands for the
// windows, landing panels, struts and solar collectors. Find the open edges
// of each island in the original geometry, excluding tessellation diagonals.
// Work on the 4K texel grid throughout. The edge distance controls enamel
// wear, and a falloff on the bare side of each chip keeps the marks legible.
function enamelEdges(doc, material) {
  const edges = new Uint8Array(n * n);
  for (const mesh of doc.getRoot().listMeshes()) for (const primitive of mesh.listPrimitives()) {
    if (primitive.getMaterial() !== material) continue;
    const uv = primitive.getAttribute('TEXCOORD_0');
    const indices = primitive.getIndices().getArray();
    const count = uv.getCount();
    // The fighter cockpit is split for a second UV set. Weld those
    // duplicate indices for this mask only, or a smooth panel gets a grid
    // of false seams where just the normal texture changes islands.
    const ids = new Map();
    const chart = primitive.getAttribute('TEXCOORD_1') && Uint32Array.from({ length: count }, (_, i) => {
      const [u, v] = uv.getElement(i, []);
      const key = Math.round(u * 65535) * 65536 + Math.round(v * 65535);
      if (!ids.has(key)) ids.set(key, i);
      return ids.get(key);
    });
    const corner = (i) => chart ? chart[indices[i]] : indices[i];
    const boundary = new Set();
    for (let i = 0; i < indices.length; i++) {
      const a = corner(i), b = corner(i % 3 === 2 ? i - 2 : i + 1);
      const key = Math.min(a, b) * count + Math.max(a, b);
      if (!boundary.delete(key)) boundary.add(key);
    }
    for (const key of boundary) {
      const [u, v] = uv.getElement(Math.floor(key / count), []);
      const [s, t] = uv.getElement(key % count, []);
      const samples = Math.ceil(n * Math.hypot(s - u, t - v));
      if (samples < 4) continue;
      for (let step = 0; step <= samples; step++) {
        const x = Math.floor(n * (u + (s - u) * step / samples));
        const y = Math.floor(n * (v + (t - v) * step / samples));
        for (let j = Math.max(0, y - 3); j <= Math.min(n - 1, y + 3); j++) {
          for (let i = Math.max(0, x - 3); i <= Math.min(n - 1, x + 3); i++) {
            const d = (x - i) ** 2 + (y - j) ** 2;
            const k = j * n + i;
            edges[k] = Math.max(edges[k], 12 - d);
          }
        }
      }
    }
  }
  return edges;
}

// Worn paint on an island has groups of fine parallel scuffs, randomly
// interrupted along their length. A single mark is one texel across.
function scratches(random) {
  const lines = new Int8Array(n * n);
  for (let group = 0; group < 3200; group++) {
    const x = random() * n, y = random() * n;
    const angle = random() * Math.PI;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const count = 1 + random() * 3;
    for (let j = 0; j < count; j++) {
      const offset = random() * 18, length = random() ** 2 * 74 + 3;
      const dark = random() < 0.56;
      for (let k = 0; k < length; k++) {
        const i = Math.round(x + dx * k - dy * offset);
        const row = Math.round(y + dy * k + dx * offset);
        if (i < 0 || row < 0 || i >= n || row >= n || random() < 0.2) continue;
        lines[row * n + i] = (dark ? -1 : 1) * (1 - k / length) * (14 + 38 * random());
      }
    }
  }
  return lines;
}

// Preserve the artists' markings and material boundaries. Their lower
// frequency colour and cavity maps supply the paint scheme beneath the
// new 4K enamel, bare edges, score marks and thin collector conductors.
// Keep the authors' 2K normal, metal, occlusion and lamp data intact.
export async function fighter(doc, quality = 84) {
  for (const [index, m] of doc.getRoot().listMaterials().entries()) {
    const paint = m.getBaseColorTexture();
    if (!paint) continue;
    if ([paint, m.getOcclusionTexture()].some((t) => !t || t.getSize()?.join('x') !== '2048x2048')) {
      throw new Error('Expected original 2048 px colour and occlusion maps on ' + m.getName());
    }
    const edges = enamelEdges(doc, m);
    const random = rand(m.getName() + index);
    const lines = scratches(random);
    const colour = bytes(n);
    const old = await sharp(paint.getImage()).removeAlpha().raw().toBuffer();
    const ao = await sharp(m.getOcclusionTexture().getImage()).removeAlpha().raw().toBuffer();
    const solar = m.getName() === 'solar' || /wingpanels/i.test(m.getName());
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x;
      const sample = 3 * ((y >> 1) * (n >> 1) + (x >> 1));
      const light = old[sample + 1];
      const cell = solar ? unit((126 - light) / 57) : 0;
      const paintMask = (1 - cell) * unit(light / 90);
      // Wear breaks into patches along a rim. Leave sheltered stretches intact.
      const worn = edges[i] && Math.sin(x * 0.069 + y * 0.083) + Math.cos(x * 0.22 - y * 0.12) > 0.68;
      const wear = edges[i] / 12 * (worn ? 14 + random() * 36 : 3);
      const scuff = lines[i] + wear - 8 * (1 - ao[sample] / 255);
      const rib = (y % 18 === 0 ? 15 : 0) - (y % 18 === 1 ? 8 : 0);
      for (let c = 0; c < 3; c++) {
        const base = old[sample + c];
        const enamel = base + paintMask * (scuff + (c - 1) * 4);
        const graphite = base * 0.78 + 4 + c * 2 + rib + lines[i] * 0.17;
        colour[i * 3 + c] = enamel * (1 - cell) + graphite * cell;
      }
    }
    paint.setName(m.getName() + ' enamel').setImage(await webp(colour, n, quality));
  }
}

const recipes = { 'star-destroyer': destroyer, 'tie-striker': striker, 'tie-advanced': fighter, 'tie-fighter': fighter };
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [src, only] = process.argv.slice(2);
  if (!src || (only && !Object.hasOwn(recipes, only))) throw new Error('Expected source-folder and an optional hull name');
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  for (const [name, bake] of Object.entries(recipes)) {
    if (only && only !== name) continue;
    const filename = name + '.glb';
    const doc = await io.read(join(src, filename));
    await bake(doc);
    doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
    await io.write(join(dir, filename), doc);
    console.log(name, statSync(join(dir, filename)).size, 'bytes', doc.getRoot().listTextures().map((t) => t.getImage().length));
  }
}
