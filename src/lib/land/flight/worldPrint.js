// A world's print: hashes of the fields that make it, so two machines, two threads or two versions
// can be compared in a word each (docs/decisions/2026-12-16-one-world-per-seed.md). A world is a
// function of its key and its generator's version; its print moves only when one of them does.
//
// The directions it reads are a grid on the cube, n × n a face, made with + − × ÷ and √ alone, so
// every JavaScript engine asks the same points. The heights there are another matter until the ground
// takes its sin, exp and the rest from one module of its own: Chromium 158 and Node 22 differ in their
// last bit (about 2e-9 m at one point in nine), so a height print is one engine version's.
// Each field is hashed as its exact bytes (a height as its float64, little-endian), FNV-1a, eight hex
// digits.
//
// Pure: runs in Node, a page and a worker.
//
//   PRINT_FACES → the six faces' frames, [normal, u, v]
//   printDirections(n = 12) → Float64Array of 6 × n × n unit directions, x y z in turn
//   fnv(bytes, h?) → the FNV-1a hash of a Uint8Array (continued from h), as an unsigned number
//   worldPrint(spec, { n = 12, map = [32, 16] }) → { heights, map } as eight hex digits each:
//     heights: the ground a ship touches (./hosted.js's heightOn at footprint 0, what collision reads)
//     map: the planet's map from orbit at that size (./orbitMap.js's bakeOrbitMap: colour, biome, relief)
import { heightOn } from './hosted.js';
import { bakeOrbitMap } from './orbitMap.js';

export const PRINT_FACES = Object.freeze([
  [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
  [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
  [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
]);

export function printDirections(n = 12) {
  const out = new Float64Array(6 * n * n * 3);
  let k = 0;
  for (const [c, u, v] of PRINT_FACES)
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const a = ((i + 0.5) / n) * 2 - 1, b = ((j + 0.5) / n) * 2 - 1;
        const x = c[0] + u[0] * a + v[0] * b, y = c[1] + u[1] * a + v[1] * b, z = c[2] + u[2] * a + v[2] * b;
        const l = Math.sqrt(x * x + y * y + z * z);
        out[k++] = x / l; out[k++] = y / l; out[k++] = z / l;
      }
  return out;
}

export function fnv(bytes, h = 0x811c9dc5) {
  for (let i = 0; i < bytes.length; i++) h = Math.imul(h ^ bytes[i], 0x01000193);
  return h >>> 0;
}

const hex = (h) => h.toString(16).padStart(8, '0');

function heightsOf(hosted, dirs) {
  const bytes = new Uint8Array((dirs.length / 3) * 8), view = new DataView(bytes.buffer);
  for (let i = 0; i < dirs.length; i += 3) view.setFloat64((i / 3) * 8, heightOn(hosted, [dirs[i], dirs[i + 1], dirs[i + 2]], 0), true);
  return bytes;
}

export function worldPrint(spec, { n = 12, map = [32, 16] } = {}) {
  if (!spec?.hosted) throw new Error('worldPrint: a round world with Astra’s ground (spec.hosted)');
  const m = bakeOrbitMap(spec, { width: map[0], height: map[1] });
  return {
    heights: hex(fnv(heightsOf(spec.hosted, printDirections(n)))),
    map: hex(fnv(m.relief, fnv(m.biome, fnv(m.rgba)))),
  };
}
