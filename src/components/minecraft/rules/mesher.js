// Minecraft, the mesher: one 16-high section of a chunk into the quads the
// scene draws, in three passes (opaque blocks; cutouts, whose texels are
// either there or not: leaves, glass, plants; and water, see-through).
// It runs in the worker, so what comes out is typed arrays, no three.js.
//
// A face is drawn only where it can be seen: toward air, a cutout, a liquid
// or the open edge of a chunk that isn't loaded yet (drawn, so the edge of
// the world isn't a hole; the face goes when the neighbour arrives and the
// section is meshed again). Each corner carries the game's "smooth
// lighting" ambient occlusion: of the three blocks round the corner on the
// face's side, two edges both solid make it darkest (0), otherwise it's
// 3 − how many are solid. The quad is split along the diagonal that keeps
// the shading from creasing, as the game does.
//
// A vertex is six 16-bit numbers (12 bytes):
//   x, y, z     in sixteenths of a block within the chunk (x, z 0–256; y
//               0–4096, the height in the column, so a column’s sections
//               join into one mesh by laying their arrays end to end), so a
//               lowered water surface or a plant's inset sits exactly
//   layer       the texture's layer in the block texture array
//   face | ao << 3 | tint << 5 | light << 8
//               face 0–5 top, bottom, north (−z), south (+z), east (+x),
//               west (−x), 6 a plant's cross; ao 0–3; tint, rules/blocks'
//               TINTS; light, the cell's sky << 4 | block
//   u | v << 5  the texel corner, in sixteenths (v down the image)
// Four vertices a quad, wound outward; the scene's one shared index buffer
// draws each as (0 1 2) (0 2 3).

import { BLOCKS, TINTS, byName } from './blocks.js';
import { index } from './chunk.js';

export const FACE = { top: 0, bottom: 1, north: 2, south: 3, east: 4, west: 5, cross: 6 };
export const STRIDE = 6;
const NAMES = ['top', 'bottom', 'north', 'south', 'east', 'west'];

// the cube's faces: their outward step, their corners (unit cube, wound
// outward) and each corner's texel (u right, v down the image)
const CUBE = [
  { d: [0, 1, 0], c: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]], uv: [[0, 0], [0, 1], [1, 1], [1, 0]] },
  { d: [0, -1, 0], c: [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]], uv: [[0, 1], [0, 0], [1, 0], [1, 1]] },
  { d: [0, 0, -1], c: [[1, 1, 0], [1, 0, 0], [0, 0, 0], [0, 1, 0]], uv: [[0, 0], [0, 1], [1, 1], [1, 0]] },
  { d: [0, 0, 1], c: [[0, 1, 1], [0, 0, 1], [1, 0, 1], [1, 1, 1]], uv: [[0, 0], [0, 1], [1, 1], [1, 0]] },
  { d: [1, 0, 0], c: [[1, 1, 1], [1, 0, 1], [1, 0, 0], [1, 1, 0]], uv: [[0, 0], [0, 1], [1, 1], [1, 0]] },
  { d: [-1, 0, 0], c: [[0, 1, 0], [0, 0, 0], [0, 0, 1], [0, 1, 1]], uv: [[0, 0], [0, 1], [1, 1], [1, 0]] },
];
// the plant's two planes, the game's cross model: 2.9 to 13.1 sixteenths across
const CROSS = [
  [[3, 16, 3], [3, 0, 3], [13, 0, 13], [13, 16, 13]],
  [[3, 16, 13], [3, 0, 13], [13, 0, 3], [13, 16, 3]],
];
const CROSS_UV = [[0, 0], [0, 16], [16, 16], [16, 0]];

