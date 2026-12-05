// What stands on the city's roofs, as plain data from ./map.js's buildings:
// he flies, so the roofs are what he sees most. Each tall tower's crown (a
// mechanical penthouse on a flat roof, setbacks, a pyramid, a lantern that
// lights up, a spire), and on every roof the things a roof has: a stair
// house and a lift house, a water tank on legs, chillers, ducts and
// air-conditioning units, aerials and dishes, skylights, solar panels, a
// terrace with chairs under a parasol, a garden, a billboard or a sign of
// letters, a helipad on a few towers, and the red lights that warn aircraft
// off the tall ones. Pure: from a building's own id, the same every time,
// so ./roofKit.js draws exactly what the flight (./flight.js, through
// `addRoofs`) bumps into.
//
//   ROOFS                         the plan's numbers
//   tileOf(x, z) → key            tilesNear(x, z, r) → [key], nearest first
//   classOf(b) → 'tower' | 'mid' | 'low' | 'tenement' | 'shed'
//   crownOf(b) → { type, tiers: [{ x, z, w, d, y, h, lantern, plant }], cap, deck, accent }
//     type: 'none' | 'flat' | 'setback' | 'pyramid' | 'lantern' | 'spire'
//     cap: { type: 'pyramid' | 'needle', x, y, z, w, d, h, tone } | null
//   roofOf(b) → [{ kind, x, y, z, q, w, d, h, … }]   what stands on it, near
//   skylineOf(b) → [{ kind, … }]   what is seen from across the city: the cap, the
//     warning lights, a tower's sign
//   footprint(thing) → { x0, x1, z0, z1 }
//   solidsOf(b) → [{ x0, x1, z0, z1, y0, y1 }]   what is big enough to fly into
//   addRoofs(world) → world       the solids among the map's boxes, `roofTiles` and `roofBoxes`
//   settle(world, id, d)          a hit tower's roof solids gone, or back once mended
//   SIGNS, BOARDS, ATLAS, signRect(i), boardRect(i), PAD_RECT   the lettering's sheet

import { STAGES } from './demolish';
import { isTenement } from './streetPlan';

export const ROOFS = {
  tile: 160, // the streamed square: two blocks a side
  tall: 80, // a tower: it gets a crown
  lit: 60, // and from here up, a warning light
  cap: 372, // nothing solid above this (Dad's talk is flown at 380 m, over the tallest)
  most: 36, // things on one roof
  cell: 5.2, // a roof is laid out in squares about this big
  kitRoof: 1.1, // the tenements' own roofs, under their parapets (./streetKit.js's ROOF)
};
const T = ROOFS.tile;

// The lettering: made-up names, none a real company's. The signs are letters
// standing free on a frame; the boards are painted hoardings.
export const SIGNS = ['VANTORO', 'QUILLHAVEN', 'OSTRAVELL', 'HOTEL ARBELLE', 'DRUMMEL & VOSK', 'ZEPHYRINE', 'KORVATH STEEL', 'MOONPENNY', 'TALLOWBY’S', 'NIMBLEWICK', 'FENWARD TRUST', 'ORRERY LIFE', 'THE PELLMOOR', 'GRAYLOCKE', 'HUXBURY & SONS', 'THE DAILY LANTERN'];
export const BOARDS = [
  { name: 'FIZZWICK', line: 'Pop goes the afternoon', ink: '#fff6e0', paper: '#d8342c' },
  { name: 'NIMBLEWICK LAUNDRY', line: 'Capes cleaned while you wait', ink: '#12324a', paper: '#f4d24a' },
  { name: 'TUMBLEDOWN TYRES', line: 'Round since 1931', ink: '#f2f2f2', paper: '#1d2a3a' },
  { name: 'STARLING SOAP', line: 'Whiter than a hero’s conscience', ink: '#1c4a43', paper: '#bfe8dc' },
  { name: 'RADIO LANTERN', line: 'The city, all night', ink: '#ffd76a', paper: '#3a1f55' },
  { name: 'PORT VELLUM', line: 'Sun, sand, no invasions', ink: '#ffffff', paper: '#2a8fb0' },
  { name: 'GLIMMERDENT', line: 'Smile like you can fly', ink: '#d92a6a', paper: '#fdf3f6' },
];
// one sheet: sixteen signs down its left half (512 × 128 each, two across), the boards and the
// helipad's markings down its right (512 × 256 each, two across)
export const ATLAS = { w: 2048, h: 1024 };
// (a rectangle of the sheet as [u, v, du, dv], v up as three reads a canvas)
const rect = (x, y, w, h) => [x / ATLAS.w, 1 - (y + h) / ATLAS.h, w / ATLAS.w, h / ATLAS.h];
export const signCell = (i) => ({ x: (i % 2) * 512, y: Math.floor(i / 2) * 128, w: 512, h: 128 });
export const boardCell = (i) => ({ x: 1024 + (i % 2) * 512, y: Math.floor(i / 2) * 256, w: 512, h: 256 });
export const PAD_CELL = { x: 1024 + 512, y: 768, w: 256, h: 256 };
export const signRect = (i) => rect(...Object.values(signCell(i)));
export const boardRect = (i) => rect(...Object.values(boardCell(i)));
export const PAD_RECT = rect(...Object.values(PAD_CELL));
// a sign's letters and a lantern's light: one of these a tower
export const ACCENTS = [0xfff1d0, 0x7fe8ff, 0xff5fa8, 0xffb347, 0x8dff9a, 0xb69cff];

