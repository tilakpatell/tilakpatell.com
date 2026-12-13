// A station inside's kit from Quaternius's Modular Sci-Fi MegaKit (CC0;
// docs/assets/quaternius.md): its walls and the rows over them, its floor's
// and ceiling's tiles, the pillars, the doorways and their leaves, the windows,
// the rails, a terminal and a stack of crates, one GLB a station family, whose
// pieces share the kit's trim sheets, so every wall is sharp at any size and
// the graphics chip holds each map once. A family has its own wall, row, floor,
// colours (the kit's grey, blue or red variants of its sheets) and the light of
// its strips (its first sheet's detail mask, glowing in the family's colour);
// the rest is the same at every station. The pad, the stalls and the bar stay
// the family's Meshy models (scripts/meshy-interiors.mjs).
//
// Each piece is a node named for it, turned so its face looks down +z, as
// insideDress.js's partsOf finds it (its foot's middle at the origin, wherever
// the model had it). Two cuts, both KTX2 (UASTC, scripts/ktx2.mjs's encoder):
// `kit-<family>.glb` with the sheets' full 2,048 for the high and ultra levels,
// `kit-<family>lo.glb` at 1,024 for the rest, the roughness maps, the strips'
// light and the window's padding at half each (the eye reads a sheet's colour
// and relief sharp, not its roughness). As WebP a 2,048 map is 22 MB on the
// chip, the kit's 320 MB; as KTX2 the full kit is about 50 MB, half what one
// family's Meshy kit took at 1,024.
//
//   node scripts/inside-megakit.mjs [--from <the kit's glTF folder>] [--family own] [--cut lo] [--dry]
//
// The kit is fetched once into lab/assets/scifi-megakit/ (git-ignored): from
// OpenGameArt (https://opengameart.org/content/modular-sci-fi-megakit), its
// sha256 the bucket's (scripts/r2-packs.json), its glTF folders with the
// Textures/ folder's maps beside them.
//
//   FAMILIES: { [family]: { wall, panel, floor, colours: { [the kit's map]: its variant }, glow: [r, g, b] } }
//   SHARED:   { [piece]: [{ model, at?: [x, y, z], turn?: radians about y, flip?: true }] }
//   piecesOf(family) → { [piece]: [{ model, at?, turn?, flip? }] }

