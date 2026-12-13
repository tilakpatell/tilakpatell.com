// The mesher against itself as it was before it was made faster
// (2026-12-08: its grid and buffers kept between sections, the corners'
// look-ups made steps, no arrays made a face): every byte the same, on
// generated terrain and on a chunk of every block at random. The old one is
// below, as it was, under its own name.
import { describe, expect, it } from 'vitest';
import { BLOCKS, TEXTURES, TINTS, byName } from './blocks.js';
import { index, makeChunk } from './chunk.js';
import { lightRegion } from './light.js';
import { meshSection } from './mesher.js';
import { makeGenerator } from './worldgen.js';

const textures = new Map(TEXTURES.map((t, i) => [t, i]));
const PASSES = ['opaque', 'cutout', 'water'];
// what differs between two meshes of a section, or null
function differ(a, b) {
  for (const k of PASSES) {
    if (!a[k] !== !b[k]) return `${k}: one is empty`;
    if (!a[k]) continue;
    if (a[k].count !== b[k].count) return `${k}: ${a[k].count} vertices, ${b[k].count}`;
    const i = a[k].data.findIndex((v, j) => v !== b[k].data[j]);
    if (i >= 0 || a[k].data.length !== b[k].data.length) return `${k}: from ${i}`;
  }
  return null;
}
// every section of a chunk meshed both ways: the differences, and the vertices compared
function both(centre, nb) {
  const out = [];
  let vertices = 0;
  for (let s = 0; s < 16; s++) {
    const now = meshSection(centre, s, nb, { textures });
    const was = meshSectionAsItWas(centre, s, nb, { textures });
    const d = differ(now, was);
    if (d) out.push(`section ${s}: ${d}`);
    for (const k of PASSES) vertices += was[k]?.count ?? 0;
  }
  return { out, vertices };
}
const AROUND = { nx: [-1, 0], px: [1, 0], nz: [0, -1], pz: [0, 1], nxnz: [-1, -1], pxnz: [1, -1], nxpz: [-1, 1], pxpz: [1, 1] };
// a chunk and its eight neighbours as the world makes them, lit as the worker lights them
function generated(seed, cx, cz) {
  const gen = makeGenerator(seed);
  const made = (x, z) => {
    const c = makeChunk(x, z);
    gen.generate(c);
    return c;
  };
  const c = made(cx, cz);
  const around = {};
  for (const [side, [dx, dz]] of Object.entries(AROUND)) around[side] = made(cx + dx, cz + dz);
  const lit = lightRegion(c, around);
  const nb = {};
  for (const side of Object.keys(around)) nb[side] = { ids: around[side].ids, state: around[side].state, light: lit.around[side], lit: true };
  return { centre: { cx, cz, ids: c.ids, state: c.state, light: lit.centre, lit: true }, nb };
}
// a chunk of every block at random (or of the ones given), with random states and light
function random(seed, fill, lit = true, kinds = BLOCKS.map((b) => b.id)) {
  let s = seed;
  const rnd = () => (s = (s * 1103515245 + 12345) >>> 0) / 4294967296;
  const c = makeChunk(0, 0);
  c.state ??= new Uint8Array(c.ids.length);
  c.light = new Uint8Array(c.ids.length);
  for (let i = 0; i < c.ids.length; i++) {
    c.ids[i] = rnd() < fill ? kinds[Math.floor(rnd() * kinds.length)] : 0;
    c.state[i] = Math.floor(rnd() * 16);
    c.light[i] = Math.floor(rnd() * 256);
  }
  c.lit = lit;
  return c;
}

