// The stone’s unevenness, baked into its corners (the low tier’s: it wears
// no scanned texture, by design, and a room of flat colour read as a
// drawing of a room). Each vertex of a surface takes a tint from where it
// stands: a slow mottle of lighter and darker patches a few metres across,
// leaning warm in one and cool in the next, and the foot of a wall darker
// where the grime and the damp gather. It costs a colour a vertex and a
// multiply: no texture is read.
//
//   tintAt(x, y, z, { amp }) → a brightness, about 1 ± amp, the same for the same place
//   hueAt(x, y, z) → 0 … 1: how far a place leans warm (1) rather than cool (0)
//   tintColours(positions, normals, { amp, foot, from, k }) → r, g, b a vertex (Float32Array)
//     positions, normals: x, y, z a vertex; foot: how dark a wall’s foot goes (0: not at all),
//     from: the height its foot stands at (the darkening rises 1.6 m from it); k: the piece’s own
//     brightness over it all (so a board, a block or a wall is not quite the one beside it)
// Pure: arrays in, colours out.

// (a lattice point’s value: the same hash each run, so a room is the same room every visit)
const hash = (i, j, k) => {
  let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const ease = (t) => t * t * (3 - 2 * t);

// value noise, 0 … 1, smooth between the lattice’s points
function noise(x, y, z) {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [u, v, w] = [ease(x - i), ease(y - j), ease(z - k)];
  const lerp = (a, b, t) => a + (b - a) * t;
  const at = (a, b, c) => hash(i + a, j + b, k + c);
  return lerp(lerp(lerp(at(0, 0, 0), at(1, 0, 0), u), lerp(at(0, 1, 0), at(1, 1, 0), u), v), lerp(lerp(at(0, 0, 1), at(1, 0, 1), u), lerp(at(0, 1, 1), at(1, 1, 1), u), v), w);
}

// (two octaves: patches of about four metres, and a finer one of about one and a half over them)
// (value noise sits mostly near its middle: stretched, so the patches are patches, and held to ±1)
export const tintAt = (x, y, z, { amp = 0.14 } = {}) => 1 + amp * Math.max(-1, Math.min(1, ((noise(x * 0.26, y * 0.26, z * 0.26) * 0.7 + noise(x * 0.7 + 17, y * 0.7, z * 0.7) * 0.3) * 2 - 1) * 1.8));
export const hueAt = (x, y, z) => noise(x * 0.11 + 41, y * 0.11, z * 0.11 + 7);

const WARM = [1.05, 1.0, 0.93];
const COOL = [0.95, 0.99, 1.05];

export function tintColours(positions, normals, { amp = 0.14, foot = 0, from = 0, k = 1 } = {}) {
  const n = Math.floor(positions.length / 3);
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const [x, y, z] = [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]];
    let v = tintAt(x, y, z, { amp }) * k;
    // (a wall’s face, not its top: darker toward its foot)
    if (foot > 0 && Math.abs(normals?.[i * 3 + 1] ?? 0) < 0.5) v *= 1 - foot * (1 - ease(Math.min(1, Math.max(0, (y - from) / 1.6))));
    const h = hueAt(x, y, z);
    for (let c = 0; c < 3; c++) out[i * 3 + c] = v * (COOL[c] + (WARM[c] - COOL[c]) * h);
  }
  return out;
}
