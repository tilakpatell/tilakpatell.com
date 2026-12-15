// Skins for the models that came without one: every material that has no
// colour map, or only a palette (a colour map of 64 px or less), is given a
// tiled PBR set from a CC0 scan (ambientCG: colour, normal, and occlusion /
// roughness / metalness packed as three reads them), tinted by the colour the
// material or its palette already had, so the model keeps its look and gains
// a surface. Palette primitives are split by the colour each triangle samples,
// one material a colour, and the palette goes. UVs are laid by box
// projection in the model's own metres (the scan repeats every `metres`),
// written over UVs no map read. Rigs, skins, clips and morphs are kept.
//
//   node scripts/model-skins.mjs                 every model in SKINS
//   node scripts/model-skins.mjs hourglass coin  those whose path holds a word
//
// The scans are prepared once by scripts/model-skin-sets.py into
// node_modules/.cache/model-skins/ (colour as a detail map with its mean at
// 0.78 linear and its hue taken out; normal OpenGL; ARM: red occlusion, green
// roughness, blue metalness, 1 where a scan has none, so a factor sets it).
// Every cut of a model (.lo, .hq, lod/, -far) gets the same sets at the same
// scale, so each level draws the same picture; a cut's maps are smaller.
//
//   planOf(material, rule) → { set, base, rough, metal, emissive }   (pure)
//   boxUv(p, n, metres) → [u, v]                                      (pure)
//   cutRes(path, res) → the map size a cut is given                   (pure)

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRTextureTransform } from '@gltf-transform/extensions';
import { dequantize, meshopt, prune, quantize, unweld, weld, dedup } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const CACHE = join(ROOT, 'node_modules/.cache/model-skins');

// The sets (ambientCG ids), by what a surface is.
export const SETS = {
  bark: 'Bark012', wood: 'Wood049', paintwood: 'PaintedWood005', stone: 'Rock035', darkstone: 'Rock030',
  plaster: 'PaintedPlaster017', paint: 'PaintedMetal009', plates: 'MetalPlates006', metal: 'Metal034',
  fabric: 'Fabric026', fur: 'Carpet008', plastic: 'Plastic006', leather: 'Leather026', rubber: 'Rubber004',
  clay: 'Clay002', sand: 'Ground054', glass: 'Smear007', marble: 'Marble006', moss: 'Moss002', concrete: 'Concrete034',
};