// per id, what the mesher asks of a block
const N = BLOCKS.length;
const OPAQUE = new Uint8Array(256);
const KIND = new Uint8Array(256); // 0 none, 1 cube, 2 cutout, 3 cross, 4 liquid
const PASS = new Uint8Array(256); // 0 opaque, 1 cutout, 2 water
const CULL_SELF = new Uint8Array(256);
const TINT = new Uint8Array(256);
const TOP_ONLY = new Uint8Array(256);
const SOLID = new Uint8Array(256);
for (let i = 0; i < N; i++) {
  const b = BLOCKS[i];
  SOLID[i] = b.solid ? 1 : 0;
  OPAQUE[i] = b.opaque ? 1 : 0;
  KIND[i] = b.shape === 'none' ? 0 : b.shape === 'cross' ? 3 : b.shape === 'liquid' ? 4 : b.shape === 'cube' ? 1 : b.shape === 'torch' ? 5 : b.shape === 'slab' ? 6 : b.shape === 'ladder' ? 7 : b.shape === 'stairs' ? 8 : b.shape === 'door' ? 9 : 2;
  PASS[i] = b.shape === 'liquid' ? (b.name === 'water' ? 2 : 0) : b.shape === 'cube' && b.opaque ? 0 : 1;
  CULL_SELF[i] = b.cullSelf ? 1 : 0;
  TINT[i] = Math.max(0, TINTS.indexOf(b.tint));
  TOP_ONLY[i] = b.tintTopOnly ? 1 : 0;
}

// What a block's state turns: a log lies along its axis (0 y, 1 x, 2 z),
// its rings on the two ends and its bark round the rest, the grain turned to
// run along it; a furnace, chest or jack o'lantern shows its front on the
// side it was set facing (0 north, 1 south, 2 west, 3 east).
const LOG = new Uint8Array(256);
const FRONTED = new Uint8Array(256);
for (const b of BLOCKS) {
  if (b.name.endsWith('_log')) LOG[b.id] = 1;
  if (['furnace', 'lit_furnace', 'chest', 'jack_o_lantern'].includes(b.name)) FRONTED[b.id] = 1;
}
const ENDS = [[FACE.top, FACE.bottom], [FACE.east, FACE.west], [FACE.north, FACE.south]];
const FRONT = [FACE.north, FACE.south, FACE.west, FACE.east];
function faceOf(b, f, state) {
  if (LOG[b.id]) {
    const axis = state % 3;
    const end = ENDS[axis].includes(f);
    // bark beside a lying log: its texture turned a quarter, so the grain runs along it
    const turn = !end && ((axis === 1 && f !== FACE.east && f !== FACE.west) || (axis === 2 && (f === FACE.east || f === FACE.west)));
    return { name: end ? b.faces.top : b.faces.north, turn };
  }
  if (FRONTED[b.id] && f >= FACE.north) return { name: f === FRONT[state & 3] ? b.faces.north : b.faces.south, turn: false };
  return { name: b.faces[NAMES[f]], turn: false };
}

// A box within a cell, in sixteenths ([x0, y0, z0, x1, y1, z1]), as the game's
// block models are: each face's texel taken from where it sits (the sides'
// rows from the top down, so a slab's side is the lower half of its
// picture), or from `uv(f, corner)` when the model says otherwise; `lean`
// moves a vertex by its height (a wall torch's tilt).
function emitBox(push, box, faces, { layer, word, uv = null, lean = null }) {
  const [x0, y0, z0, x1, y1, z1] = box;
  for (const f of faces) {
    const face = CUBE[f];
    for (let k = 0; k < 4; k++) {
      const [cx, cy, cz] = face.c[k];
      const X = cx ? x1 : x0;
      const Y = cy ? y1 : y0;
      const Z = cz ? z1 : z0;
      let t = uv?.(f, k);
      if (!t) {
        if (f <= FACE.bottom) t = [X, Z];
        else if (f === FACE.north) t = [16 - X, 16 - Y];
        else if (f === FACE.south) t = [X, 16 - Y];
        else if (f === FACE.east) t = [16 - Z, 16 - Y];
        else t = [Z, 16 - Y];
      }
      const [lx, lz] = lean ? lean(Y) : [0, 0];
      push(X + lx, Y, Z + lz, layer(f), word(f), t[0] | (t[1] << 5));
    }
  }
}