// ── numbers from a building ──
const hash = (a, b = 0, c = 0) => {
  let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
// a building's own run of numbers, one run a purpose (`salt`)
const run = (id, salt) => {
  let n = 0;
  return () => hash(id, salt, n++);
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const tileOf = (x, z) => `${Math.floor(x / T)},${Math.floor(z / T)}`;
export function tilesNear(x, z, r) {
  const out = [];
  for (let i = Math.floor((x - r) / T); i <= Math.floor((x + r) / T); i++)
    for (let j = Math.floor((z - r) / T); j <= Math.floor((z + r) / T); j++) out.push([Math.hypot((i + 0.5) * T - x, (j + 0.5) * T - z), `${i},${j}`]);
  return out.sort((a, b) => a[0] - b[0]).map((t) => t[1]);
}

export function classOf(b) {
  if (b.h > ROOFS.tall) return 'tower';
  if (isTenement(b)) return 'tenement';
  if (b.zone === 'outer' && b.h <= 16 && b.w > 48 && b.d > 48) return 'shed';
  return b.h > 24 ? 'mid' : 'low';
}

// ── the crowns ──
// A tall tower's top: boxes stacked on the map's highest roof (its `deck`),
// each inside the one below, and what caps them. The boxes are towers'
// boxes (./city.js paints them with the tower's own wall; a `lantern` is
// all window and lit at night, a `plant` is the lift motors' blank
// concrete), so a hit takes them with the top (./demolish.js).
export function crownOf(b) {
  const deck = { x: b.x, z: b.z, w: b.top?.w ?? b.w, d: b.top?.d ?? b.d, y: b.h + (b.top?.h ?? 0) };
  const accent = Math.floor(hash(b.id, 2) * ACCENTS.length);
  if (!(b.h > ROOFS.tall)) return { type: 'none', tiers: [], cap: null, deck, accent };
  const r = run(b.id, 3);
  const roll = r();
  const type = b.roof === 'spire' ? 'spire' : roll < 0.24 ? 'flat' : roll < 0.46 ? 'setback' : roll < 0.62 ? 'pyramid' : roll < 0.82 ? 'lantern' : 'spire';
  const tiers = [];
  let top = { ...deck };
  const add = (kw, kd, h, more = {}) => {
    const hh = Math.min(h, ROOFS.cap - top.y);
    if (hh < 2) return;
    const t = { x: top.x, z: top.z + (more.oz ?? 0), w: top.w * kw, d: top.d * kd, y: top.y, h: hh, lantern: more.lantern === true, plant: more.plant === true };
    tiers.push(t);
    top = { x: t.x, z: t.z, w: t.w, d: t.d, y: t.y + hh };
  };
  let cap = null;
  const needle = (h, rr) => (cap = { type: 'needle', x: top.x, y: top.y, z: top.z, w: rr * 2, d: rr * 2, h, tone: 0 });
  const pyramid = (k) => (cap = { type: 'pyramid', x: top.x, y: top.y, z: top.z, w: top.w, d: top.d, h: Math.min(top.w, top.d) * k, tone: Math.floor(r() * 5) });
  if (type === 'flat') {
    // the lift motors and the plant, along the roof's north side; the rest of the roof is free
    const kd = 0.3 + r() * 0.08;
    add(0.5 + r() * 0.2, kd, 4 + r() * 3.5, { plant: true, oz: -(deck.d / 2 - (deck.d * kd) / 2 - 2) });
  } else if (type === 'setback') {
    const n = r() < 0.45 ? 3 : 2;
    const total = clamp(b.h * (0.1 + 0.12 * r()), 10, 48);
    for (const share of n === 3 ? [0.5, 0.3, 0.2] : [0.6, 0.4]) {
      const k = 0.66 + r() * 0.14;
      add(k, k, total * share);
    }
    if (r() < 0.6) needle(8 + r() * 16, 0.5);
  } else if (type === 'pyramid') {
    add(0.82, 0.82, 4 + r() * 4);
    pyramid(0.55 + r() * 0.6);
  } else if (type === 'lantern') {
    add(0.72, 0.72, 6 + r() * 6);
    add(0.62, 0.62, 8 + r() * 8, { lantern: true });
    if (r() < 0.5) pyramid(0.5 + r() * 0.3);
    else needle(10 + r() * 14, 0.45);
  } else {
    add(0.42, 0.42, 5 + r() * 4);
    needle(18 + b.h * 0.14 + r() * 18, Math.min(top.w, top.d) * 0.16);
  }
  return { type, tiers, cap, deck, accent };
}

// ── laying a roof out ──
// (a thing's own w runs along its x, turned `q` quarter turns about up)
export function footprint(t) {
  const odd = (t.q ?? 0) % 2 !== 0;
  const hw = (odd ? t.d : t.w) / 2;
  const hd = (odd ? t.w : t.d) / 2;
  return { x0: t.x - hw, x1: t.x + hw, z0: t.z - hd, z1: t.z + hd };
}
// the four strips between an outer roof and what stands in its middle, the ones wide enough to use
function ring(o, i, y) {
  const out = [];
  const [ox0, ox1, oz0, oz1] = [o.x - o.w / 2, o.x + o.w / 2, o.z - o.d / 2, o.z + o.d / 2];
  const [ix0, ix1, iz0, iz1] = [i.x - i.w / 2, i.x + i.w / 2, i.z - i.d / 2, i.z + i.d / 2];
  const strip = (x0, x1, z0, z1) => {
    if (x1 - x0 >= 3.2 && z1 - z0 >= 3.2) out.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, y, strip: true });
  };
  strip(ox0, ox1, oz0, iz0);
  strip(ox0, ox1, iz1, oz1);
  strip(ox0, ix0, iz0, iz1);
  strip(ix1, ox1, iz0, iz1);
  return out;
}
// where on a tower's roofs there is room: [{ x, z, w, d, y, strip, ledge }]
function roomOn(b, crown, cls) {
  const { deck, tiers, type } = crown;
  const out = [];
  if (cls === 'tenement') return [{ ...deck, y: deck.y - ROOFS.kitRoof }];
  if (type === 'none' || !tiers.length) out.push({ ...deck });
  else if (type === 'flat') {
    const p = tiers[0];
    const z0 = p.z + p.d / 2 + 0.6;
    const z1 = deck.z + deck.d / 2;
    out.push({ x: deck.x, z: (z0 + z1) / 2, w: deck.w, d: z1 - z0, y: deck.y });
  } else out.push(...ring(deck, tiers[0], deck.y));
  // the setback's ledge, round the map's own top piece: a terrace
  if (b.top) out.push(...ring({ x: b.x, z: b.z, w: b.w, d: b.d }, { x: b.x, z: b.z, w: b.top.w, d: b.top.d }, b.h).map((s) => ({ ...s, ledge: true })));
  return out;
}

