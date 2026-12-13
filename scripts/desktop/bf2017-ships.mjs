// Lane W's `ships` job: the flown ships' maps cut again at 2,048 from the
// export's masters, where the GLB the site serves holds a smaller copy. The
// Falcon’s three maps are 1,024 (its colour and normal as WebP, its details
// as KTX2), drawn a hand’s width from the chase camera; the RV’s one map is
// already 2,048, and the X-wing’s GLB is served from the bucket, not the
// repository, so a fresh checkout has none to cut (the plan says so).
//
// On the owner's desktop, for each image of each ship's GLB:
//
//   - its master found in the export's index by the image's name (the
//     exporter names each `ktx2:web/<path>.ktx2` or `<slug>.ktx2`; the
//     master is web/<path>.png, found by its base name);
//   - kept as it is unless the master is bigger than the copy in the GLB;
//   - else encoded by toktx at the master's size up to 2,048, UASTC
//     quality 4, Zstandard, mipped (sRGB for a colour map, linear for a
//     normal), and put in the GLB in the copy's place: the same texture,
//     the same materials and samplers, as KHR_texture_basisu.
//
// The maps keep their meaning: a `_cs` map stays the colour it is today.
// Splitting its smoothness into glTF's metallicRoughness is the PBR lane's
// call (G = 1 − smoothness, B = metalness, R = 1), not this job's.
//
//   node scripts/desktop/bf2017-ships.mjs [--dry] [--only falcon] [--no-pr]

import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { jsonLines, runCli, step, textureIndexFile } from './bf2017-desk.mjs';
import { sizeFor } from './bf2017-uastc.mjs';

export const SIZE = 2048;
export const SHIPS = [{ ship: 'falcon', glb: 'public/models/galaxy/falcon.glb' }];

// An image's slug from its name in the GLB: `ktx2:web/a/b/t_x_cs.ktx2` → `t_x_cs`.
export const slugOf = (name) => basename(String(name ?? '').replace(/^ktx2:/, '')).replace(/\.(ktx2|png|webp|jpe?g)$/i, '');

export const isNormal = (slug) => /__normal$|_n$/.test(slug);

// The index's rows by base name (the first of a name is taken, as uastc does).
export function byBase(index) {
  const m = new Map();
  for (const t of index ?? []) {
    const base = basename(t.file).replace(/\.png$/i, '');
    if (!m.has(base)) m.set(base, t);
  }
  return m;
}

// What to do with one image: its master, the size to cut it at, or why it stays.
export function cutFor(image, master, max = SIZE) {
  const slug = slugOf(image.name);
  if (!slug) return { slug, keep: 'no name to find a master by' };
  if (!master) return { slug, keep: 'no master in the index' };
  const size = sizeFor(master.width, master.height, max);
  if (Math.max(size.width, size.height) <= Math.max(image.width, image.height)) return { slug, keep: `the GLB's ${image.width}×${image.height} is already the master's size or more` };
  return { slug, file: master.file, ...size, normal: isNormal(slug) };
}

// toktx's arguments for one map: UASTC, Zstandard 18, every mip, sRGB for colour, linear for a normal.
export const toktxArgs = (src, out, { width, height, normal, quality = 4 }) => ['--t2', '--encode', 'uastc', '--uastc_quality', String(quality), '--zcmp', '18', '--genmipmap', '--assign_oetf', normal ? 'linear' : 'srgb', '--resize', `${width}x${height}`, out, src];

async function openGlb(file) {
  const { NodeIO } = await import('@gltf-transform/core');
  const { ALL_EXTENSIONS, KHRTextureBasisu } = await import('@gltf-transform/extensions');
  const { MeshoptDecoder, MeshoptEncoder } = await import('meshoptimizer');
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  return { io, doc: await io.read(file), KHRTextureBasisu };
}

