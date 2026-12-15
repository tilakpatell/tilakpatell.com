// The galaxy's full-resolution X-wing and Jedi starfighter, cut from the
// sources the owner handed over (2026-12-14, the hero-ship lane; kept off
// the repository, see docs/assets/hero-ships.md):
//
//   node scripts/hero-ships.mjs <xwing-source.glb> <jedi-starfighter-source.glb> [out dir]
//
// Writes, under public/models/galaxy/hero/ by default:
//   xwing.glb     charles.woods's High Poly X-Wing Fighter (CC BY 4.0) at
//                 TRIS.xwing.full, its 47 parts joined into one mesh a
//                 material, its cockpit kept, its two 2,048 colour maps
//   xwing.lo.glb  the same as far as it goes towards TRIS.xwing.lo, the
//                 cockpit's insides out but its tub and seat, 1,024 maps:
//                 mid and low's model, and a desktop's past 6 lengths
//                 (galaxy/models.js's `mid`)
//   eta2.glb      Petri Liuhto's Jedi Star Fighter (CC BY-NC 4.0) whole, its
//                 maps (2,048 and 1,024) and its tangents as they came
//   eta2.lo.glb   the same at TRIS.eta2.lo with 1,024 maps
//
//   node scripts/hero-ships.mjs --eta2-lo [master.glb] [out.glb]
//
// remakes eta2.lo.glb from the committed eta2.glb alone (no source needed):
// see eta2Lo below.
//
// The X-wing came from an OBJ: only its two colour maps are bound, and every
// other surface is a flat colour from the MTL, all at roughness 0.6 and no
// metal. Its materials are given physical values here by name (`XWING`), and
// renamed, so the galaxy's tune() (which makes anything named glow, light or
// engine glow) leaves the painted hull alone. It has no normal or roughness
// maps; none are made up.
//
// The Jedi starfighter's normal maps read green down the picture, and so do
// its own tangents' bitangents (cross(N, T) × w, measured on its triangles):
// map and tangents agree, so it is drawn as it came and the tangents are
// kept. Dropped, three would derive its own (green up) and the relief would
// light inside out.
//
// Docs: docs/assets/hero-ships.md.

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { compactPrimitive, dedup, flatten, join, meshopt, prune, simplify, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { mkdirSync, statSync } from 'node:fs';
import { join as path } from 'node:path';
import sharp from 'sharp';
import { GENERATOR } from './lib/lighter-cuts.mjs';

export const TRIS = { xwing: { full: 600_000, lo: 50_000 }, eta2: { full: Infinity, lo: 73_798 } };
// (the Eta-2's light cut, as a share of its master's 369,032 triangles)
export const ETA2_LO_SHARE = 0.2;
const LO_MAP = 1024;

// The X-wing's surfaces by their MTL names: what each is, and how it takes
// the light (metalness, roughness; a light's own glow; the canopy's glass).
// `name` is what it is called in the file the site loads.
const paint = (name, roughness = 0.5) => ({ name, metalness: 0, roughness });
export const XWING = {
  xwingFuselage: paint('xwing_fuselage'),
  xwingEngines: paint('xwing_wings'),
  xwingNose: paint('xwing_nose'),
  xwingCanopy: paint('xwing_canopy_frame', 0.45),
  Default: { name: 'xwing_fittings', metalness: 0.7, roughness: 0.35 },
  xwingCanopyGlassOuter: { name: 'xwing_glass', metalness: 0, roughness: 0.04, colour: [0.03, 0.035, 0.04, 0.35] },
  xwingCockpitAluminum: { name: 'xwing_cockpit_aluminium', metalness: 1, roughness: 0.35 },
  xwingCockpitSilver: { name: 'xwing_cockpit_steel', metalness: 1, roughness: 0.3 },
  xwingCockpitChair: { name: 'xwing_cockpit_seat', metalness: 0, roughness: 0.8 },
  xwingCockpitInterior: { name: 'xwing_cockpit_tub', metalness: 0, roughness: 0.6 },
  xwingCockpitInteriorDetails: { name: 'xwing_cockpit_panels', metalness: 0.2, roughness: 0.5 },
  Stick: { name: 'xwing_cockpit_stick', metalness: 0.8, roughness: 0.4 },
  xwingCockpitGreenLights: { name: 'xwing_cockpit_lamp_green', metalness: 0, roughness: 0.3, glow: [0.25, 1, 0.3] },
  xwingCockpitRedLights: { name: 'xwing_cockpit_lamp_red', metalness: 0, roughness: 0.3, glow: [1, 0.15, 0.1] },
  xwingCockpitWhiteLights: { name: 'xwing_cockpit_lamp_white', metalness: 0, roughness: 0.3, glow: [1, 0.9, 0.7] },
  xwingCockpitRightMonitor: { name: 'xwing_cockpit_screen', metalness: 0, roughness: 0.15, glow: [0.35, 0.8, 0.45] },
  xwingCockpitMonitorYellow: { name: 'xwing_cockpit_screen_amber', metalness: 0, roughness: 0.15, glow: [1, 0.7, 0.15] },
  // (named for their glow: universe/shipModelsCore.js's LIGHTS finds /EngineGlow/)
  xwingEngineGlow: { name: 'xwingEngineGlow', metalness: 0, roughness: 0.5, glow: [1, 0.45, 0.5] },
  xwingEngineGlowTrans: { name: 'xwingEngineGlowTrans', metalness: 0, roughness: 0.5, glow: [1, 0.4, 0.6] },
};
// the cockpit's plastics: a hard plastic, coloured as the MTL had it
for (const c of ['Black', 'White', 'Orange', 'Yellow', 'Cyan', 'Blue', 'Red']) XWING[`xwingCockpit${c}Plastic`] = { name: `xwing_cockpit_plastic_${c.toLowerCase()}`, metalness: 0, roughness: 0.45 };

const count = (doc) => doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((n, p) => n + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0);

async function io() {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
  return new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
}

// every map at most `max` texels a side (none made bigger), as WebP
async function maps(doc, max, quality = 90) {
  doc.createExtension(EXTTextureWebP).setRequired(true);
  for (const t of doc.getRoot().listTextures()) {
    const img = t.getImage();
    if (!img) continue;
    const image = await sharp(Buffer.from(img), { limitInputPixels: false }).resize(max, max, { fit: 'inside', kernel: 'lanczos3', withoutEnlargement: true }).webp({ quality, effort: 5 }).toBuffer();
    t.setImage(new Uint8Array(image)).setMimeType('image/webp').setURI('');
  }
}

// the X-wing's surfaces named and given their physical values
export function dressXwing(doc) {
  const seen = [];
  for (const m of doc.getRoot().listMaterials()) {
    const d = XWING[m.getName()];
    if (!d) continue;
    seen.push(m.getName());
    m.setName(d.name).setMetallicFactor(d.metalness).setRoughnessFactor(d.roughness);
    if (d.colour) m.setBaseColorFactor(d.colour).setAlphaMode('BLEND');
    if (d.glow) m.setEmissiveFactor(d.glow);
  }
  return seen;
}

// A light cut: the cockpit's insides left out (its tub and seat kept, so the
// canopy is not hollow), and each mesh of 2,000 triangles or more simplified
// with meshoptimizer's Prune, which also takes away the small pieces that
// are whole parts of their own (the X-wing's thousands of nurnies, which the
// plain simplifier keeps whole: 1,005,247 triangles came down to 288,742 at
// best without it), up to 4% of a mesh's size in error, the fuselage and
// nose held at 3% (at 5% the nose cone's tip, a piece of the
// fuselage's mesh, went; at 4% the engines' nozzles, the wings', broke up). Smaller parts (a lamp, a fitting) are kept whole: pruned by
// their own size, they went. (Clustering, meshoptimizer's sloppy
// simplifier, was tried: the cannons and engines went, and the colour
// smeared.) The X-wing's hull will not go far below 100,000 by this.
const BIG = 2_000; // (triangles: a part this big is simplified)
const INSIDE = /^xwing_cockpit_(?!tub$|seat$)/;
// (error by mesh, as a share of its size: the wings carry the engines'
// nozzles, 0.3 across on a mesh 11 wide, which broke up at 3%)
const ERROR = { xwing_wings: 0.015, xwing_fuselage: 0.03, xwing_nose: 0.03 };
function light(doc, ratio) {
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const name = prim.getMaterial()?.getName() ?? '';
      if (INSIDE.test(name)) {
        mesh.removePrimitive(prim);
        prim.dispose();
        continue;
      }
      const indices = prim.getIndices();
      const position = prim.getAttribute('POSITION');
      if (!indices || !position || indices.getCount() / 3 < BIG) continue;
      const target = Math.max(3, Math.floor((indices.getCount() * ratio) / 3) * 3);
      const error = ERROR[name] ?? 0.04;
      const [out] = MeshoptSimplifier.simplify(new Uint32Array(indices.getArray()), new Float32Array(position.getArray()), 3, target, error, ['Prune']);
      indices.setArray(out.length > 0xffff ? new Uint32Array(out) : new Uint16Array(out));
      compactPrimitive(prim);
    }
  }
}