// the least a square must be across for each thing
const MIN = { stair: 4.6, lift: 4.4, tank: 4.8, cooler: 4.4, unit: 1.8, duct: 2.2, skylight: 2.8, dish: 2.8, aerial: 1.4, solar: 4.6, chairs: 4.4, garden: 2.6, bmu: 3.4 };
// what a roof of each class wants, the important first (a small roof runs out of squares)
function wantsFor(cls, b, r) {
  const w = [];
  const maybe = (kind, p, n = 1) => {
    for (let i = 0; i < n; i++) if (r() < p) w.push(kind);
  };
  const soft = b.kind !== 'glass';
  if (cls === 'tower') {
    maybe('cooler', 0.9, 2);
    maybe('bmu', 0.6);
    maybe('dish', 0.6, 2);
    maybe('aerial', 0.7, 2);
    maybe('garden', 0.2);
    maybe('skylight', 0.3);
    maybe('duct', 0.7, 2);
    maybe('unit', 0.6, 2);
  } else if (cls === 'mid') {
    maybe('stair', 1);
    maybe('lift', 0.7);
    if (soft) maybe('tank', 0.35);
    maybe('garden', 0.3);
    maybe('chairs', 0.3);
    maybe('solar', 0.25);
    maybe('skylight', 0.5, 2);
    maybe('dish', 0.4);
    maybe('aerial', 0.6);
    maybe('unit', 0.8, 3);
    maybe('duct', 0.6, 2);
  } else if (cls === 'low') {
    maybe('stair', 0.85);
    if (soft) maybe('tank', 0.5);
    maybe('chairs', 0.3);
    maybe('garden', 0.2);
    maybe('skylight', 0.5);
    maybe('solar', 0.2);
    maybe('aerial', 0.7);
    maybe('dish', 0.3);
    maybe('unit', 0.7, 2);
    maybe('duct', 0.5);
  } else if (cls === 'tenement') {
    // (their air-conditioning is ./streetPlan.js's roofUnits)
    maybe('tank', 0.45);
    maybe('stair', 0.7);
    maybe('aerial', 0.9, 2);
    maybe('chairs', 0.25);
    maybe('garden', 0.15);
    maybe('skylight', 0.3);
  }
  return w;
}
const FILL = { tower: 0.55, mid: 0.42, low: 0.32, tenement: 0.08, shed: 0.12 };
const FILLERS = ['unit', 'duct', 'unit', 'skylight', 'aerial'];

