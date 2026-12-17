// The pack shared by the scripts that fetch a model and save it ready for the web (scripts/home-experience-models.mjs,
// scripts/cockpit-parts.mjs): a fetch that tries again, a download kept once, a Sketchfab model's .glb and its credit
// (CC0 or CC Attribution only, any other licence refused; the site owner's token, SKETCHFAB_API_TOKEN, from the
// environment, never printed or kept), Poly Haven's glTF at 1K and its credit, and one cut: the source read afresh,
// stood with the middle of its base at the origin, welded, simplified to its budget, its maps WebP, meshopt-compressed.
//
//   createPack({ lab, by }) → { get, cached, sketchfab(name, uid), polyhaven(id), cut(io, file, budget, tex, data),
//     triangles(doc) }: `lab`, where downloads are kept (git-ignored); `by`, the script named in each credit
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { getBounds } from '@gltf-transform/core';
import { dedup, flatten, join as joinParts, meshopt, metalRough, prune, simplify, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const UA = { 'User-Agent': 'cc0-asset-fetch' };
const SKETCHFAB = 'https://api.sketchfab.com/v3/models';
const LICENCES = { cc0: 'CC0 1.0 (public domain)', by: 'CC BY 4.0' };

export function createPack({ lab, by }) {
  const LAB = lab;
  async function get(url, as = 'json', headers = UA) {
    for (let i = 0; i < 4; i++) {
      try {
        const res = await fetch(url, { headers, redirect: 'follow' });
        if (!res.ok) throw new Error(`${res.status} ${url.split('?')[0]}`);
        return as === 'json' ? await res.json() : Buffer.from(await res.arrayBuffer());
      } catch (e) {
        if (i === 3) throw e;
        await new Promise((r) => setTimeout(r, 1000 * 2 ** i));
      }
    }
    return null;
  }

  async function cached(path, url) {
    if (existsSync(path)) return;
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, await get(url, 'buffer'));
  }

  const triangles = (doc) =>
    doc
      .getRoot()
      .listMeshes()
      .flatMap((m) => m.listPrimitives())
      .reduce((n, p) => n + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0);
  const round = (v, d = 3) => Math.round(v * 10 ** d) / 10 ** d;

  // a Sketchfab model’s .glb, kept under lab/ once fetched, and its credit
  async function sketchfab(name, uid) {
    const m = await get(`${SKETCHFAB}/${uid}`);
    const license = LICENCES[m.license?.slug];
    if (!license) throw new Error(`${name}: its licence (${m.license?.label}) isn’t CC0 or CC Attribution`);
    const file = join(LAB, `sketchfab-${uid}.glb`);
    if (!existsSync(file)) {
      const token = process.env.SKETCHFAB_API_TOKEN;
      if (!token) throw new Error('SKETCHFAB_API_TOKEN is not set');
      const { glb } = await get(`${SKETCHFAB}/${uid}/download`, 'json', { ...UA, Authorization: `Token ${token}` });
      if (!glb?.url) throw new Error(`${name}: no .glb to download`);
      await cached(file, glb.url);
    }
    return { file, credit: { source: m.viewerUrl, id: uid, name: `${m.name}, welded, simplified and meshopt-compressed by ${by}`, authors: [m.user.displayName || m.user.username], license: `${license}, ${m.license.url}` } };
  }

  async function polyhaven(id) {
    const files = await get(`https://api.polyhaven.com/files/${id}`);
    const gltf = files.gltf['1k'].gltf;
    const dir = join(LAB, id);
    for (const [path, { url }] of [[basename(gltf.url), gltf], ...Object.entries(gltf.include ?? {})]) await cached(join(dir, path), url);
    const info = await get(`https://api.polyhaven.com/info/${id}`);
    return { file: join(dir, basename(gltf.url)), credit: { source: `https://polyhaven.com/a/${id}`, id, name: `Poly Haven’s ${id}, at 1K, welded, simplified and meshopt-compressed by ${by}`, authors: Object.keys(info.authors ?? {}), license: 'CC0 1.0 (public domain), https://polyhaven.com/license' } };
  }

  // one cut: the source read afresh, stood, joined, simplified to `budget`, its maps `tex` and `data` px
  async function cut(io, file, budget, tex, data) {
    const doc = await io.read(file);
    // (older uploads are specular-glossiness, which three no longer reads)
    await doc.transform(metalRough());
    const root = doc.getRoot();
    const scene = root.getDefaultScene() ?? root.listScenes()[0];
    for (const a of root.listAnimations()) a.dispose();
    for (const s of root.listSkins()) s.dispose();
    {
      const { min, max } = getBounds(scene);
      const shift = [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2];
      const holder = doc.createNode('stood');
      for (const node of scene.listChildren()) {
        scene.removeChild(node);
        holder.addChild(node);
      }
      holder.setTranslation(shift.map((v) => -v));
      scene.addChild(holder);
    }
    const before = triangles(doc);
    await doc.transform(dedup(), prune(), flatten(), joinParts(), weld());
    // the error bound loosens a step at a time until the budget is met (a scan’s soup of triangles takes the most)
    for (const error of [0.001, 0.002, 0.005, 0.01, 0.02, 0.05]) {
      const now = triangles(doc);
      if (now <= budget * 1.05) break;
      await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: budget / now, error }));
    }
    const { min, max } = getBounds(scene);
    const webp = (side, quality, slots) => textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [side, side], quality, slots });
    await doc.transform(prune(), webp(tex, 82, /baseColor|emissive/), webp(data, 75, /^(?!baseColor|emissive)/), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
    const glb = await io.writeBinary(doc);
    return { glb, before: Math.round(before), tris: Math.round(triangles(doc)), size: max.map((v, i) => round(v - min[i])) };
  }
  return { get, cached, sketchfab, polyhaven, cut, triangles };
}
