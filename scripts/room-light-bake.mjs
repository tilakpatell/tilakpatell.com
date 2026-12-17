// A walked room's baked light: the lightmap from the room's own lamps, on a
// second UV set laid for each copy in its own shape (the rooms' boxes are
// stretched differently on each axis); curved meshes take the probes. The formats are on
// #3001 (7800610912, with 7800807008's changes); scripts/lib/room-light.mjs
// holds the parts with no file in them.
//
//   node scripts/room-light-bake.mjs unwrap <room>   the layout, its report and the bake's input, in the work folder
//
// Options: --input <folder> (the room exports, default <work>/rooms-input: bake-input/imperial-rooms/<date>/ on
// the bucket), --work <folder> (default C:/houdini-ships/light-bakes, or $SHIP_LIGHT_WORK), --texel <m> (0.02).
// The loader knows no ship: a room is its name, its folder and its signature.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MeshoptDecoder } from 'meshoptimizer';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { parseArgs } from './lib/args.mjs';
import { meshOf } from '../src/lib/light/roomSignature.js';
import { layoutRoom, roomSignature } from './lib/room-light.mjs';
import { bundle } from './ship-light-bake.mjs';

// the ladder's sizes: each room's finest is the smallest that holds it at the texel asked, at most 4,096
export const SIZES = [4096, 2048, 1024];

async function load(file) {
  const bytes = readFileSync(file);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.register(() => ({ name: 'EXT_texture_webp', loadTexture: async () => null }));
  const { scene } = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
  scene.updateMatrixWorld(true);
  return scene;
}

// The tour mesh a glTF node came from: the export tags each mesh it keeps with
// `userData.roomMesh` (its row in the sheet's `signatures`), which the glTF
// keeps as the node's extras. A mesh of several materials comes back as one
// mesh a material, each holding the whole corner list and its own triangles.
const tagOf = (o) => {
  for (let p = o; p; p = p.parent) if (Number.isInteger(p.userData?.roomMesh)) return p.userData.roomMesh;
  return null;
};

// a room's meshes in the tour's order, as the page signs them (src/lib/light/roomSignature.js's meshOf); a
// mesh the file split by material is joined again when the export tagged it
export function meshesOf(scene) {
  const found = [];
  scene.traverse((o) => o.isMesh && found.push(o));
  const tagged = found.every((o) => tagOf(o) !== null);
  const groups = new Map();
  found.forEach((o, i) => {
    const k = tagged ? tagOf(o) : `file:${i}`;
    groups.set(k, [...(groups.get(k) ?? []), o]);
  });
  const keys = tagged ? [...groups.keys()].sort((x, y) => x - y) : [...groups.keys()];
  return keys.map((k) => {
    const parts = groups.get(k);
    const first = meshOf(parts[0]);
    for (const o of parts.slice(1)) {
      if (o.geometry.attributes.position.count !== parts[0].geometry.attributes.position.count) throw new Error(`mesh ${k}: its pieces hold different corners`);
    }
    const index = parts.every((o) => o.geometry.index) ? Uint32Array.from(parts.flatMap((o) => Array.from(o.geometry.index.array))) : first.index;
    return { name: parts[0].name, positions: first.positions, index, copies: first.copies, tag: tagged ? k : null, pieces: parts.length };
  });
}

// the rows the export signed on the tour's own meshes (`signatures` in <room>.json), when it did and they fit
export function rowsFrom(sheet, meshes) {
  const rows = sheet?.signatures;
  if (!Array.isArray(rows)) return { rows: null, why: 'the export wrote no signatures' };
  if (rows.length !== meshes.length) return { rows: null, why: `${rows.length} signed meshes, ${meshes.length} in the file` };
  for (let i = 0; i < rows.length; i++) {
    const [r, m] = [rows[i], meshes[i]];
    if (r.vertices !== m.positions.length / 3 || r.copies !== m.copies.length)
      return { rows: null, why: `mesh ${i}: the file’s corners or copies are not the tour’s` };
  }
  return { rows, why: null };
}

async function doUnwrap(room, { input, work, texel }) {
  const scene = await load(join(input, `${room}.glb`));
  const meshes = meshesOf(scene);
  const t0 = Date.now();
  let made = null;
  for (const size of [...SIZES].reverse()) {
    try {
      made = layoutRoom(meshes, { size, cell: 2, gap: 2 });
    } catch (e) {
      // (too many charts for their gutters at this size: the next one up)
      if (size === SIZES[0]) throw e;
      continue;
    }
    if (made.report.metresPerTexel <= texel * 1.001 || size === SIZES[0]) break;
  }
  const seconds = (Date.now() - t0) / 1000;
  // (the tour's own numbers, signed at export, are what the page compares: the file's are rebuilt from 32-bit
  // moves, turns and scales and can stray past the signature's tolerance on a long turned piece)
  const sheet = existsSync(join(input, `${room}.json`)) ? JSON.parse(readFileSync(join(input, `${room}.json`), 'utf8')) : null;
  const exported = rowsFrom(sheet, meshes);
  const fromFile = roomSignature(meshes);
  const rows = exported.rows ?? fromFile.meshes;
  const signature = exported.rows ? null : fromFile.signature;
  if (!exported.rows) console.warn(`${room}: signed from the file, not the tour (${exported.why}): the page may refuse it`);
  const dir = join(work, 'rooms', room);
  mkdirSync(dir, { recursive: true });
  const r = made.report;
  writeFileSync(
    join(dir, 'layout.json'),
    JSON.stringify(
      {
        room,
        signature,
        signedAt: exported.rows ? 'export' : 'file',
        size: r.size,
        metresPerTexel: r.metresPerTexel,
        report: { ...r, seconds },
        meshes: rows.map((row, i) => ({ ...row, light: made.meshes[i].light, share: Math.round(made.meshes[i].share * 1000) / 1000 })),
      },
      null,
      1,
    ),
  );
  // every lightmapped copy's corners in order, mesh by mesh: the rows' vertices × copies say where each starts
  const uv = made.meshes.flatMap((m) => m.uv ?? []);
  const all = new Float32Array(uv.reduce((n, u) => n + u.length, 0));
  uv.reduce((at, u) => (all.set(u, at), at + u.length), 0);
  writeFileSync(join(dir, 'uv1.bin'), bundle({ room, signature }, { uv: all }));
  const area = (a) => `${Math.round(a)} m²`;
  console.log(
    `${room}: ${meshes.length} meshes (${r.maps} lightmapped, ${r.copies} copies, ${area(r.mapArea)}; ${r.probes} on probes, ${area(r.probeArea)}); ` +
      `${r.charts} charts in ${r.size}² at ${(r.metresPerTexel * 100).toFixed(2)} cm a texel, ${(r.fill * 100).toFixed(1)}% filled, ${r.overlap} texels overlapping; ${seconds.toFixed(1)} s`,
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command, room] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const opts = parseArgs(process.argv.slice(2));
  const work = opts.work ?? process.env.SHIP_LIGHT_WORK ?? 'C:/houdini-ships/light-bakes';
  const input = opts.input ?? join(work, 'rooms-input');
  if (!room) throw new Error('which room?');
  if (command === 'unwrap') await doUnwrap(room, { input, work, texel: Number(opts.texel ?? 0.02) });
  else throw new Error(`unwrap: not ${command}`);
}