import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRTextureBasisu } from '@gltf-transform/extensions';
import { dedup, mergeDocuments, meshopt, prune, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { existsSync } from 'node:fs';
import { mkdir, readFile, stat } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { encodeImage, roleOf } from './ktx2.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FROM = join(ROOT, 'lab/assets/scifi-megakit/Modular SciFi MegaKit[Standard]/glTF');
const OUT = join(ROOT, 'public/models/universe/inside');
const QUARTER = Math.PI / 2;
const DIRS = ['Walls', 'Columns', 'Platforms', 'Props'];
// the maps' sizes by cut
export const CUTS = Object.freeze({ '': 2048, lo: 1024 });
// the kit's metal as painted metal: its sheets' metalness scaled to this
const METAL = 0.35;
// the maps at half the cut's size, as well as every roughness map (their names)
const HALF = /PaddedWall|DetailMask/;
// the glass, an opaque grey in the kit: a window to space is seen through, faintly blue
const GLASS = [0.62, 0.78, 0.9, 0.16];

// (the kit's sheets come in its red; a family's are its own)
const GREY = { T_Trim_01_BaseColor_Red: 'T_Trim_01_BaseColor', T_Trim_02_BaseColor_Red: 'T_Trim_02_BaseColor' };
export const FAMILIES = Object.freeze({
  // the universe's own: grey plate, its strips blue
  own: { wall: 'WallAstra_Straight', panel: 'TopPlastic_Straight', floor: 'Platform_Squares', colours: GREY, glow: [0.31, 0.71, 1] },
  // Rick and Morty's: the blue sheet, its strips a lab's green
  rm: { wall: 'WallBand_Straight', panel: 'TopCables_Straight', floor: 'Platform_Metal2', colours: { ...GREY, T_Trim_02_BaseColor_Red: 'T_Trim_02_BaseColor_Blue' }, glow: [0.45, 0.95, 0.55] },
  // Star Wars': the red sheets as they come, an Imperial red in its strips
  sw: { wall: 'WallAstra_Straight_Divided', panel: 'TopAstra_Straight', floor: 'Platform_DarkPlates', colours: {}, glow: [1, 0.3, 0.22] },
});

// (a wall in the kit is four metres along z, its face to +x: a quarter turn back puts it along x, facing +z)
const wall = (model) => [{ model, turn: -QUARTER }];
export const SHARED = Object.freeze({
  pillar: [{ model: 'Column_Simple' }],
  doorway: [{ model: 'Door_Frame_Square' }],
  leaf: [{ model: 'Door_Metal' }],
  window: wall('WallWindow_Straight'),
  // (the kit's rail runs along z: a quarter turn puts it along x)
  rail: [{ model: 'Prop_Rail_4', turn: -QUARTER }],
  ceiling: [{ model: 'Platform_DarkPlates', flip: true }],
  // (its screen looks down +z already, tipped up to whoever stands at it)
  terminal: [{ model: 'Prop_Computer' }],
  // (a big crate and a small, another small on the big: the kit's crates stand on their middles)
  crates: [
    { model: 'Prop_Crate4', at: [-0.62, 0.56, 0] },
    { model: 'Prop_Crate3', at: [0.6, 0.5, 0.04], turn: 0.18 },
    { model: 'Prop_Crate3', at: [-0.66, 1.62, -0.02], turn: -0.12 },
  ],
});

export function piecesOf(family) {
  const f = FAMILIES[family];
  if (!f) throw new Error(`no family ${family}`);
  // (the row over a wall: the kit's tops are two metres, from three to five; stood on the floor)
  return { wall: wall(f.wall), panel: [{ model: f.panel, turn: -QUARTER, at: [0, -3, 0] }], floor: [{ model: f.floor }], ...SHARED };
}

function pathOf(from, model) {
  for (const d of DIRS) {
    const p = join(from, d, `${model}.gltf`);
    if (existsSync(p)) return p;
  }
  throw new Error(`no ${model}.gltf under ${from}`);
}

// (two quaternions, a then b)
function mul(a, b) {
  const [ax, ay, az, aw] = a;
  const [bx, by, bz, bw] = b;
  return [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz];
}

const stem = (uri) => basename(uri ?? '').replace(/\.[a-z0-9]+$/i, '');

// (`pieces`: a kit of another's choosing from the same folders, in the family's colours: scripts/home-terminal-kit.mjs)
export async function buildKit({ from = FROM, family = 'own', size = CUTS[''], log = console.log, pieces = piecesOf(family), name = `kit-${family}` } = {}) {
  await MeshoptEncoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
  const doc = new Document();
  doc.createBuffer();
  const scene = doc.createScene('kit');
  doc.getRoot().setDefaultScene(scene);
  for (const [pieceName, parts] of Object.entries(pieces)) {
    const piece = doc.createNode(pieceName);
    scene.addChild(piece);
    for (const { model, at = [0, 0, 0], turn = 0, flip = false } of parts) {
      const src = await io.read(pathOf(from, model));
      const map = mergeDocuments(doc, src);
      const theirs = map.get(src.getRoot().getDefaultScene() ?? src.getRoot().listScenes()[0]);
      const holder = doc.createNode(model).setTranslation(at);
      // (a turn about y, then a flip over x for a tile that faces down)
      const qy = [0, Math.sin(turn / 2), 0, Math.cos(turn / 2)];
      holder.setRotation(flip ? mul(qy, [1, 0, 0, 0]) : qy);
      for (const child of theirs.listChildren()) holder.addChild(child);
      theirs.dispose();
      piece.addChild(holder);
    }
  }
  const textures = join(from, '..', 'Textures');
  const { colours, glow } = FAMILIES[family];
  // the family's colours: a sheet swapped for its variant
  for (const t of doc.getRoot().listTextures()) {
    const to = colours[stem(t.getURI())];
    if (to) t.setImage(new Uint8Array(await readFile(join(textures, `${to}.png`)))).setURI(`${to}.png`).setName(to);
  }
  // the strips' light: the first sheet's detail mask, in the family's colour
  const mask = doc.createTexture('T_Trim_01_DetailMask').setImage(new Uint8Array(await readFile(join(textures, 'T_Trim_01_DetailMask.png')))).setMimeType('image/png').setURI('T_Trim_01_DetailMask.png');
  for (const m of doc.getRoot().listMaterials()) {
    const name = m.getName();
    if (name === 'M_Glass') m.setAlphaMode('BLEND').setBaseColorFactor(GLASS).setRoughnessFactor(0.05).setMetallicFactor(0);
    // (the sheets are bare metal, made for a level's reflection captures: a station's inside reflects
    // the space round the map, near black, so they're painted metal here, lit by the room's own lights)
    else if (m.getMetallicRoughnessTexture()) m.setMetallicFactor(METAL);
    if (/^MI_Trim_01/.test(name)) m.setEmissiveTexture(mask).setEmissiveFactor(glow);
    // (a terminal's screen lit: its picture its own light)
    else if (name === 'M_Decal_Screen') m.setEmissiveTexture(m.getBaseColorTexture()).setEmissiveFactor([0.85, 0.85, 0.85]);
  }
  // (one buffer, the textures and materials the pieces share held once)
  for (const b of doc.getRoot().listBuffers().slice(1)) b.dispose();
  for (const a of doc.getRoot().listAccessors()) a.setBuffer(doc.getRoot().listBuffers()[0]);
  await doc.transform(dedup(), prune(), weld(), textureCompress({ encoder: sharp, targetFormat: 'png', resize: [size, size] }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  // the maps to KTX2: UASTC, a data map linear (its role, as the material uses it)
  const slots = new Map();
  for (const m of doc.getRoot().listMaterials())
    for (const [slot, tex] of [['baseColor', m.getBaseColorTexture()], ['emissive', m.getEmissiveTexture()], ['normal', m.getNormalTexture()], ['metallicRoughness', m.getMetallicRoughnessTexture()], ['occlusion', m.getOcclusionTexture()]])
      if (tex) slots.set(tex, [...(slots.get(tex) ?? []), slot]);
  doc.createExtension(KHRTextureBasisu).setRequired(true);
  for (const [tex, used] of slots) {
    const role = roleOf(used);
    // (what the eye reads sharp is a sheet's colour and its relief: its roughness, the strips' light
    // and the window's padding are half that, a quarter the bytes)
    const half = role === 'arm' || HALF.test(tex.getName());
    const image = half ? await sharp(Buffer.from(tex.getImage())).resize(size / 2, size / 2).png().toBuffer() : Buffer.from(tex.getImage());
    const { ktx2 } = await encodeImage(image, { role });
    tex.setImage(new Uint8Array(ktx2)).setMimeType('image/ktx2').setURI('');
  }
  const tris = doc.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + (p.getIndices()?.getCount() ?? 0) / 3, 0), 0);
  log(`${name}: ${Object.keys(pieces).length} pieces, ${slots.size} maps at ${size}, ${tris} triangles`);
  return { doc, io };
}

async function main() {
  const args = process.argv.slice(2);
  const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
  const from = opt('--from') ?? FROM;
  if (!existsSync(from)) throw new Error(`the kit isn't at ${from}: fetch it (docs/assets/quaternius.md)`);
  await mkdir(OUT, { recursive: true });
  for (const family of opt('--family') ? [opt('--family')] : Object.keys(FAMILIES))
    for (const [cut, size] of Object.entries(CUTS)) {
      if (opt('--cut') != null && opt('--cut') !== cut) continue;
      const { doc, io } = await buildKit({ from, family, size });
      if (args.includes('--dry')) continue;
      const file = join(OUT, `kit-${family}${cut}.glb`);
      await io.write(file, doc);
      console.log(`${file}: ${((await stat(file)).size / 1048576).toFixed(2)} MiB`);
    }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
