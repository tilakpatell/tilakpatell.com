// The nature kit as Hogwarts’ grounds use it: public/kit/hogwarts/, cut from
// public/kit/naturemega/ (Quaternius’s Stylized Nature MegaKit, CC0). The
// kit ships a family a file (giantpine.glb: five giant pines and their far
// cuts, 1.2 MB), and the grounds plant one giant pine, one birch, one oak:
// a first visit fetched 4.9 MB of the kit to draw sixteen of its 116 models.
// Here each family’s file is written again with only the models the
// grounds’ rows name (world/scatter.js’s ROWS and rules/shore.js’s), their
// far cuts beside them, and the index with only their rows. The kit itself
// is not touched: the galaxy’s surfaces, the Road and the Expanse read it
// as they did.
//
//   node scripts/hogwarts-kit.mjs            (writes public/kit/hogwarts/, prints what each file saves)
//   modelsIn(text) → the kit models a source file’s rows name (pure)
//   subsetOf(index, names) → the index with only those models (pure)

import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const FROM = join(ROOT, 'public', 'kit', 'naturemega');
export const TO = join(ROOT, 'public', 'kit', 'hogwarts');
// where the grounds’ rows are: every `model: 'Name'` in them is planted
export const ROWS_IN = ['src/components/hogwarts/world/scatter.js', 'src/components/hogwarts/rules/shore.js'];

export const modelsIn = (text) => [...new Set([...text.matchAll(/\bmodel:\s*'([A-Za-z0-9_]+)'/g)].map((m) => m[1]))].sort();

export function subsetOf(index, names) {
  const missing = names.filter((n) => !index.models?.[n]);
  if (missing.length) throw new Error(`the kit has no ${missing.join(', ')}`);
  return { ...index, pack: 'hogwarts', models: Object.fromEntries(names.map((n) => [n, index.models[n]])) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { NodeIO } = await import('@gltf-transform/core');
  const { ALL_EXTENSIONS } = await import('@gltf-transform/extensions');
  const { prune } = await import('@gltf-transform/functions');
  const { MeshoptDecoder, MeshoptEncoder } = await import('meshoptimizer');
  await MeshoptDecoder.ready;
  await MeshoptEncoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  const names = modelsIn(ROWS_IN.map((f) => readFileSync(join(ROOT, f), 'utf8')).join('\n'));
  const index = subsetOf(JSON.parse(readFileSync(join(FROM, 'index.json'), 'utf8')), names);
  mkdirSync(TO, { recursive: true });
  let before = 0;
  let after = 0;
  for (const file of [...new Set(names.map((n) => index.models[n].file))].sort()) {
    const keep = new Set(names.filter((n) => index.models[n].file === file));
    const doc = await io.read(join(FROM, file));
    // (a model is a node of its name, its far cut `<name>.lod1`; whatever else the family holds goes)
    for (const node of doc.getRoot().listNodes()) {
      if (!node.getMesh()) continue;
      if (!keep.has(node.getName().replace(/\.lod1$/, ''))) node.dispose();
    }
    await doc.transform(prune());
    await io.write(join(TO, file), doc);
    const [a, b] = [statSync(join(FROM, file)).size, statSync(join(TO, file)).size];
    before += a;
    after += b;
    console.log(`${file.padEnd(16)} ${String(Math.round(a / 1024)).padStart(5)} KB → ${String(Math.round(b / 1024)).padStart(5)} KB  (${[...keep].join(', ')})`);
  }
  writeFileSync(join(TO, 'index.json'), `${JSON.stringify(index, null, 1)}\n`);
  console.log(`${names.length} models: ${Math.round(before / 1024)} KB → ${Math.round(after / 1024)} KB`);
}