// a torch: the game's post, standing (on a top face) or leaning off the wall it hangs on
const SIDES4 = [FACE.top, FACE.north, FACE.south, FACE.east, FACE.west];
function torchBox(state) {
  const lean = (dx, dz) => (Y) => [Math.round((dx * 4 * (Y - 3)) / 10), Math.round((dz * 4 * (Y - 3)) / 10)];
  if (state === FACE.east) return { box: [0, 3, 7, 2, 13, 9], lean: lean(1, 0) };
  if (state === FACE.west) return { box: [14, 3, 7, 16, 13, 9], lean: lean(-1, 0) };
  if (state === FACE.south) return { box: [7, 3, 0, 9, 13, 2], lean: lean(0, 1) };
  if (state === FACE.north) return { box: [7, 3, 14, 9, 13, 16], lean: lean(0, -1) };
  return { box: [7, 0, 7, 9, 10, 9], lean: null };
}
const BED = byName.get('red_bed')?.id;

// the boxes of a block that isn't a whole cell, by its state, in sixteenths
// (the mover's are these over 16: rules/world.js reads shapeBoxes too)
const STAIR_TOP = [
  [0, 8, 0, 16, 16, 8],
  [0, 8, 8, 16, 16, 16],
  [0, 8, 0, 8, 16, 16],
  [8, 8, 0, 16, 16, 16],
];
// a door's plate: shut on the side it faces; open, swung round onto the next side
const DOOR_SHUT = [
  [0, 0, 0, 16, 16, 3],
  [0, 0, 13, 16, 16, 16],
  [0, 0, 0, 3, 16, 16],
  [13, 0, 0, 16, 16, 16],
];
const DOOR_OPEN = [DOOR_SHUT[2], DOOR_SHUT[3], DOOR_SHUT[1], DOOR_SHUT[0]];
export function shapeBoxes(shape, state, height = 16) {
  if (shape === 'slab') return [[0, 0, 0, 16, height, 16]];
  if (shape === 'stairs') return [[0, 0, 0, 16, 8, 16], STAIR_TOP[state & 3]];
  if (shape === 'door') return [(state & 4 ? DOOR_OPEN : DOOR_SHUT)[state & 3]];
  return null;
}

// A growing list of vertices for each pass, kept from one section to the
// next (a section is meshed from start to end without a pause, so one set
// serves every call), what it holds copied out when the section's done.
const passes = [0, 1, 2].map(() => ({ data: new Uint16Array(STRIDE * 4096), count: 0 }));
function put(o, x, y, z, layer, word, uv) {
  let d = o.data;
  const at = o.count * STRIDE;
  if (at + STRIDE > d.length) {
    const more = new Uint16Array(d.length * 2);
    more.set(d);
    o.data = d = more;
  }
  d[at] = x;
  d[at + 1] = y;
  d[at + 2] = z;
  d[at + 3] = layer;
  d[at + 4] = word;
  d[at + 5] = uv;
  o.count++;
}
const done = (o) => (o.count ? { data: o.data.slice(0, o.count * STRIDE), count: o.count } : null);

