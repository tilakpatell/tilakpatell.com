// An Imperial hull found on Sketchfab (CC BY) brought into the Imperial
// fleet's frame at full detail: its glTF (the download whose maps are the
// author's own size; the GLB download's are cut to 1,024) put nose +Z, up +Y,
// at the hull it replaces' nose-to-tail length (scripts/lib/imperial-hull.mjs),
// its materials named as the fleet reads them (`hull`, `solar`, `viewport`),
// cut to at most `--tris` triangles and its maps written as WebP at their own
// size (colour up to `--tex`, data maps up to half of it) (scripts/gen3d/web.mjs's webReady), into
// public/models/imperial-hd/<name>.glb. The fleet lane wires it in and
// credits it.
//
//   node scripts/sketchfab-imperial.mjs <scene.gltf> <name> --rename Wings=solar,Cockpit=hull,Glass=viewport [--yaw 0] [--tris 300000] [--tex 4096] [--rough 0.45,0.9] [--lamps] [--metal 0.2] [--grey 0.47] [--sat 0.15] [--glass-from <source.glb> --glass DarkWindow]
//
// Nothing here talks to Sketchfab: the download is made by hand or with the
// site's token (scripts/sketchfab-scout.mjs finds the candidates).

import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { io, webReady } from './gen3d/web.mjs';
import sharp from 'sharp';
import { SIZE, glassFrom, painted, shape } from './lib/imperial-hull.mjs';
import { OUT, HULLS } from './meshy-imperial.mjs';

const [src, name, ...rest] = process.argv.slice(2);
const opt = (k, d) => (rest.includes(`--${k}`) ? rest[rest.indexOf(`--${k}`) + 1] : d);
// (a ship outside the TIEs: --length <m> --node "<top node>" --out <dir under public/models>)
const length = Number(opt('length', SIZE[name]?.[2] ?? 0));
if (!src || !length) throw new Error(`usage: <scene.gltf> <${Object.keys(SIZE).join('|')}> --rename A=hull,… | <name> --length <m> --node <top> --out <dir>`);
const renames = Object.fromEntries((opt('rename', '') || '').split(',').filter(Boolean).map((p) => p.split('=')));

const doc = await (await io()).read(src);
for (const m of doc.getRoot().listMaterials()) if (renames[m.getName()]) m.setName(renames[m.getName()]);
// (--glass-from <source.glb> --glass A,B: a retexture's merged glass given
// back from the source mesh's own glass faces, ./lib/imperial-hull.mjs;
// with --keep each as its own source material, so a lamp keeps its glow and
// the name the galaxy lights it by)
if (opt('glass-from')) console.log(`glass: ${glassFrom(doc, await (await io()).read(opt('glass-from')), opt('glass', 'DarkWindow').split(','), { keep: rest.includes('--keep') })} triangles`);
// (a retexture's one painted material comes unnamed: it is the hull)
for (const m of doc.getRoot().listMaterials()) if (!m.getName()) m.setName('hull');
const { size } = shape(doc, HULLS[name]?.name ?? opt('node', name), name, { yaw: Number(opt('yaw', 0)), length });
// (--rough lo,hi: the author's roughness remapped so the paint reads matte
// under the galaxy's light, ./lib/imperial-hull.mjs's painted)
const [lo, hi] = (opt('rough', '') || '').split(',').map(Number);
if (hi) console.log(`roughness ${lo}–${hi} on ${await painted(doc, sharp, { lo, hi, lamps: rest.includes('--lamps'), metal: Number(opt('metal', 1)), grey: Number(opt('grey', 0)), sat: Number(opt('sat', 1)) })} maps`);
const tex = Number(opt('tex', 4096));
// (webReady writes the data maps at half `tex`, and only ever shrinks a map:
// at 4,096 a 2,048 normal map keeps its full size)
const native = Math.max(0, ...doc.getRoot().listTextures().map((t) => Math.max(...(t.getSize() ?? [0, 0]))));
const { before, after } = await webReady(doc, { tris: Number(opt('tris', 300000)), tex });
const dir = opt('out') ? join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'models', opt('out')) : OUT;
await mkdir(dir, { recursive: true });
await (await io()).write(join(dir, `${name}.glb`), doc);
console.log(`${name}: ${Math.round(before)} → ${Math.round(after)} triangles, maps up to ${native} (colour ≤ ${tex}, data ≤ ${tex / 2}), ${size.map((v) => v.toFixed(2)).join(' × ')} m`);
