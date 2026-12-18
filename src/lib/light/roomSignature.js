// A baked room's signature: one function, imported by the bake
// (scripts/lib/room-light.mjs) and by the page that loads the bake
// (src/lib/three/roomLight.js), so a room built differently from its bake is
// refused and a room built the same is never refused (#3001, 7800807008).
//
// Each mesh signs its numbers in the room's own frame: its corners, its
// index, and each copy's 16-number matrix. A number is read in whole
// millimetres. Rounding alone would split two builds whose numbers differ by
// a hair where a number sits on a half millimetre (another browser's sine,
// one float32 step), and no rule that knows only the number can avoid every
// such edge. So the bake, which has the true numbers, writes down which way
// each number within BAND + TOLERANCE of an edge rounds (`hints`, about 1.4%
// of them), and the page follows the hint for a number it finds within BAND,
// and rounds any other. The bake's own signature is then plain rounding, and
// the page's agrees with it: a number the page finds clear of BAND lies on the
// same side of the half as the bake's, and one it finds within BAND has its
// hint, because the bake's number is within TOLERANCE of it. So two builds
// whose numbers all agree within TOLERANCE always sign the same.
//
//   sign({ positions, index, copies }, hints?) → 8 hex digits   (the page: hints from the bake's sheet)
//   signWithHints({ positions, index, copies }) → { signature, hints }   (the bake)
//   meshOf(object, roomInverse?) → { positions, index, copies }   what `sign` reads, from a three.js mesh as built
//                                          (read by duck type: its corners through getX, so a compressed or interleaved
//                                          one gives metres; each copy's matrix in the room's frame). The export, the
//                                          page and the proof all call it, so the three read the same numbers.
//   inRoom(roomInverse, matrix) → matrix   a 4 × 4 product, column-major as three keeps them: a copy's world matrix
//                                          in the room's frame, given the inverse of the room's own
//
// Pure: no three.js. `copies` is a list of 16-number arrays; a mesh drawn
// once has one. `hints` lists, in order, the places in the mesh's numbers
// (corners, then index, then copies) that the bake rounded up while within
// BAND + TOLERANCE of an edge.

export const MM = 1000; // numbers a metre
export const BAND = 0.01; // of a millimetre either side of a half: the page follows the bake's hint for a number this close
export const TOLERANCE = 0.004; // of a millimetre: builds this close always agree (under BAND: 4 µm, a float32 step at 32 m)

const FNV = 0x811c9dc5;
const mix = (h, v) => Math.imul(h ^ (v | 0), 0x01000193) >>> 0;

// each number of a mesh, in the order signed: corners, index, copies
function walk({ positions, index, copies }, visit) {
  let k = 0;
  for (let i = 0; i < positions.length; i++) visit(positions[i] * MM, k++, false);
  if (index) for (let i = 0; i < index.length; i++) visit(index[i], k++, true);
  for (const m of copies) for (let i = 0; i < 16; i++) visit(m[i] * MM, k++, false);
}

const header = ({ positions, index, copies }) => mix(mix(mix(FNV, positions.length), index ? index.length : -1), copies.length);

export function sign(mesh, hints = []) {
  const up = new Set(hints);
  let h = header(mesh);
  walk(mesh, (x, k, whole) => {
    if (whole) h = mix(h, x);
    else {
      const f = Math.floor(x);
      h = mix(h, Math.abs(x - f - 0.5) < BAND ? f + (up.has(k) ? 1 : 0) : Math.round(x));
    }
  });
  return h.toString(16).padStart(8, '0');
}

export function signWithHints(mesh) {
  const hints = [];
  walk(mesh, (x, k, whole) => {
    if (whole) return;
    const f = Math.floor(x);
    if (Math.abs(x - f - 0.5) < BAND + TOLERANCE && Math.round(x) > f) hints.push(k);
  });
  return { signature: sign(mesh, hints), hints };
}

export function inRoom(a, b) {
  const out = new Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) out[4 * c + r] = a[r] * b[4 * c] + a[4 + r] * b[4 * c + 1] + a[8 + r] * b[4 * c + 2] + a[12 + r] * b[4 * c + 3];
  }
  return out;
}

export function meshOf(object, roomInverse = null) {
  const { geometry } = object;
  const p = geometry.attributes.position;
  const positions = new Float64Array(3 * p.count);
  for (let i = 0; i < p.count; i++) {
    positions[3 * i] = p.getX(i);
    positions[3 * i + 1] = p.getY(i);
    positions[3 * i + 2] = p.getZ(i);
  }
  const index = geometry.index ? geometry.index.array : null;
  const world = object.matrixWorld.elements;
  const place = (m) => (roomInverse ? inRoom(roomInverse, m) : Array.from(m));
  const copies = [];
  if (object.isInstancedMesh) {
    const all = object.instanceMatrix.array;
    for (let i = 0; i < object.count; i++) copies.push(place(inRoom(world, all.subarray(16 * i, 16 * i + 16))));
  } else copies.push(place(world));
  return { positions, index, copies };
}