// one thing in a square of the roof
function make(kind, c, y, r, cls) {
  const long = Math.max(c.w, c.d);
  const along = c.d > c.w ? 1 : 0; // (a long thing lies along the square's long side)
  let t;
  if (kind === 'stair') t = { w: 3.2, d: 4.4, h: 2.8, q: Math.floor(r() * 4) };
  else if (kind === 'lift') t = { w: 4, d: 4, h: 4.2, q: Math.floor(r() * 4) };
  else if (kind === 'tank') t = { w: 4.4, d: 4.4, h: 8.6, q: 0, v: r() };
  else if (kind === 'cooler') t = { w: 4, d: 2.2, h: 2.4, q: Math.floor(r() * 2) };
  else if (kind === 'unit') {
    const n = clamp(1 + Math.floor(r() * 3), 1, Math.max(1, Math.floor((long - 0.4) / 1.5)));
    t = { w: n * 1.5, d: 1.4, h: 1, q: along, n, v: r() };
  } else if (kind === 'duct') t = { w: Math.min(long - 0.8, 9), d: 0.7, h: 0.9, q: along, v: r() };
  else if (kind === 'skylight') t = { w: 2.2, d: clamp(long - 1, 1.6, cls === 'shed' ? 12 : 4.6), h: 0.5, q: along ? 0 : 1, lit: r() < 0.6 };
  else if (kind === 'dish') t = { w: 2.4, d: 2.4, h: 2.6, q: 0, aim: r() * Math.PI * 2 };
  else if (kind === 'aerial') t = { w: 1.2, d: 1.2, h: cls === 'tower' ? 8 + r() * 8 : 3.5 + r() * 5, q: Math.floor(r() * 2), v: r() };
  else if (kind === 'solar') t = { w: 4.2, d: 4.2, h: 1.3, q: 0 };
  else if (kind === 'chairs') t = { w: 4.2, d: 4.2, h: 2.6, q: Math.floor(r() * 4), n: 2 + Math.floor(r() * 3), v: r() };
  else if (kind === 'garden') t = { w: Math.min(c.w - 0.8, 9), d: Math.min(c.d - 0.8, 9), h: 2.2, q: 0, v: r() };
  else t = { w: 3, d: 1.6, h: 3.2, q: Math.floor(r() * 4) }; // bmu: the window cleaners' crane
  const f = footprint({ ...t, x: 0, z: 0 });
  // (somewhere in its square, never over the square's edge)
  const sx = Math.max(0, c.w / 2 - f.x1 - 0.2);
  const sz = Math.max(0, c.d / 2 - f.z1 - 0.2);
  return { kind, x: c.x + (r() * 2 - 1) * sx, y, z: c.z + (r() * 2 - 1) * sz, ...t };
}
const fits = (kind, c) => {
  const least = Math.min(c.w, c.d);
  if (kind === 'duct' || kind === 'unit') return least >= 1.8 && Math.max(c.w, c.d) >= MIN[kind];
  if (kind === 'skylight') return least >= 2.6;
  return least >= MIN[kind];
};
const SIDES = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
]; // a quarter turn's facing: south, east, north, west

