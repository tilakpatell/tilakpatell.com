// Today's X-wing file split by its wings, by where each face lies, so its wings can turn (foils.js) without a new
// file. Pure: positions and indices in, a part a face out. The file has its four wings in a few shared meshes; the
// models lane's cut (ordered from it, 7800807672 on #3001) will group them as parts, by this same rule, and the
// split in the game goes when it lands.
//
// The rule, in the file's own frame (nose −z, +y up, port +x): a face whose middle lies outside the hull's sides
// (|x| > FOIL_INSIDE: nothing of the hull reaches past 0.948) is its wing's: port or starboard by its side, upper
// or lower by y 0, where the shut wings touch. Everything else is the hull's.
//
// FOIL_INSIDE: the hull's half-width the split keeps
// splitByFoil(positions, index, { matrix }) → Int8Array, a face's part: −1 the hull, 0 … 3 a wing in foils.js's FOILS
//   order (upper port, lower port, upper starboard, lower starboard); `matrix` (16 numbers, column-major, as three's
//   Matrix4.elements) places the mesh in the file first
// facesOf(owner, index, part) → Uint32Array: that part's faces, as an index list (of the mesh's own vertices)

export const FOIL_INSIDE = 0.97;

const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

export function splitByFoil(positions, index = null, { matrix = I } = {}) {
  const m = matrix;
  const faces = index ? index.length / 3 : positions.length / 9;
  const owner = new Int8Array(faces);
  for (let f = 0; f < faces; f++) {
    let x = 0;
    let y = 0;
    for (let c = 0; c < 3; c++) {
      const v = (index ? index[f * 3 + c] : f * 3 + c) * 3;
      const px = positions[v];
      const py = positions[v + 1];
      const pz = positions[v + 2];
      x += m[0] * px + m[4] * py + m[8] * pz + m[12];
      y += m[1] * px + m[5] * py + m[9] * pz + m[13];
    }
    x /= 3;
    y /= 3;
    owner[f] = Math.abs(x) <= FOIL_INSIDE ? -1 : (x > 0 ? 0 : 2) + (y >= 0 ? 0 : 1);
  }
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