async function cut(source, file, { tris, max, lo, prep }) {
  const nio = await io();
  const doc = await nio.read(source);
  prep?.(doc);
  // one mesh a material, its parts' places baked in: 47 objects were 70 draws
  await doc.transform(flatten(), join(), dedup(), weld());
  const before = count(doc);
  if (tris < before && !lo) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: tris / before, error: 0.002, lockBorder: true }));
  if (tris < before && lo) light(doc, tris / before);
  await doc.transform(prune());
  await maps(doc, max);
  if (lo) doc.getRoot().getAsset().generator = GENERATOR; // (scripts/lighter-cuts.mjs's list keeps naming it)
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 16, quantizeNormal: 12, quantizeTexcoord: 14 }));
  await nio.write(file, doc);
  return { file, from: before, tris: count(doc), draws: doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).length, bytes: statSync(file).size };
}

// The Eta-2's light cut. Prune (light() above) tore it: holes in the hull,
// the wings and the canopy, because its thin panels are pieces of their own.
// The plain simplifier closes them but smears the shading, since the support
// loops go. Simplified with its normals as attributes, on the master's own
// quantized numbers (16-bit positions, 8-bit normals, read as they are
// stored), welded first and with no error ceiling, it keeps both the panels
// and the shading at a fifth of the master.
export async function eta2Lo(master, file, share = ETA2_LO_SHARE) {
  const nio = await io();
  const doc = await nio.read(master);
  await doc.transform(weld());
  const before = count(doc);
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const indices = prim.getIndices();
      const position = prim.getAttribute('POSITION');
      const normal = prim.getAttribute('NORMAL');
      if (!indices || !position || !normal) continue;
      const pos = Float32Array.from(position.getArray());
      const nrm = Float32Array.from(normal.getArray());
      const target = Math.max(3, Math.floor((indices.getCount() * share) / 3) * 3);
      const [out] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(indices.getArray()), pos, position.getElementSize(), nrm, normal.getElementSize(), [0.5, 0.5, 0.5], null, target, 1e9);
      indices.setArray(out.length > 0xffff || position.getCount() > 0xffff ? new Uint32Array(out) : new Uint16Array(out));
      compactPrimitive(prim);
    }
  }
  await doc.transform(prune());
  await maps(doc, LO_MAP);
  doc.getRoot().getAsset().generator = GENERATOR;
  await nio.write(file, doc);
  return { file, from: before, tris: count(doc), draws: doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).length, bytes: statSync(file).size };
}