// Something standing along a roof's edge, facing out: a board on legs, a sign of letters.
function onEdge(kind, room, e, y, r, more) {
  const side = e % 2 === 0 ? room.w : room.d;
  const deep = e % 2 === 0 ? room.d : room.w;
  const [nx, nz] = SIDES[e];
  if (kind === 'billboard') {
    const w = Math.min(clamp(side * 0.5, 7, 14), side - 3);
    const inn = 2.4;
    return { kind, x: room.x + nx * (deep / 2 - inn), y, z: room.z + nz * (deep / 2 - inn), q: e, w, d: 0.8, h: 1.8 + w / 2, pic: Math.floor(r() * BOARDS.length), ...more };
  }
  const w = Math.min(clamp(side * (more?.far ? 0.9 : 0.7), 8, 26), side - 1);
  const inn = more?.far ? 0.9 : 1.6;
  return { kind, x: room.x + nx * (deep / 2 - inn), y, z: room.z + nz * (deep / 2 - inn), q: e, w, d: 0.6, h: 1.4 + w / 4, name: Math.floor(r() * SIGNS.length), ...more };
}

// What stands on a building's roofs (not its crown, nor what the skyline keeps).
export function roofOf(b) {
  const cls = classOf(b);
  const crown = crownOf(b);
  const r = run(b.id, 5);
  const out = [];
  const rooms = roomOn(b, crown, cls);
  rooms.forEach((room, n) => {
    const M = room.strip ? 0.9 : 1.8; // (in from the parapet)
    const iw = room.w - 2 * M;
    const id = room.d - 2 * M;
    if (iw < 1.8 || id < 1.8) return;
    const nx = Math.max(1, Math.floor(iw / ROOFS.cell));
    const nz = Math.max(1, Math.floor(id / ROOFS.cell));
    const cw = iw / nx;
    const cd = id / nz;
    let cells = [];
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) cells.push({ x: room.x - iw / 2 + (i + 0.5) * cw, z: room.z - id / 2 + (j + 0.5) * cd, w: cw, d: cd });
    // (taken: a square a big thing stands in or over)
    const take = (t, pad = 0.3) => {
      const f = footprint(t);
      cells = cells.filter((c) => c.x + c.w / 2 <= f.x0 - pad || c.x - c.w / 2 >= f.x1 + pad || c.z + c.d / 2 <= f.z0 - pad || c.z - c.d / 2 >= f.z1 + pad);
    };
    const whole = !room.strip && n === 0;
    if (whole) {
      // a helipad on a few of the flat-topped towers with the room for one
      if (cls === 'tower' && crown.type === 'flat' && Math.min(room.w, room.d) >= 19 && r() < 0.6) {
        const R = Math.min(9, (Math.min(room.w, room.d) - 4.5) / 2);
        const pad = { kind: 'helipad', x: room.x, y: room.y, z: room.z, q: 0, w: R * 2, d: R * 2, h: 0.3 };
        out.push(pad);
        take(pad);
      }
      // a board or a sign along an edge, more of them toward downtown
      const e = Math.floor(r() * 4);
      const board = cls !== 'tower' && cls !== 'shed' && Math.min(room.w, room.d) >= 12 && r() < (b.zone === 'core' ? 0.2 : b.zone === 'mid' ? 0.12 : 0.06);
      const sign = (cls === 'mid' || cls === 'low' || cls === 'shed') && Math.min(room.w, room.d) >= 12 && r() < (cls === 'shed' ? 0.35 : b.zone === 'outer' ? 0.05 : 0.13);
      if (board) {
        const t = onEdge('billboard', room, e, room.y, r);
        out.push(t);
        take(t, 0.8);
      }
      if (sign) {
        const t = onEdge('sign', room, (e + 2) % 4, room.y, r, { accent: crown.accent });
        out.push(t);
        take(t, 0.8);
      }
    }
    // the squares in a shuffled order, then what the roof wants into them, then a little more
    for (let i = cells.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [cells[i], cells[j]] = [cells[j], cells[i]];
    }
    let wants;
    if (cls === 'shed')
      // a warehouse: rows of skylights down its roof
      wants = cells.map((c) => (Math.round((c.x - room.x) / cw) % 2 === 0 ? 'skylight' : null));
    else if (room.ledge) wants = cells.map(() => (r() < 0.24 ? 'garden' : r() < 0.2 ? 'chairs' : r() < 0.3 ? 'unit' : r() < 0.15 ? 'duct' : null));
    else if (room.strip) wants = cells.map(() => (r() < 0.3 ? 'unit' : r() < 0.2 ? 'duct' : r() < 0.15 ? 'dish' : r() < 0.1 ? 'aerial' : null));
    else {
      wants = wantsFor(cls, b, r);
      while (wants.length < cells.length) wants.push(r() < FILL[cls] ? FILLERS[Math.floor(r() * FILLERS.length)] : null);
    }
    if (cls === 'tenement') wants = wants.map((k) => (k === 'unit' ? null : k));
    cells.forEach((c, i) => {
      const kind = wants[i];
      if (!kind || !fits(kind, c) || out.length >= ROOFS.most) return;
      out.push(make(kind, c, room.y, r, cls));
    });
  });
  return out;
}

