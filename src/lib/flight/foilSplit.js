// Today's X-wing file split by its wings, a whole piece at a time, so its wings can turn (foils.js) without a new
// file. Pure: positions and indices in, a part a face out. The file has its four wings in a few shared meshes; the
// models lane's cut (ordered from it, 7800807672 on #3001) can group them by this same rule, and the split in the
// game goes when it lands.
//
// The rule, in the file's own frame (nose −z, +y up, port +x): faces that share a corner are one piece, the corners
// matched by their place and not their index (a GLB doubles them at its seams), and a piece moves whole. A piece
// whose middle (its box's) lies past |x| FOIL_INSIDE is its wing's: port or starboard by its side, upper or lower
// by its middle's height. Measured on xwing.glb (the models manager, #3001), this takes the four wing plates, the
// four pieces beside the roots (x 0.964 … 1.205) and the six small pieces at the back that cross y 0, each whole.
// Each wing also has an inner half inside the hull (x 0.05 … 0.970), in the wings' own material: in a mesh of that
// material (`inner`), a piece inside the hull and off the middle is its wing's inner half, k + INNER. It turns with
// its wing where the hinge is inboard of the root (lib/three/foilRig.js decides).
//
// FOIL_INSIDE: past it, a piece's middle is a wing's
// INNER: what a wing's number is offset by for its inner half
// piecesOf(positions, index, { matrix }) → { piece: Int32Array (a face's piece), count }
// splitByFoil(positions, index, { matrix, inner }) → Int8Array, a face's part: −1 the hull, 0 … 3 a wing in foils.js's
//   FOILS order (upper port, lower port, upper starboard, lower starboard), INNER + k its inner half; `matrix`
//   (16 numbers, column-major, as three's Matrix4.elements) places the mesh in the file first
// facesOf(owner, index, part) → Uint32Array: that part's faces, as an index list (of the mesh's own vertices)

export const FOIL_INSIDE = 0.96;
export const INNER = 4;
const MIDDLE = 0.04; // (inside the hull, a piece this near the middle is the hull's, whatever its material)
const WELD = 1e4; // (corners within a ten-thousandth of a unit are one)

const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

export function piecesOf(positions, index = null) {
  const verts = positions.length / 3;
  const faces = index ? index.length / 3 : verts / 3;
  // (each vertex its corner, by place)
  const corner = new Int32Array(verts);
  const seen = new Map();
  for (let v = 0; v < verts; v++) {
    const key = `${Math.round(positions[v * 3] * WELD)},${Math.round(positions[v * 3 + 1] * WELD)},${Math.round(positions[v * 3 + 2] * WELD)}`;
    let c = seen.get(key);
    if (c === undefined) seen.set(key, (c = seen.size));
    corner[v] = c;
  }
  const up = new Int32Array(seen.size);
  for (let i = 0; i < up.length; i++) up[i] = i;
  const find = (x) => {
    while (up[x] !== x) x = up[x] = up[up[x]];
    return x;
  };
  const vert = (f, c) => (index ? index[f * 3 + c] : f * 3 + c);
  for (let f = 0; f < faces; f++) {
    const a = find(corner[vert(f, 0)]);
    for (let c = 1; c < 3; c++) {
      const b = find(corner[vert(f, c)]);
      if (b !== a) up[b] = a;
    }
  }
  const named = new Map();
  const piece = new Int32Array(faces);
  for (let f = 0; f < faces; f++) {
    const r = find(corner[vert(f, 0)]);
    let p = named.get(r);
    if (p === undefined) named.set(r, (p = named.size));
    piece[f] = p;
  }
  return { piece, count: named.size };
}

export function splitByFoil(positions, index = null, { matrix = I, inner = false } = {}) {
  const m = matrix;
  const { piece, count } = piecesOf(positions, index);
  // each piece's box in the file's frame
  const lo = new Float64Array(count * 2).fill(Infinity);
  const hi = new Float64Array(count * 2).fill(-Infinity);
  for (let f = 0; f < piece.length; f++) {
    const p = piece[f] * 2;
    for (let c = 0; c < 3; c++) {
      const v = (index ? index[f * 3 + c] : f * 3 + c) * 3;
      const px = positions[v];
      const py = positions[v + 1];
      const pz = positions[v + 2];
      const x = m[0] * px + m[4] * py + m[8] * pz + m[12];
      const y = m[1] * px + m[5] * py + m[9] * pz + m[13];
      if (x < lo[p]) lo[p] = x;
      if (x > hi[p]) hi[p] = x;
      if (y < lo[p + 1]) lo[p + 1] = y;
      if (y > hi[p + 1]) hi[p + 1] = y;
    }
  }
  const part = new Int8Array(count);
  for (let p = 0; p < count; p++) {
    const x = (lo[p * 2] + hi[p * 2]) / 2;
    const y = (lo[p * 2 + 1] + hi[p * 2 + 1]) / 2;
    const k = (x > 0 ? 0 : 2) + (y >= 0 ? 0 : 1);
    part[p] = Math.abs(x) > FOIL_INSIDE ? k : inner && Math.abs(x) > MIDDLE ? INNER + k : -1;
  }
  const owner = new Int8Array(piece.length);
  for (let f = 0; f < piece.length; f++) owner[f] = part[piece[f]];
  return owner;
}

export function facesOf(owner, index, part) {
  let n = 0;
  for (let f = 0; f < owner.length; f++) if (owner[f] === part) n++;
  const out = new Uint32Array(n * 3);
  let k = 0;
  for (let f = 0; f < owner.length; f++) {
    if (owner[f] !== part) continue;
    for (let c = 0; c < 3; c++) out[k++] = index ? index[f * 3 + c] : f * 3 + c;
  }
  return out;
}