if (import.meta.url === `file://${process.argv[1]}` && process.argv[2] === '--eta2-lo') {
  const [, master = 'public/models/galaxy/hero/eta2.glb', file = 'public/models/galaxy/hero/eta2.lo.glb'] = process.argv.slice(2);
  console.log(await eta2Lo(master, file));
} else if (import.meta.url === `file://${process.argv[1]}`) {
  const [xwing, eta2, out = 'public/models/galaxy/hero'] = process.argv.slice(2);
  if (!xwing || !eta2) throw new Error('usage: node scripts/hero-ships.mjs <xwing-source.glb> <jedi-starfighter-source.glb> [out dir]');
  mkdirSync(out, { recursive: true });
  const prep = (doc) => console.log('dressed', dressXwing(doc).length, 'of', doc.getRoot().listMaterials().length, 'X-wing materials');
  console.log(await cut(xwing, path(out, 'xwing.glb'), { tris: TRIS.xwing.full, max: 4096, prep }));
  console.log(await cut(xwing, path(out, 'xwing.lo.glb'), { tris: TRIS.xwing.lo, max: LO_MAP, lo: true, prep }));
  console.log(await cut(eta2, path(out, 'eta2.glb'), { tris: TRIS.eta2.full, max: 4096 }));
  console.log(await cut(eta2, path(out, 'eta2.lo.glb'), { tris: TRIS.eta2.lo, max: LO_MAP, lo: true }));
}