// What the whole city sees of a building: its crown's cap, a tower's sign,
// and the red lights that warn aircraft off anything over ROOFS.lit.
export function skylineOf(b) {
  const out = [];
  if (!(b.h > ROOFS.lit)) return out;
  const crown = crownOf(b);
  const r = run(b.id, 7);
  const phase = hash(b.id, 9);
  const light = (x, y, z) => out.push({ kind: 'beacon', x, y, z, phase, rate: 0.55 + hash(b.id, 10) * 0.3 });
  const top = crown.tiers.length ? crown.tiers[crown.tiers.length - 1] : crown.deck;
  const y = crown.tiers.length ? top.y + top.h : top.y;
  if (crown.cap) {
    out.push({ kind: crown.cap.type, ...crown.cap });
    light(crown.cap.x, crown.cap.y + crown.cap.h + 0.5, crown.cap.z);
  } else {
    // two of the top's corners, across from each other (all four on the very tall)
    const corners = [
      [1, 1],
      [-1, -1],
      [1, -1],
      [-1, 1],
    ].slice(0, b.h > 170 ? 4 : b.h > ROOFS.tall ? 2 : 1);
    for (const [sx, sz] of corners) light(top.x + sx * (top.w / 2 - 0.6), y + 1, top.z + sz * (top.d / 2 - 0.6));
  }
  // a name across the top of some: on the plant's roof, on a setback's first step
  const tier = crown.type === 'flat' || crown.type === 'setback' ? crown.tiers[0] : null;
  if (tier && r() < (crown.type === 'flat' ? 0.5 : 0.25)) {
    const e = tier.w >= tier.d ? (r() < 0.5 ? 0 : 2) : r() < 0.5 ? 1 : 3;
    // (a step's sign stands on the step below, before the next one's wall)
    const next = crown.tiers[1];
    const room = { x: tier.x, z: tier.z, w: tier.w, d: tier.d };
    const t = onEdge('sign', room, e, tier.y + tier.h, r, { far: true, accent: crown.accent });
    const f = footprint(t);
    const clear = !next || f.x1 < next.x - next.w / 2 || f.x0 > next.x + next.w / 2 || f.z1 < next.z - next.d / 2 || f.z0 > next.z + next.d / 2;
    if (clear && t.y + t.h <= ROOFS.cap) out.push(t);
  }
  return out;
}

