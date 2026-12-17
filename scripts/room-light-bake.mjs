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

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Matrix4 } from 'three';
import { MeshoptDecoder } from 'meshoptimizer';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { parseArgs } from './lib/args.mjs';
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

// a room's meshes in its scene's order, each in its own frame with its copies' world matrices
export function meshesOf(scene) {
  const out = [];
  const m = new Matrix4();
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const p = o.geometry.attributes.position;
    const positions = new Float32Array(3 * p.count);
    for (let i = 0; i < p.count; i++) positions.set([p.getX(i), p.getY(i), p.getZ(i)], 3 * i);
    const index = o.geometry.index ? Uint32Array.from(o.geometry.index.array) : null;
    const copies = [];
    if (o.isInstancedMesh) {
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m);
        copies.push(m.clone().premultiply(o.matrixWorld).elements.slice());
      }
    } else copies.push(o.matrixWorld.elements.slice());
    out.push({ name: o.name, positions, index, copies, object: o });
  });
  return out;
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
  const { signature, meshes: rows } = roomSignature(meshes);
  const dir = join(work, 'rooms', room);
  mkdirSync(dir, { recursive: true });
  const r = made.report;
  writeFileSync(
    join(dir, 'layout.json'),
    JSON.stringify(
      {
        room,
        signature,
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