describe('the mesher, made faster', () => {
  it('gives the same bytes on generated terrain', () => {
    const r = [generated(1234, 0, 0), generated(1234, 7, 5), generated(9, -4, 9)].map(({ centre, nb }) => both(centre, nb));
    expect(r.flatMap((x) => x.out)).toEqual([]);
    expect(r.reduce((n, x) => n + x.vertices, 0)).toBeGreaterThan(20000);
  });

  it('gives the same bytes on every block, every state, any light, a neighbour missing or not lit', () => {
    const a = both(random(99, 0.5), { nx: random(5, 0.3), pz: random(6, 0.7), pxnz: random(7, 0.5) });
    const b = both(random(42, 0.4, false), {});
    const c = both(random(3, 0.9), { nx: random(8, 0.9, false), px: random(10, 0.2), nz: random(11, 0.6), pz: random(12, 0.95) });
    expect([...a.out, ...b.out, ...c.out]).toEqual([]);
    expect(a.vertices + b.vertices + c.vertices).toBeGreaterThan(500000);
  });

  it('gives the same bytes on water and lava at every level, running every way', () => {
    const sea = [byName.get('water').id, byName.get('lava').id, byName.get('stone').id];
    const a = both(random(17, 0.6, true, sea), { px: random(18, 0.6, true, sea), nz: random(19, 0.3, true, sea) });
    const b = both(random(23, 0.8, true, sea.slice(0, 1)), {});
    expect([...a.out, ...b.out]).toEqual([]);
    expect(a.vertices + b.vertices).toBeGreaterThan(100000);
  });

  it('hands out copies: one section’s mesh isn’t changed by the next', () => {
    const { centre, nb } = generated(1234, 0, 0);
    const first = meshSection(centre, 4, nb, { textures });
    const kept = first.opaque.data.slice();
    meshSection(centre, 5, nb, { textures });
    meshSection(random(1, 0.6), 0, {}, { textures });
    expect(first.opaque.data).toEqual(kept);
  });
});

// The mesher as it was.

const FACE = { top: 0, bottom: 1, north: 2, south: 3, east: 4, west: 5, cross: 6 };
const STRIDE = 6;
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
function shapeBoxes(shape, state, height = 16) {
  if (shape === 'slab') return [[0, 0, 0, 16, height, 16]];
  if (shape === 'stairs') return [[0, 0, 0, 16, 8, 16], STAIR_TOP[state & 3]];
  if (shape === 'door') return [(state & 4 ? DOOR_OPEN : DOOR_SHUT)[state & 3]];
  return null;
}

// A growing list of vertices for one pass.
function buffer() {
  let data = new Uint16Array(STRIDE * 1024);
  let count = 0;
  return {
    push(x, y, z, layer, word, uv) {
      if ((count + 1) * STRIDE > data.length) {
        const more = new Uint16Array(data.length * 2);
        more.set(data);
        data = more;
      }
      const o = count * STRIDE;
      data[o] = x;
      data[o + 1] = y;
      data[o + 2] = z;
      data[o + 3] = layer;
      data[o + 4] = word;
      data[o + 5] = uv;
      count++;
    },
    done: () => (count ? { data: data.slice(0, count * STRIDE), count } : null),
  };
}

// The section and a one-block border from the chunks round it, as one
// 18 × 18 × 18 grid of ids and light, so every look-up is an array read.
const P = 18;
const pad = (x, y, z) => ((y + 1) * P + (z + 1)) * P + (x + 1);
function gather(chunk, sectionY, nb) {
  const ids = new Uint8Array(P * P * P);
  const light = new Uint8Array(P * P * P);
  const states = new Uint8Array(P * P * P);
  const y0 = sectionY * 16;
  const full = 0xf0;
  const pick = (x, z) => {
    if (x >= 0 && x < 16 && z >= 0 && z < 16) return [chunk, x, z];
    const cx = x < 0 ? 'n' : x > 15 ? 'p' : '';
    const cz = z < 0 ? 'n' : z > 15 ? 'p' : '';
    const c = cx && cz ? nb[`${cx}x${cz}z`] : cx ? nb[`${cx}x`] : nb[`${cz}z`];
    return [c ?? null, (x + 16) & 15, (z + 16) & 15];
  };
  for (let z = -1; z <= 16; z++)
    for (let x = -1; x <= 16; x++) {
      const [c, lx, lz] = pick(x, z);
      for (let y = -1; y <= 16; y++) {
        const wy = y0 + y;
        const p = pad(x, y, z);
        if (!c || wy < 0 || wy > 255) {
          light[p] = full;
          continue;
        }
        const i = index(lx, wy, lz);
        ids[p] = c.ids[i];
        states[p] = c.state?.[i] ?? 0;
        light[p] = c.lit ? c.light[i] : full;
      }
    }
  return { ids, light, states };
}