export const spec = {
  job: 'ships',
  title: "The flown ships' maps at 2,048",
  vram: 0,
  columns: ['name', 'glb', 'bytes'],
  needs: (d) => [
    { name: 'the export', file: d.root, fix: 'set BF2_EXPORT to the export folder (BF2_Extract)' },
    { name: "the export's texture index", file: join(d.web, 'textures.jsonl'), fix: 'the export writes web/textures.jsonl' },
    { name: 'toktx (KTX-Software)', cmd: process.env.TOKTX ?? 'toktx', fix: 'winget install KhronosGroup.KTX-Software (toktx on PATH), or set TOKTX' },
  ],
  async plan({ root }) {
    const items = SHIPS.map(({ ship, glb }) => ({ name: ship, glb, bytes: existsSync(join(root, glb)) ? statSync(join(root, glb)).size : null }));
    return {
      items,
      notes: [
        ...items.filter((i) => i.bytes == null).map((i) => `${i.name}: no ${i.glb} in this checkout`),
        "each image's master found in the export's index by its name; cut at the master's size up to 2,048 only where that is bigger than the GLB's copy",
        "the RV's map is already 2,048; the X-wing's GLB is the bucket's (gitignored), so it is not cut here",
      ],
    };
  },
  async run(items, { root, d, env, log }) {
    const file = textureIndexFile(d, root);
    const masters = byBase(file ? jsonLines(file) : []);
    const toktx = env.TOKTX ?? 'toktx';
    const { default: sharp } = await import('sharp');
    const rows = [];
    const files = [];
    for (const item of items) {
      const glb = join(root, item.glb);
      if (!existsSync(glb)) {
        rows.push({ name: item.name, keep: `no ${item.glb}` });
        continue;
      }
      const { io, doc, KHRTextureBasisu } = await openGlb(glb);
      let changed = 0;
      for (const tex of doc.getRoot().listTextures()) {
        const bytes = tex.getImage();
        const meta = bytes ? await sharpMeta(sharp, bytes, tex.getMimeType()) : { width: 0, height: 0 };
        const name = tex.getName() || tex.getURI();
        const cut = cutFor({ name, ...meta }, masters.get(slugOf(name)) ?? null);
        const row = { name: `${item.name}/${cut.slug}`, was: `${meta.width}×${meta.height}`, wasBytes: bytes?.length ?? 0 };
        if (cut.keep) {
          rows.push({ ...row, keep: cut.keep });
          continue;
        }
        const out = join(d.webOpt, 'ships', `${cut.slug}.${cut.width}.uastc.ktx2`);
        mkdirSync(dirname(out), { recursive: true });
        step(toktx, toktxArgs(join(d.web, cut.file), out, cut), { log });
        const ktx = readFileSync(out);
        tex.setImage(new Uint8Array(ktx)).setMimeType('image/ktx2');
        changed++;
        rows.push({ ...row, now: `${cut.width}×${cut.height}`, nowBytes: ktx.length, normal: cut.normal });
        log(`${row.name}: ${row.was} → ${cut.width}×${cut.height}`);
      }
      if (changed) {
        doc.createExtension(KHRTextureBasisu).setRequired(true);
        // (no WebP left in it: the GLB no longer asks a loader for EXT_texture_webp)
        if (!doc.getRoot().listTextures().some((t) => t.getMimeType() === 'image/webp')) doc.getRoot().listExtensionsUsed().find((e) => e.extensionName === 'EXT_texture_webp')?.dispose();
        await io.write(glb, doc);
        files.push(item.glb);
      }
    }
    const cut = rows.filter((r) => r.now);
    const mb = (n) => (n / 1048576).toFixed(2);
    const report = [
      `Cut ${cut.length} map(s) at up to ${SIZE}: ${mb(cut.reduce((n, r) => n + r.nowBytes, 0))} MB where ${mb(cut.reduce((n, r) => n + r.wasBytes, 0))} MB were.`,
      '',
      '| map | was | now | why kept |',
      '| --- | --- | --- | --- |',
      ...rows.map((r) => `| ${r.name} | ${r.was ?? '–'} | ${r.now ?? '–'} | ${r.keep ?? ''} |`),
    ].join('\n');
    return { files, report, failed: !file };
  },
};

// An image's size; a KTX2 is read from its header (sharp can't open one).
async function sharpMeta(sharp, bytes, mime) {
  if (mime === 'image/ktx2') {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return { width: v.getUint32(20, true), height: v.getUint32(24, true) };
  }
  const m = await sharp(Buffer.from(bytes)).metadata();
  return { width: m.width, height: m.height };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await runCli(spec);