// path (under public/) → { res, metres, set (a SETS key, by default), by: [[test, set, metres?]] }
// A `by` test is a material name regex, or a function of the material's linear [r,g,b] and metalness.
const bright = ([r, g, b]) => Math.max(r, g, b);
const sat = ([r, g, b]) => (Math.max(r, g, b) - Math.min(r, g, b)) / (Math.max(r, g, b) + 1e-4);
export const SKINS = {
  'models/hogwarts/props/willow.glb': { res: 1024, metres: 1.4, set: 'bark' },
  'models/hogwarts/props/willow.hq.glb': { res: 1024, metres: 1.4, set: 'bark' },
  'models/hogwarts/props/willow.lo.glb': { res: 512, metres: 1.4, set: 'bark' },
  'models/hogwarts/hall/hourglass.glb': { res: 1024, metres: 0.25, set: 'wood', by: [[/glass/i, 'glass'], [/sand/i, 'sand', 0.05], [(c, m) => m > 0.5, 'metal']] },
  'models/hogwarts/hall/hourglass.lo.glb': { res: 512, metres: 0.25, set: 'wood', by: [[/glass/i, 'glass'], [/sand/i, 'sand', 0.05], [(c, m) => m > 0.5, 'metal']] },
  'models/cybertron/predaking.glb': { res: 256, metres: 1.5, set: 'paint', by: [[(c, m) => m > 0.5, 'plates']] },
  'models/cybertron/predaking.lo.glb': { res: 128, metres: 1.5, set: 'paint', by: [[(c, m) => m > 0.5, 'plates']] },
  'models/cybertron/dreadwing-jet.glb': { res: 256, metres: 1.5, set: 'paint', by: [[(c, m) => m > 0.5, 'plates']] },
  'models/cybertron/dreadwing-jet.lo.glb': { res: 128, metres: 1.5, set: 'paint', by: [[(c, m) => m > 0.5, 'plates']] },
  'models/cybertron/soundwave-tfp.glb': { res: 512, metres: 1.2, set: 'paint', by: [[(c, m) => m > 0.5, 'plates'], [(c) => bright(c) < 0.03, 'rubber']] },
  'models/cybertron/soundwave-tfp.lo.glb': { res: 128, metres: 1.2, set: 'paint', by: [[(c, m) => m > 0.5, 'plates'], [(c) => bright(c) < 0.03, 'rubber']] },
  'models/cybertron/truck-tfp.glb': { res: 512, metres: 1.5, set: 'paint', by: [[(c) => bright(c) < 0.02, 'rubber'], [(c) => sat(c) < 0.15 && bright(c) > 0.3, 'plates']] },
  'models/cybertron/truck-tfp.lo.glb': { res: 128, metres: 1.5, set: 'paint', by: [[(c) => bright(c) < 0.02, 'rubber'], [(c) => sat(c) < 0.15 && bright(c) > 0.3, 'plates']] },
  'models/cybertron/vehicon.glb': { res: 512, metres: 1.2, set: 'paint', by: [[(c, m) => m > 0.5, 'plates']] },
  'models/cybertron/vehicon.lo.glb': { res: 128, metres: 1.2, set: 'paint', by: [[(c, m) => m > 0.5, 'plates']] },
  // Middle-earth's two built landmarks (no material at all): Minas Tirith's white stone, Orthanc's black
  'models/sketchfab/minas-tirith.glb': { res: 512, metres: 6, set: 'stone', color: 0xf1ede4 },
  'models/sketchfab/orthanc.glb': { res: 512, metres: 3, set: 'darkstone', color: 0x2b2523 },
  'models/sketchfab/tumbleweed.glb': { res: 512, metres: 0.4, set: 'bark' },
  'models/sketchfab/earth-plane.glb': { res: 256, metres: 4, set: 'paint', by: [[(c) => bright(c) < 0.03, 'rubber'], [/glass|window/i, 'glass']] },
  'models/dickansh/diya.glb': { res: 512, metres: 0.08, set: 'clay' },
  'models/dickansh/lod/diya.glb': { res: 256, metres: 0.08, set: 'clay' },
  'models/dickansh/terrace/cooler.glb': { res: 512, metres: 0.4, set: 'plastic' },
  'models/mario64/coin.glb': { res: 512, metres: 0.3, set: 'metal' },
  'models/mario64/king.glb': { res: 512, metres: 0.8, set: 'plastic', by: [[(c, m, n) => m > 0.5 || /gold|crown|metal/i.test(n), 'metal'], [/fabric|cape|cloth/i, 'fabric']] },
  'models/mario64/oneup.glb': { res: 512, metres: 0.3, set: 'plastic' },
  'models/mario64/star.glb': { res: 512, metres: 0.4, set: 'metal', by: [[(c) => bright(c) < 0.05, 'plastic']] },
  'models/mario64/toad.glb': { res: 512, metres: 0.4, set: 'clay', by: [[/vest|cloth|shirt|pant|fabric/i, 'fabric'], [/shoe|boot/i, 'leather']] },
  'models/mario64/tree.glb': { res: 256, metres: 1.2, set: 'bark' },
  // Rick and Morty's space kit (lib/three/kit.js): painted panels, its rock and planets stone, its greens moss; the mechs' rigs kept
  ...Object.fromEntries(['base', 'building', 'connector', 'geodesicdome', 'house', 'metalsupport', 'pickup', 'ramp', 'roof', 'rover', 'solarpanel', 'spaceship', 'stairs', 'mech_barbarathebee', 'mech_fernandotheflamingo', 'mech_finnthefrog', 'mech_raetheredpanda']
    .map((a) => [`kit/space/${a}.glb`, { pack: true, res: 512, metres: 1.5, set: 'paint', by: [[(c, m) => m > 0.5, 'plates'], [(c) => bright(c) < 0.02, 'rubber'], [/glass|window/i, 'glass'], [(c) => sat(c) < 0.15 && bright(c) > 0.3, 'plastic']] }])),
  // (a planet's bright bands and seams, lava and haze, smooth; its dark rock the stone)
  ...Object.fromEntries(['rock', 'planet'].map((a) => [`kit/space/${a}.glb`, { pack: true, res: 512, metres: 2, set: 'stone', by: [[(c) => sat(c) > 0.5 && bright(c) > 0.2, 'glass']] }])),
  ...Object.fromEntries(['bush', 'grass', 'plant', 'tree'].map((a) => [`kit/space/${a}.glb`, { pack: true, res: 512, metres: 0.8, set: 'moss', by: [[(c) => c[0] > c[1] && c[0] > c[2] && bright(c) < 0.3, 'bark']] }])),
  ...Object.fromEntries(['cow', 'horse', 'llama', 'pig', 'pug', 'sheep', 'zebra'].map((a) => [`kit/farm/${a}.glb`, { res: 512, metres: 0.35, set: 'fur', by: [[(c) => bright(c) < 0.02, 'leather']] }])),
};