function meshSectionAsItWas(chunk, sectionY, nb, { textures }) {
  const { ids, light, states } = gather(chunk, sectionY, nb ?? {});
  const out = [buffer(), buffer(), buffer()];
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
        const buf = out[PASS[id]];
        if (kind === 3) {
          const word = FACE.cross | (3 << 3) | (TINT[id] << 5) | (light[pad(x, y, z)] << 8);
          const layer = layerOf(b.faces.north);
          for (const quad of CROSS)
            for (let k = 0; k < 4; k++) buf.push(x * 16 + quad[k][0], (y0 + y) * 16 + quad[k][1], z * 16 + quad[k][2], layer, word, CROSS_UV[k][0] | (CROSS_UV[k][1] << 5));
          continue;
        }
        if (kind >= 5) {
          // the shapes that aren't whole cells: lit by their own cell, no corner shading
          const own = light[pad(x, y, z)];
          const st = chunk.state?.[base + z * 16 + x] ?? 0;
          const push = (X, Y, Z, layer, word, uv) => buf.push(x * 16 + X, (y0 + y) * 16 + Y, z * 16 + Z, layer, word, uv);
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
                if (onEdge && OPAQUE[ids[pad(x + dx, y + dy, z + dz)]]) continue;
                faces.push(f);
              }
              emitBox(push, box, faces, { layer, word });
            }
          } else {
            const h = b.height;
            const faces = [];
            for (let f = 0; f < 6; f++) {
              const [dx, dy, dz] = CUBE[f].d;
              if (f === FACE.top && h < 16) faces.push(f);
              else if (!OPAQUE[ids[pad(x + dx, y + dy, z + dz)]]) faces.push(f);
            }
            const head = id === BED && st & 8;
            emitBox(push, [0, 0, 0, 16, h, 16], faces, { layer: (f) => layerOf(f === FACE.top && head ? 'red_bed_head_top' : b.faces[NAMES[f]]), word });
          }
          continue;
        }
        // a liquid's surface: its corners' heights, and which way it runs
        const fluid = kind === 4 ? liquidSurface(ids, states, x, y, z, id) : null;
        for (let f = 0; f < 6; f++) {
          const face = CUBE[f];
          const [dx, dy, dz] = face.d;
          const nid = ids[pad(x + dx, y + dy, z + dz)];
          if (kind === 4) {
            // its top shows unless more of it is above, even under a solid block (it stands lower)
            if (nid === id || (OPAQUE[nid] && f !== FACE.top)) continue;
          } else if (OPAQUE[nid] || (nid === id && CULL_SELF[id] && kind === 2)) continue;
          else if (nid === id && kind === 1) continue;
          const tint = TOP_ONLY[id] && f !== FACE.top ? 0 : TINT[id];
          const lit = light[pad(x + dx, y + dy, z + dz)];
          const look = faceOf(b, f, chunk.state?.[base + z * 16 + x] ?? 0);
          // a liquid's sides, and its top where it runs, wear its flowing texture
          const flowing = fluid && (f !== FACE.top || fluid.dir >= 0);
          const layer = layerOf(flowing ? `${b.name}_flow` : look.name);
          const ao = [0, 0, 0, 0];
          const lights = [lit, lit, lit, lit];
          const px = [];
          for (let k = 0; k < 4; k++) {
            const [cx, cy, cz] = face.c[k];
            // the two edge neighbours and the corner, one step out from the face
            const sx = dx ? 0 : cx * 2 - 1;
            const sy = dy ? 0 : cy * 2 - 1;
            const sz = dz ? 0 : cz * 2 - 1;
            const ox = x + dx;
            const oy = y + dy;
            const oz = z + dz;
            const e1 = dx ? pad(ox, oy + sy, oz) : pad(ox + sx, oy, oz);
            const e2 = dz ? pad(ox, oy + sy, oz) : pad(ox, oy, oz + sz);
            const ec = pad(ox + sx, oy + sy, oz + sz);
            const s1 = OPAQUE[ids[e1]];
            const s2 = OPAQUE[ids[e2]];
            const corner = OPAQUE[ids[ec]];
            ao[k] = kind === 4 ? 3 : s1 && s2 ? 0 : 3 - (s1 + s2 + corner);
            // the game's smooth light: the four cells' light averaged, sky and block apart, a dark
            // one (a solid's, or the corner hidden behind two) counting as the face's own
            if (kind !== 4) {
              const cells = [lit, light[e1], light[e2], s1 && s2 ? 0 : light[ec]];
              let sk = 0;
              let bl = 0;
              for (const v of cells) {
                sk += v >> 4 || lit >> 4;
                bl += v & 15 || lit & 15;
              }
              lights[k] = ((sk >> 2) << 4) | (bl >> 2);
            }
            const top = cy === 1 ? (fluid ? fluid.h[cx][cz] : 16) : 0;
            const uv = face.uv[look.turn ? (k + 1) & 3 : k];
            px.push([x * 16 + cx * 16, (y0 + y) * 16 + top, z * 16 + cz * 16, uv[0] * 16, uv[1] * 16]);
            if (!fluid) continue;
            // a running top's texture turned to run with it; a side's cut at the surface, not squashed
            const q = px[k];
            if (f === FACE.top && fluid.dir >= 0) [q[3], q[4]] = FLOW_UV[fluid.dir](cx, cz).map((t) => t * 16);
            else if (f >= 2 && cy === 1) q[4] = 16 - top;
          }
          // split along the diagonal that doesn't crease the shading
          const start = ao[0] + ao[2] < ao[1] + ao[3] ? 1 : 0;
          for (let k = 0; k < 4; k++) {
            const j = (k + start) & 3;
            const p = px[j];
            buf.push(p[0], p[1], p[2], layer, f | (ao[j] << 3) | (tint << 5) | (lights[j] << 8), p[3] | (p[4] << 5));
          }
        }
      }
  }
  if (!any) return { opaque: null, cutout: null, water: null };
  return { opaque: out[0].done(), cutout: out[1].done(), water: out[2].done() };
}