// The section and a one-block border from the chunks round it, as one
// 18 × 18 × 18 grid of ids and light, so every look-up is an array read
// (one grid, filled again for each section).
const P = 18;
const PP = P * P;
const pad = (x, y, z) => ((y + 1) * P + (z + 1)) * P + (x + 1);
const IDS = new Uint8Array(P * P * P);
const LIGHT = new Uint8Array(P * P * P);
const STATES = new Uint8Array(P * P * P);
const UP = index(0, 1, 0);
// the neighbour a border column is in, by x then z: below 0, within, past 15
const AROUND = ['nxnz', 'nx', 'nxpz', 'nz', null, 'pz', 'pxnz', 'px', 'pxpz'];
function gather(chunk, sectionY, nb) {
  const y0 = sectionY * 16;
  const full = 0xf0;
  for (let z = -1; z <= 16; z++)
    for (let x = -1; x <= 16; x++) {
      const side = (x < 0 ? 0 : x > 15 ? 2 : 1) * 3 + (z < 0 ? 0 : z > 15 ? 2 : 1);
      const c = side === 4 ? chunk : (nb[AROUND[side]] ?? null);
      const ids = c?.ids;
      const state = c?.state;
      const lit = c?.lit;
      const light = c?.light;
      let p = pad(x, -1, z);
      let i = index((x + 16) & 15, y0 - 1, (z + 16) & 15);
      for (let wy = y0 - 1; wy <= y0 + 16; wy++, p += PP, i += UP) {
        if (!c || wy < 0 || wy > 255) {
          IDS[p] = 0;
          STATES[p] = 0;
          LIGHT[p] = full;
          continue;
        }
        IDS[p] = ids[i];
        STATES[p] = state ? state[i] : 0;
        LIGHT[p] = lit ? light[i] : full;
      }
    }
}

// for each face (f × 4 + corner): the steps in the grid from a cell to the
// cell its face looks into, and to the corner's two edge neighbours and
// its corner one, a step out from the face; the corner's place in the
// unit cube; and its texel, in sixteenths
const STEP = new Int32Array(6);
const EDGE1 = new Int32Array(24);
const EDGE2 = new Int32Array(24);
const CORNER = new Int32Array(24);
const CX = new Uint8Array(24);
const CY = new Uint8Array(24);
const CZ = new Uint8Array(24);
const TU = new Uint8Array(24);
const TV = new Uint8Array(24);
const rel = (x, y, z) => x + y * PP + z * P;
for (let f = 0; f < 6; f++) {
  const [dx, dy, dz] = CUBE[f].d;
  STEP[f] = rel(dx, dy, dz);
  for (let k = 0; k < 4; k++) {
    const j = f * 4 + k;
    const [cx, cy, cz] = CUBE[f].c[k];
    const sx = dx ? 0 : cx * 2 - 1;
    const sy = dy ? 0 : cy * 2 - 1;
    const sz = dz ? 0 : cz * 2 - 1;
    EDGE1[j] = dx ? rel(dx, dy + sy, dz) : rel(dx + sx, dy, dz);
    EDGE2[j] = dz ? rel(dx, dy + sy, dz) : rel(dx, dy, dz + sz);
    CORNER[j] = rel(dx + sx, dy + sy, dz + sz);
    [CX[j], CY[j], CZ[j]] = [cx, cy, cz];
    TU[j] = CUBE[f].uv[k][0] * 16;
    TV[j] = CUBE[f].uv[k][1] * 16;
  }
}
// a face's four corners as they're worked out: shade, light and vertex
const AO = new Int32Array(4);
const LIT = new Int32Array(4);
const VX = new Float64Array(20);
// a section's texture layers, by id × 6 + face, and a liquid's running one by id (−1 not looked up yet)
const FACE_LAYER = new Int32Array(256 * 6);
const FLOW_LAYER = new Int32Array(256);