export function cutRes(path, res) {
  if (/-far\.glb$|\.far\.glb$/.test(path)) return Math.max(128, res / 4);
  return res;
}

// What a material becomes: its set, and the factors that put its own colour,
// roughness and metalness through the set's maps (glTF multiplies factor by map).
export function planOf({ name = '', color, rough, metal, emissive = [0, 0, 0] }, rule, meta) {
  let set = rule.set, metres = rule.metres;
  // a part that is its own light (a halo, a glowing seam) is smooth: a scan's grain on it reads as a stain
  if (rule.pack && Math.max(...emissive) > 0.3) return planOf({ name, color, rough, metal, emissive }, { ...rule, set: 'glass', by: [] }, meta);
  for (const [test, s, m] of rule.by ?? []) {
    const hit = typeof test === 'function' ? test(color, metal, name) : test.test(name);
    if (hit) { set = s; if (m) metres = m; break; }
  }
  const id = SETS[set], mm = meta[id];
  const base = color.map((c) => Math.min(1, c / mm.detailMean));
  // A material left at the exporter's roughness 1 takes the scan's own; else its value through the scan.
  // (a kit pack's materials all carry its exporter's 0.5: the scan's own then too)
  const r = rough >= 0.99 || rule.pack ? 1 : Math.min(1, rough / Math.max(0.05, mm.rough));
  const glow = emissive.some((e) => e > 0.01);
  return { set, id, metres, base, rough: r, metal, emissive: glow ? emissive.map((e) => Math.min(1, e / mm.detailMean)) : null };
}

export function boxUv([x, y, z], [nx, ny, nz], metres) {
  const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
  if (ax >= ay && ax >= az) return [(nx > 0 ? -z : z) / metres, y / metres];
  if (ay >= az) return [x / metres, (ny > 0 ? -z : z) / metres];
  return [(nz > 0 ? x : -x) / metres, y / metres];
}

const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

async function paletteOf(texture) {
  const { data, info } = await sharp(Buffer.from(texture.getImage())).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return (u, v) => {
    const x = Math.min(info.width - 1, Math.max(0, Math.floor((((u % 1) + 1) % 1) * info.width)));
    const y = Math.min(info.height - 1, Math.max(0, Math.floor((((v % 1) + 1) % 1) * info.height)));
    const i = (y * info.width + x) * 4;
    return [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255];
  };
}

function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }

// A new primitive holding some of an unwelded primitive's triangles.
function subPrim(doc, prim, tris) {
  const out = prim.clone();
  for (const sem of prim.listSemantics()) {
    const a = prim.getAttribute(sem), n = a.getElementSize(), src = a.getArray();
    const arr = new src.constructor(tris.length * 3 * n);
    tris.forEach((t, k) => arr.set(src.subarray(t * 3 * n, t * 3 * n + 3 * n), k * 3 * n));
    out.setAttribute(sem, doc.createAccessor().setType(a.getType()).setArray(arr).setNormalized(a.getNormalized()).setBuffer(a.getBuffer()));
  }
  out.listTargets().forEach((tg, i) => {
    const old = prim.listTargets()[i];
    for (const sem of old.listSemantics()) {
      const a = old.getAttribute(sem), n = a.getElementSize(), src = a.getArray();
      const arr = new src.constructor(tris.length * 3 * n);
      tris.forEach((t, k) => arr.set(src.subarray(t * 3 * n, t * 3 * n + 3 * n), k * 3 * n));
      tg.setAttribute(sem, doc.createAccessor().setType(a.getType()).setArray(arr).setBuffer(a.getBuffer()));
    }
  });
  return out;
}

const imageCache = new Map();
async function mapOf(doc, id, kind, res, cache) {
  const key = `${id}-${kind}-${res}`;
  if (cache.has(key)) return cache.get(key);
  if (!imageCache.has(key)) {
    const file = join(CACHE, `${key}.png`);
    if (!existsSync(file)) throw new Error(`${file} missing: run python3 scripts/model-skin-sets.py`);
    imageCache.set(key, await sharp(file).webp({ quality: kind === 'normal' ? 92 : 86 }).toBuffer());
  }
  const t = doc.createTexture(key).setImage(imageCache.get(key)).setMimeType('image/webp').setURI(`${key}.webp`);
  cache.set(key, t);
  return t;
}