// A liquid's surface, the game's way (BlockFluidRenderer, BlockLiquid.getFlow):
// each corner's height from the four cells round it, a source or falling
// cell weighing eleven times a flowing one, an open cell counting as nothing,
// a solid one not at all, and any under more of the liquid making it full;
// and which way it runs, from its neighbours' levels against its own (one
// open beside it with the liquid below counting 8 lower), to the nearest of
// the four sides: 0 south, 1 east, 2 north, 3 west, or -1 when level. (The
// game turns the flowing texture to any angle; a tile here holds only the
// 16 texels a block shows, so it turns in quarters.)
const SIDES = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
];
// a running top's (u, v) at a corner, for each way: v downstream
const FLOW_UV = [(cx, cz) => [cx, cz], (cx, cz) => [1 - cz, cx], (cx, cz) => [1 - cx, 1 - cz], (cx, cz) => [cz, 1 - cx]];
function liquidSurface(ids, states, x, y, z, id) {
  const depth = (p) => (states[p] >= 8 ? 0 : states[p]);
  const h = [
    [0, 0],
    [0, 0],
  ];
  const full = ids[pad(x, y + 1, z)] === id;
  for (let cx = 0; cx < 2; cx++)
    for (let cz = 0; cz < 2; cz++) {
      if (full) {
        h[cx][cz] = 16;
        continue;
      }
      let f = 0;
      let n = 0;
      let top = false;
      for (const ox of [cx - 1, cx])
        for (const oz of [cz - 1, cz]) {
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
      h[cx][cz] = top ? 16 : Math.round((1 - f / n) * 16);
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
  const dir = !vx && !vz ? -1 : Math.abs(vx) > Math.abs(vz) ? (vx > 0 ? 1 : 3) : vz > 0 ? 0 : 2;
  return { h, dir };
}