export function meshSection(chunk, sectionY, nb, { textures }) {
  gather(chunk, sectionY, nb ?? {});
  const ids = IDS;
  const light = LIGHT;
  const states = STATES;
  for (const o of passes) o.count = 0;
  FACE_LAYER.fill(-1);
  FLOW_LAYER.fill(-1);
  const layerOf = (name) => textures.get(name) ?? 0;
  const y0 = sectionY * 16;
  let any = false;
  for (let y = 0; y < 16; y++) {
    const base = index(0, y0 + y, 0);
    for (let z = 0; z < 16; z++)
      for (let x = 0; x < 16; x++) {
        const id = chunk.ids[base + z * 16 + x];
        if (!id) continue;
        any = true;
        const kind = KIND[id];
        const b = BLOCKS[id];
        const buf = passes[PASS[id]];
        const p = pad(x, y, z);
        if (kind === 3) {
          const word = FACE.cross | (3 << 3) | (TINT[id] << 5) | (light[p] << 8);
          const layer = layerOf(b.faces.north);
          for (const quad of CROSS)
            for (let k = 0; k < 4; k++) put(buf, x * 16 + quad[k][0], (y0 + y) * 16 + quad[k][1], z * 16 + quad[k][2], layer, word, CROSS_UV[k][0] | (CROSS_UV[k][1] << 5));
          continue;
        }
        if (kind >= 5) {
          // the shapes that aren't whole cells: lit by their own cell, no corner shading
          const own = light[p];
          const st = chunk.state?.[base + z * 16 + x] ?? 0;
          const push = (X, Y, Z, layer, word, uv) => put(buf, x * 16 + X, (y0 + y) * 16 + Y, z * 16 + Z, layer, word, uv);
          const word = (f) => f | (3 << 3) | ((TOP_ONLY[id] && f !== FACE.top ? 0 : TINT[id]) << 5) | (own << 8);
          if (kind === 5) {
            const t = torchBox(st);
            const layer = layerOf(b.faces.north);
            // the post's top is the picture's cut at rows 6 to 8, as the game's model has it
            emitBox(push, t.box, SIDES4, { layer: () => layer, word, lean: t.lean, uv: (f, k) => (f === FACE.top ? [CUBE[f].c[k][0] ? 9 : 7, CUBE[f].c[k][2] ? 8 : 6] : null) });
          } else if (kind === 7) {
            // a ladder: one face a sixteenth off the wall it hangs on
            const layer = layerOf(b.faces.north);
            const LADDER = { [FACE.east]: [[1, 0, 0, 1, 16, 16], FACE.east], [FACE.west]: [[15, 0, 0, 15, 16, 16], FACE.west], [FACE.south]: [[0, 0, 1, 16, 16, 1], FACE.south], [FACE.north]: [[0, 0, 15, 16, 16, 15], FACE.north] };
            const [box, face] = LADDER[st] ?? LADDER[FACE.north];
            emitBox(push, box, [face], { layer: () => layer, word });
          } else if (kind === 8 || kind === 9) {
            // stairs and doors: their boxes, a face drawn where it isn't against something solid
            const head = kind === 9 && st & 8;
            const layer = (f) => layerOf(kind === 9 ? (head ? 'oak_door_top' : b.faces.north) : b.faces[NAMES[f]]);
            for (const box of shapeBoxes(b.shape, st)) {
              const faces = [];
              for (let f = 0; f < 6; f++) {
                const [dx, dy, dz] = CUBE[f].d;
                const onEdge = (dx > 0 && box[3] === 16) || (dx < 0 && box[0] === 0) || (dy > 0 && box[4] === 16) || (dy < 0 && box[1] === 0) || (dz > 0 && box[5] === 16) || (dz < 0 && box[2] === 0);
                // (a stair's upper box sits on its lower: no face underneath)
                if (kind === 8 && dy < 0 && box[1] > 0) continue;
                if (onEdge && OPAQUE[ids[p + STEP[f]]]) continue;
                faces.push(f);
              }
              emitBox(push, box, faces, { layer, word });
            }
          } else {
            const h = b.height;
            const faces = [];
            for (let f = 0; f < 6; f++) {
              if (f === FACE.top && h < 16) faces.push(f);
              else if (!OPAQUE[ids[p + STEP[f]]]) faces.push(f);
            }
            const head = id === BED && st & 8;
            emitBox(push, [0, 0, 0, 16, h, 16], faces, { layer: (f) => layerOf(f === FACE.top && head ? 'red_bed_head_top' : b.faces[NAMES[f]]), word });
          }
          continue;
        }
        // a liquid's surface: its corners' heights (FLOW_H), and which way it runs
        const liquid = kind === 4;
        const dir = liquid ? liquidSurface(ids, states, x, y, z, id) : -1;
        const turns = LOG[id] || FRONTED[id];
        const st = states[p];
        const tinted = TINT[id];
        const X0 = x * 16;
        const Y0 = (y0 + y) * 16;
        const Z0 = z * 16;
        for (let f = 0; f < 6; f++) {
          const q = p + STEP[f];
          const nid = ids[q];
          if (liquid) {
            // its top shows unless more of it is above, even under a solid block (it stands lower)
            if (nid === id || (OPAQUE[nid] && f !== FACE.top)) continue;
          } else if (OPAQUE[nid] || (nid === id && CULL_SELF[id] && kind === 2)) continue;
          else if (nid === id && kind === 1) continue;
          const tint = TOP_ONLY[id] && f !== FACE.top ? 0 : tinted;
          const lit = light[q];
          // a liquid's sides, and its top where it runs, wear its flowing texture
          let layer;
          let turn = false;
          if (liquid && (f !== FACE.top || dir >= 0)) {
            layer = FLOW_LAYER[id];
            if (layer < 0) layer = FLOW_LAYER[id] = layerOf(`${b.name}_flow`);
          } else if (turns) {
            const look = faceOf(b, f, st);
            layer = layerOf(look.name);
            turn = look.turn;
          } else {
            layer = FACE_LAYER[id * 6 + f];
            if (layer < 0) layer = FACE_LAYER[id * 6 + f] = layerOf(b.faces[NAMES[f]]);
          }
          const sky = lit >> 4;
          const blk = lit & 15;
          for (let k = 0; k < 4; k++) {
            const j = f * 4 + k;
            // the two edge neighbours and the corner, one step out from the face
            const e1 = p + EDGE1[j];
            const e2 = p + EDGE2[j];
            const s1 = OPAQUE[ids[e1]];
            const s2 = OPAQUE[ids[e2]];
            if (liquid) {
              AO[k] = 3;
              LIT[k] = lit;
            } else {
              const ec = p + CORNER[j];
              AO[k] = s1 && s2 ? 0 : 3 - (s1 + s2 + OPAQUE[ids[ec]]);
              // the game's smooth light: the four cells' light averaged, sky and block apart, a dark
              // one (a solid's, or the corner hidden behind two) counting as the face's own
              const l1 = light[e1];
              const l2 = light[e2];
              const lc = s1 && s2 ? 0 : light[ec];
              const sk = sky + (l1 >> 4 || sky) + (l2 >> 4 || sky) + (lc >> 4 || sky);
              const bl = blk + ((l1 & 15) || blk) + ((l2 & 15) || blk) + ((lc & 15) || blk);
              LIT[k] = ((sk >> 2) << 4) | (bl >> 2);
            }
            const cx = CX[j];
            const cy = CY[j];
            const cz = CZ[j];
            const top = cy === 1 ? (liquid ? FLOW_H[cx * 2 + cz] : 16) : 0;
            const t = turn ? f * 4 + ((k + 1) & 3) : j;
            let u = TU[t];
            let v = TV[t];
            // a running top's texture turned to run with it; a side's cut at the surface, not squashed
            if (liquid) {
              if (f === FACE.top && dir >= 0) {
                u = (dir === 0 ? cx : dir === 1 ? 1 - cz : dir === 2 ? 1 - cx : cz) * 16;
                v = (dir === 0 ? cz : dir === 1 ? cx : dir === 2 ? 1 - cz : 1 - cx) * 16;
              } else if (f >= 2 && cy === 1) v = 16 - top;
            }
            const o = k * 5;
            VX[o] = X0 + cx * 16;
            VX[o + 1] = Y0 + top;
            VX[o + 2] = Z0 + cz * 16;
            VX[o + 3] = u;
            VX[o + 4] = v;
          }
          // split along the diagonal that doesn't crease the shading
          const start = AO[0] + AO[2] < AO[1] + AO[3] ? 1 : 0;
          for (let k = 0; k < 4; k++) {
            const j = (k + start) & 3;
            const o = j * 5;
            put(buf, VX[o], VX[o + 1], VX[o + 2], layer, f | (AO[j] << 3) | (tint << 5) | (LIT[j] << 8), VX[o + 3] | (VX[o + 4] << 5));
          }
        }
      }
  }
  if (!any) return { opaque: null, cutout: null, water: null };
  return { opaque: done(passes[0]), cutout: done(passes[1]), water: done(passes[2]) };
}