const isPalette = (tex) => tex && Math.max(...(tex.getSize() ?? [0])) <= 64;

export async function skin(path, rule, io, meta) {
  const doc = await io.read(path);
  await doc.transform(dequantize(), unweld());
  const root = doc.getRoot();
  const res = cutRes(path, rule.res);
  const cache = new Map();
  const made = new Map(); // a material key → the new material
  const laid = new Map(); // a new material → the UV arrays laid for it
  let changed = 0;
  // The scale a mesh's own units have, from its node(s), so `metres` are metres.
  const scaleOf = new Map();
  for (const node of root.listNodes()) {
    const mesh = node.getMesh(); if (!mesh) continue;
    const m = node.getWorldMatrix(); const s = Math.hypot(m[0], m[1], m[2]);
    scaleOf.set(mesh, Math.max(scaleOf.get(mesh) ?? 0, s));
  }
  for (const mesh of root.listMeshes()) {
    const scale = scaleOf.get(mesh) || 1;
    for (const prim of [...mesh.listPrimitives()]) {
      const mat = prim.getMaterial();
      const colorTex = mat?.getBaseColorTexture();
      if (colorTex && !isPalette(colorTex)) continue; // a real skin: kept
      const pos = prim.getAttribute('POSITION'); const count = pos.getCount();
      // Group triangles by the colour they carry (a palette's cell, or the material's own).
      const groups = new Map();
      const pal = colorTex ? await paletteOf(colorTex) : null;
      const palMr = pal && mat.getMetallicRoughnessTexture() && isPalette(mat.getMetallicRoughnessTexture()) ? await paletteOf(mat.getMetallicRoughnessTexture()) : null;
      const palEm = pal && mat.getEmissiveTexture() && isPalette(mat.getEmissiveTexture()) ? await paletteOf(mat.getEmissiveTexture()) : null;
      const uv = prim.getAttribute('TEXCOORD_0');
      // (a file with no material takes the colour its world paints it, `color`, so it reads right alone too)
      const own = rule.color != null ? [16, 8, 0].map((b) => toLin(((rule.color >> b) & 255) / 255)) : [1, 1, 1];
      const f = mat ? mat.getBaseColorFactor() : [...own, 1];
      for (let t = 0; t < count / 3; t++) {
        let color = f.slice(0, 3), rough = mat ? mat.getRoughnessFactor() : 1, metal = mat ? mat.getMetallicFactor() : 0, emissive = mat ? mat.getEmissiveFactor() : [0, 0, 0];
        if (pal && uv) {
          const a = uv.getElement(t * 3, []), b = uv.getElement(t * 3 + 1, []), c = uv.getElement(t * 3 + 2, []);
          const cu = (a[0] + b[0] + c[0]) / 3, cv = (a[1] + b[1] + c[1]) / 3;
          color = pal(cu, cv).map((x, i) => toLin(x) * f[i]);
          if (palMr) { const g = palMr(cu, cv); rough *= g[1]; metal *= g[2]; }
          if (palEm) emissive = palEm(cu, cv).map((x, i) => toLin(x) * emissive[i]);
        }
        const key = [...color, rough, metal, ...emissive].map((x) => Math.round(x * 40)).join(',');
        if (!groups.has(key)) groups.set(key, { color, rough, metal, emissive, tris: [] });
        groups.get(key).tris.push(t);
      }
      const parts = groups.size === 1 ? [[prim, [...groups.values()][0]]] : [...groups.values()].map((g) => [subPrim(doc, prim, g.tris), g]);
      for (const [p, g] of parts) {
        const plan = planOf({ name: mat?.getName() ?? '', ...g }, rule, meta);
        const mkey = `${mat?.getName()}|${plan.set}|${plan.base.map((x) => x.toFixed(3))}|${plan.rough.toFixed(2)}|${plan.metal.toFixed(2)}|${plan.emissive}`;
        let nm = made.get(mkey);
        if (!nm) {
          const hex = plan.base.map((x) => Math.round(Math.min(1, x) * 255).toString(16).padStart(2, '0')).join('');
          // (a kit pack keeps one material a name for every file: the name then says its colour too)
          nm = (mat ? mat.clone() : doc.createMaterial('skin')).setName(`${mat?.getName() || 'skin'}-${plan.set}${rule.pack ? `-${hex}` : ''}`);
          nm.setBaseColorFactor([...plan.base, f[3]]).setRoughnessFactor(plan.rough).setMetallicFactor(plan.metal);
          const arm = await mapOf(doc, plan.id, 'arm', res, cache);
          nm.setBaseColorTexture(await mapOf(doc, plan.id, 'color', res, cache));
          nm.setNormalTexture(await mapOf(doc, plan.id, 'normal', res, cache));
          nm.setMetallicRoughnessTexture(arm).setOcclusionTexture(arm);
          if (plan.emissive) nm.setEmissiveFactor(plan.emissive).setEmissiveTexture(await mapOf(doc, plan.id, 'color', res, cache));
          else nm.setEmissiveFactor([0, 0, 0]).setEmissiveTexture(null);
          made.set(mkey, nm);
        }
        p.setMaterial(nm);
        // UVs: box projection in metres, per face, written over UVs no map reads.
        const P = p.getAttribute('POSITION'), n = P.getCount(), uvs = new Float32Array(n * 2);
        for (let t = 0; t < n / 3; t++) {
          const v = [0, 1, 2].map((k) => P.getElement(t * 3 + k, []).map((x) => x * scale));
          const nn = cross(sub(v[1], v[0]), sub(v[2], v[0]));
          for (let k = 0; k < 3; k++) uvs.set(boxUv(v[k], nn, plan.metres), (t * 3 + k) * 2);
        }
        for (const sem of p.listSemantics()) if (/^TEXCOORD_/.test(sem)) p.setAttribute(sem, null);
        p.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(uvs).setBuffer(P.getBuffer()));
        if (!laid.has(nm)) laid.set(nm, []);
        laid.get(nm).push(uvs);
        if (p !== prim) mesh.addPrimitive(p);
        changed++;
      }
      if (parts[0][0] !== prim) { mesh.removePrimitive(prim); prim.dispose(); }
    }
  }
  if (!changed) return null;
  // UVs into 0…1 so they pack to 16 bits: each primitive's moved by whole
  // tiles (the picture is the same), then all of a material's divided by
  // their span, which its maps' texture transform multiplies back
  const tt = doc.createExtension(KHRTextureTransform);
  for (const [nm, all] of laid) {
    let span = 1;
    for (const uvs of all) {
      const lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
      for (let i = 0; i < uvs.length; i++) { lo[i % 2] = Math.min(lo[i % 2], uvs[i]); hi[i % 2] = Math.max(hi[i % 2], uvs[i]); }
      const f = lo.map(Math.floor);
      for (let i = 0; i < uvs.length; i++) uvs[i] -= f[i % 2];
      span = Math.max(span, Math.ceil(hi[0] - f[0]), Math.ceil(hi[1] - f[1]));
    }
    for (const uvs of all) for (let i = 0; i < uvs.length; i++) uvs[i] /= span;
    for (const info of [nm.getBaseColorTextureInfo(), nm.getNormalTextureInfo(), nm.getMetallicRoughnessTextureInfo(), nm.getOcclusionTextureInfo(), nm.getEmissiveTextureInfo()]) {
      if (info) info.setExtension('KHR_texture_transform', tt.createTransform().setScale([span, span]));
    }
  }
  await doc.transform(weld(), dedup(), prune({ keepSolidTextures: true }), quantize(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(path, doc);
  return { prims: changed, materials: made.size, res, names: [...made.values()].map((m) => m.getName()) };
}

// A kit pack's manifest (public/kit/<pack>/index.json, lib/three/kit.js) told of
// the skinned materials: each name with its maps, so the kit draws it in full
function packed(manifest, names, res) {
  const index = JSON.parse(readFileSync(manifest, 'utf8'));
  const size = `${res}x${res}`;
  for (const name of names) index.materials[name] = { alpha: 'opaque', leaf: false, wind: null, maps: { colour: size, normal: size, mr: size, occlusion: size } };
  writeFileSync(manifest, `${JSON.stringify(index, null, 1)}\n`);
}

async function main() {
  await MeshoptDecoder.ready; await MeshoptEncoder.ready;
  const io = new NodeIO().setLogger(new Logger(Logger.Verbosity.WARN)).registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  const meta = JSON.parse(readFileSync(join(CACHE, 'meta.json'), 'utf8'));
  const words = process.argv.slice(2);
  for (const [rel, rule] of Object.entries(SKINS)) {
    if (words.length && !words.some((w) => rel.includes(w))) continue;
    const path = join(ROOT, 'public', rel);
    const r = await skin(path, rule, io, meta);
    if (r && rule.pack) packed(join(dirname(path), 'index.json'), r.names, r.res);
    console.log(r ? `${rel}: ${r.prims} parts, ${r.materials} materials, maps ${r.res}` : `${rel}: nothing bare`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