// ── what is solid ──
const SOLID = new Set(['stair', 'lift', 'tank', 'cooler', 'billboard', 'sign']);
export function solidsOf(b) {
  const out = [];
  const crown = crownOf(b);
  for (const t of crown.tiers) out.push({ x0: t.x - t.w / 2, x1: t.x + t.w / 2, z0: t.z - t.d / 2, z1: t.z + t.d / 2, y0: t.y, y1: t.y + t.h });
  const c = crown.cap;
  // (a pyramid as two boxes inside it: he can clip its slope's skin, never hit air)
  if (c?.type === 'pyramid') for (const [k, kh] of [[0.5, 0.5], [0.25, 0.75]]) out.push({ x0: c.x - (c.w * k) / 2, x1: c.x + (c.w * k) / 2, z0: c.z - (c.d * k) / 2, z1: c.z + (c.d * k) / 2, y0: c.y, y1: c.y + c.h * kh });
  for (const t of [...roofOf(b), ...skylineOf(b)]) if (SOLID.has(t.kind)) out.push({ ...footprint(t), y0: t.y, y1: t.y + t.h });
  return out;
}

// The buildings by the tile their middle is in.
export function roofTiles(world) {
  const tiles = new Map();
  for (const b of world.buildings) {
    const key = tileOf(b.x, b.z);
    if (!tiles.has(key)) tiles.set(key, []);
    tiles.get(key).push(b.id);
  }
  return tiles;
}

// The roofs' solids among the map's boxes (each its building's, so a hit on
// one is a hit on the tower: ./demolish.js's keyOf), in the map's own index,
// and the buildings by tile. Done once, to the world the scene and the
// rules share.
export function addRoofs(world) {
  if (world.roofTiles) return world;
  for (const b of world.buildings)
    for (const s of solidsOf(b)) {
      const box = { id: world.boxes.length, ...s, building: b.id, roof: true };
      world.boxes.push(box);
      for (let gx = Math.floor(box.x0 / 100); gx <= Math.floor(box.x1 / 100); gx++)
        for (let gz = Math.floor(box.z0 / 100); gz <= Math.floor(box.z1 / 100); gz++) {
          const key = gx * 1000 + gz;
          if (!world.grid.has(key)) world.grid.set(key, []);
          world.grid.get(key).push(box);
        }
    }
  world.stamp = new Uint32Array(world.boxes.length);
  world.roofTiles = roofTiles(world);
  world.roofBoxes = new Map();
  for (const box of world.boxes) if (box.roof) world.roofBoxes.set(box.building, [...(world.roofBoxes.get(box.building) ?? []), box]);
  return world;
}

// A tower's top bitten off (./demolish.js, STAGES[0] or more): its roof's
// solids go with it, put under the world where nothing looks for them; mended
// under that, they are back. (A box of no height would still stop him.)
const GONE = -1000;
export function settle(world, id, d) {
  for (const box of world.roofBoxes?.get(id) ?? []) {
    box.full ??= [box.y0, box.y1];
    [box.y0, box.y1] = d >= STAGES[0] ? [GONE, GONE] : box.full;
  }
}