// A liquid's surface, the game's way (BlockFluidRenderer, BlockLiquid.getFlow):
// each corner's height from the four cells round it, a source or falling
// cell weighing eleven times a flowing one, an open cell counting as nothing,
// a solid one not at all, and any under more of the liquid making it full
// (into FLOW_H, by cx × 2 + cz); and which way it runs, from its
// neighbours' levels against its own (one open beside it with the liquid
// below counting 8 lower), to the nearest of the four sides: 0 south, 1
// east, 2 north, 3 west, or -1 when level, returned. (The game turns the
// flowing texture to any angle; a tile here holds only the 16 texels a
// block shows, so it turns in quarters: a running top's (u, v) at a corner,
// v downstream, in meshSection.)
const SIDES = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
];
const FLOW_H = new Float64Array(4);
function liquidSurface(ids, states, x, y, z, id) {
  const depth = (p) => (states[p] >= 8 ? 0 : states[p]);
  const full = ids[pad(x, y + 1, z)] === id;
  for (let cx = 0; cx < 2; cx++)
    for (let cz = 0; cz < 2; cz++) {
      if (full) {
        FLOW_H[cx * 2 + cz] = 16;
        continue;
      }
      let f = 0;
      let n = 0;
      let top = false;
      for (let ox = cx - 1; ox <= cx; ox++)
        for (let oz = cz - 1; oz <= cz; oz++) {
          if (ids[pad(x + ox, y + 1, z + oz)] === id) top = true;
          const q = pad(x + ox, y, z + oz);
          if (ids[q] === id) {
            const pct = (depth(q) + 1) / 9;
            if (states[q] >= 8 || states[q] === 0) {
              f += pct * 10;
              n += 10;
            }
            f += pct;
            n++;
          } else if (!SOLID[ids[q]]) {
            f += 1;
            n++;
          }
        }
      FLOW_H[cx * 2 + cz] = top ? 16 : Math.round((1 - f / n) * 16);
    }
  const own = depth(pad(x, y, z));
  let vx = 0;
  let vz = 0;
  for (const [dx, dz] of SIDES) {
    const q = pad(x + dx, y, z + dz);
    let k;
    if (ids[q] === id) k = depth(q) - own;
    else if (!SOLID[ids[q]] && ids[pad(x + dx, y - 1, z + dz)] === id) k = depth(pad(x + dx, y - 1, z + dz)) - (own - 8);
    else continue;
    vx += dx * k;
    vz += dz * k;
  }
  return !vx && !vz ? -1 : Math.abs(vx) > Math.abs(vz) ? (vx > 0 ? 1 : 3) : vz > 0 ? 0 : 2;
}

// One vertex, read back (for the tests, and to say what the shader reads).
export function unpack(data, i) {
  const o = i * STRIDE;
  const word = data[o + 4];
  const uv = data[o + 5];
  return { x: data[o], y: data[o + 1], z: data[o + 2], layer: data[o + 3], face: word & 7, ao: (word >> 3) & 3, tint: (word >> 5) & 7, light: word >> 8, u: uv & 31, v: uv >> 5 };
}
