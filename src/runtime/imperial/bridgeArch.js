// The bridge’s hero architecture: what the Imperial-II bridge of the films carries that the room
// (./bridge.js) draws only roughly. It is its own module, built beside the room and wired into it
// later; every place is in bridge.js’s metres (x starboard, z aft, the command deck at y 0, the
// crew pits’ floor at y −1.7, the viewports on a circle of 9 m about the origin, forward of z 0).
//
//   PALPATINE_PAD: the holocomm dais, port of the command walk and forward of the port pit,
//     where the Emperor’s hologram stands. `stand` is where one stands to face it: a person’s
//     yaw as the room counts it (yaw 0 faces −z, +yaw turns to port), so forward is
//     (−sin yaw, −cos yaw); the stand and a 0.5 m circle round it are clear floor, so a kneeling
//     foot stays off the pit’s lip. `mount`: the lens’s top over the deck, where a beam stands on
//     it. `reach`: how far from the dais’s middle one still stands at it.
//   PLAN: the room’s plan as numbers (the walk, the pits, the hull, who and what stands at the head)
//   pitEdge(|x|) → the pit’s forward edge, z;  inPit(x, z);  bridgeFloor(x, z): bridge.js’s floor,
//     less the repeater’s foot;  clearOfPad(x, z);  bridgeWalkClear(x, z): the floor less the dais  (pure)
//   padClearances() → metres from the dais’s edge to each thing near it  (pure)
//   LUMINAIRES, STAIRS, MULLIONS: where the wall lamps, the pit stairs and the viewport struts go  (pure)
//   ARCH_FIXTURES: the arch’s lit faces as ./deckLamps.js rows, so each one lights the room  (pure)
//   buildBridgeArch({ scene, scan, floors, fixtures }) → { group, fixtures, mount, faces, set, count, dispose }
//     `group` (named bridge-arch-hero) is left out of the room’s baked light; `fixtures`: the
//     room’s table and the arch’s together, an id used twice refused; `set({ white, red })`
//     dims the lit faces with the room’s lamps (./deckLamps.js’s `set`).
//
// Wave 2 (bridge.js): the room gives up its own jamb and door-flank strips where LUMINAIRES
// stand, opens its pit rails where STAIRS land, and takes ARCH_FIXTURES (the dais’s light among
// them) into BRIDGE_FIXTURES, so createLamps and scripts/imperial-tour-check.mjs see every fitting.
// palpatineRules.js imports PALPATINE_PAD from here.
import * as T from 'three';
import { createKit } from './deckKit';
import { tuneImperialMaterial } from './interiorPbr';

const STAND = Object.freeze({ x: -1.8, z: -5.7 });
const AT = Object.freeze([-3.4, 0, -5.3]);
export const PALPATINE_PAD = Object.freeze({
  at: AT,
  radius: 0.85,
  clearance: 0.2,
  reach: 1.8,
  mount: 0.17,
  // (facing the dais from the stand: forward (−sin, −cos) is the way to its centre)
  stand: Object.freeze({ ...STAND, yaw: Math.atan2(STAND.x - AT[0], STAND.z - AT[2]) }),
});

export const PLAN = Object.freeze({
  walk: 1.06,
  pit: Object.freeze({ inner: 1.2, outer: 5.4, fore: -4.8, aft: 6.5, floor: -1.7 }),
  // the pit’s outline on the starboard side (x is |x|)
  outline: Object.freeze([[1.2, -4.8], [3.9, -3.5], [5.4, -1.7], [5.4, 6.5], [1.2, 6.5]]),
  hull: 7.91,
  bounds: Object.freeze([-7.67, 7.67, -7.86, 8.05]),
  repeater: Object.freeze({ at: [0.74, -6.55], half: [0.51, 0.42] }),
  piett: Object.freeze({ at: [-1.6, -6.9], radius: 0.3 }),
  holotable: Object.freeze({ at: [2.55, -6.0], radius: 0.7 }),
});

export const pitEdge = (ax) => (ax < 3.9 ? -4.8 + (ax - 1.2) * (1.3 / 2.7) : -3.5 + (ax - 3.9) * 1.2);
export function inPit(x, z) {
  const ax = Math.abs(x);
  return ax >= PLAN.pit.inner && ax <= PLAN.pit.outer && z <= PLAN.pit.aft && z >= pitEdge(ax);
}

// bridge.js’s `walkable`, and its repeater’s foot, as they are
export function bridgeFloor(x, z) {
  const ax = Math.abs(x);
  if (Math.hypot(ax, Math.min(0, z)) > PLAN.hull || ax > PLAN.bounds[1] || z > PLAN.bounds[3]) return false;
  const { at, half } = PLAN.repeater;
  if (Math.abs(x - at[0]) < half[0] && Math.abs(z - at[1]) < half[1]) return false;
  if (ax < PLAN.walk || z > 6.66 || ax > 5.56) return true;
  return z < pitEdge(ax) - 0.28;
}

export const clearOfPad = (x, z) => Math.hypot(x - AT[0], z - AT[2]) >= PALPATINE_PAD.radius + PALPATINE_PAD.clearance;
export const bridgeWalkClear = (x, z) => bridgeFloor(x, z) && clearOfPad(x, z);

function toSegment(px, pz, [ax, az], [bx, bz]) {
  const dx = bx - ax, dz = bz - az;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - ax - t * dx, pz - az - t * dz);
}

// metres from the dais’s rim to each neighbour’s nearest point (negative: they overlap)
export function padClearances() {
  const [x, , z] = AT, r = PALPATINE_PAD.radius, ax = Math.abs(x);
  const ring = PLAN.outline;
  const pit = Math.min(...ring.map((p, i) => toSegment(ax, z, p, ring[(i + 1) % ring.length])));
  const { at: rp, half } = PLAN.repeater;
  const rx = Math.max(0, Math.abs(x - rp[0]) - half[0]), rz = Math.max(0, Math.abs(z - rp[1]) - half[1]);
  return {
    walk: ax - r - PLAN.walk,
    pit: (inPit(x, z) ? -pit : pit) - r,
    repeater: Math.hypot(rx, rz) - r,
    piett: Math.hypot(x - PLAN.piett.at[0], z - PLAN.piett.at[1]) - r - PLAN.piett.radius,
    holotable: Math.hypot(x - PLAN.holotable.at[0], z - PLAN.holotable.at[1]) - r - PLAN.holotable.radius,
    hull: PLAN.hull - Math.hypot(ax, Math.min(0, z)) - r,
  };
}

// Fittings use the kit’s frames: a fitting faces +z of its frame, turned by `yaw` about y.
const COOL = Object.freeze([2.9, 3.2, 3.55]), IVORY = Object.freeze([3.5, 3.1, 2.65]), DATA = Object.freeze([1.36, 1.98, 2.2]);
// The wall lamps: the side stations’ four jambs (bridge.js’s frame at x ±9.815, z 3.153 ± 3.505,
// face at |x| 8.157) and the two cabinets flanking the aft door (their face at z 8.582).
export const LUMINAIRES = Object.freeze([
  ...[-1, 1].flatMap((s) => [-0.352, 6.658].map((z, i) => Object.freeze({
    id: `arch-lamp-${s < 0 ? 'port' : 'starboard'}-${i}`, at: [s * 8.157, 1.95, z], yaw: s < 0 ? Math.PI / 2 : -Math.PI / 2,
    w: 0.42, h: 2.6, columns: 2, slits: 7, tone: COOL,
  }))),
  ...[-1, 1].map((s) => Object.freeze({
    id: `arch-lamp-aft-${s < 0 ? 'port' : 'starboard'}`, at: [s * 1.672, 1.7, 8.582], yaw: Math.PI,
    w: 0.4, h: 2.9, columns: 1, slits: 8, tone: IVORY,
  })),
]);
// A steep ship’s stair down the outboard aft corner of each pit, from the deck’s edge at the pit’s
// aft wall (z 6.5) forward to its floor: clear of the consoles (x 2.52, 3.92) and their chairs.
export const STAIRS = Object.freeze([-1, 1].map((s) => Object.freeze({
  id: `arch-stair-${s < 0 ? 'port' : 'starboard'}`, x: s * 4.95, top: 6.5, foot: 5.3, width: 0.72, risers: 7,
})));
// The viewports’ shared edges lean (the bays’ trapezoids alternate): one armoured strut on each,
// ten, from the sill (y 0.86) to the header (y 3.68). `lean`: how far its foot stands toward the
// next bay (+x of its frame) and its head back from it.
const STEP = (Math.PI * 16) / 180;
export const MULLIONS = Object.freeze(Array.from({ length: 10 }, (_, k) => {
  const m = k - 5, a = (m + 0.5) * STEP, r = 8.86;
  return Object.freeze({ angle: a, at: [Math.sin(a) * r, 0, -Math.cos(a) * r], yaw: -a, lean: m % 2 ? -0.44 : 0.44, foot: 0.86, head: 3.68 });
}));
// The data trenches down the middle of each pit, between its two rows of consoles.
export const TRENCHES = Object.freeze([-1, 1].map((s) => Object.freeze({ x: s * 3.22, from: -3.3, to: 5.1 })));

// (a lamp’s lit face, 7 cm out from the wall it hangs on)
const face = (l) => [l.at[0] + Math.sin(l.yaw) * 0.07, l.at[1], l.at[2] + Math.cos(l.yaw) * 0.07];
export const ARCH_FIXTURES = Object.freeze([
  ...LUMINAIRES.map((l) => ({ id: l.id, kind: 'glow', at: face(l), size: [l.w * 0.8, l.h * 0.9], colour: l.tone.map((c) => c / 3.6), power: 1.5, reach: 4 })),
  ...TRENCHES.map((t) => ({ id: `arch-trench-${t.x < 0 ? 'port' : 'starboard'}`, kind: 'glow', at: [t.x, -1.66, (t.from + t.to) / 2], size: [0.06, t.to - t.from], colour: [0.62, 0.9, 1], power: 0.9, reach: 2.6 })),
  ...[-1, 1].map((s) => ({ id: `arch-status-${s < 0 ? 'port' : 'starboard'}`, kind: 'glow', at: [s * 0.98, 1.0, -8.8], size: [0.4, 0.09], colour: [0.62, 0.9, 1], power: 0.45, reach: 1.5 })),
  { id: 'arch-holocomm', kind: 'glow', at: [AT[0], 0.05, AT[2]], size: [0.8, 0.8], colour: [0.5, 0.72, 1], power: 0.6, reach: 1.8 },
]);

// A contact shadow’s falloff: full under a thing’s foot (to 0.55 of the decal’s radius), gone at
// its edge, so it is darkest where the thing meets the floor (pure data).
export function shadowAlpha(r) {
  const t = Math.min(1, Math.max(0, (r - 0.55) / 0.45));
  return (1 - t * t * (3 - 2 * t)) ** 2;
}
function shadowTexture(n = 64) {
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const a = Math.round(255 * shadowAlpha(Math.hypot((x + 0.5) / n - 0.5, (y + 0.5) / n - 0.5) * 2));
    data.set([a, a, a, 255], (y * n + x) * 4);
  }
  const tex = new T.DataTexture(data, n, n, T.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

// A status board’s face: bars, a sweep grid and a band of figures in the tactical pale blue (pure data).
function statusTexture(seed, w = 128, h = 32) {
  const data = new Uint8Array(w * h * 4);
  let s = seed;
  const rng = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const bars = Array.from({ length: 12 }, () => 4 + Math.floor(rng() * 20));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let l = 0.05;
    if (x < 72) { const b = Math.floor(x / 6); if (x % 6 < 4 && y > 4 && y < 4 + bars[b]) l = b === 7 ? 0.95 : 0.55; }
    else if ((x % 8 === 0 || y % 8 === 0) && x > 78) l = 0.3;
    if (y > 26 && x > 80 && x % 5 < 3) l = 0.7;
    const amber = x < 72 && Math.floor(x / 6) === 7;
    data.set([amber ? 255 * l : 120 * l, amber ? 170 * l : 205 * l, amber ? 70 * l : 255 * l, 255], (y * w + x) * 4);
  }
  const tex = new T.DataTexture(data, w, h, T.RGBAFormat);
  tex.colorSpace = T.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function roundRect(path, w, h, r) {
  path.moveTo(-w / 2 + r, -h / 2);
  path.lineTo(w / 2 - r, -h / 2); path.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  path.lineTo(w / 2, h / 2 - r); path.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  path.lineTo(-w / 2 + r, h / 2); path.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
  path.lineTo(-w / 2, -h / 2 + r); path.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  return path;
}
// a stadium: a slit with round ends, w across
function pill(w, h) {
  const s = new T.Shape(), r = w / 2, k = h / 2 - r;
  s.moveTo(-r, -k); s.absarc(0, -k, r, Math.PI, 0, false); s.lineTo(r, k); s.absarc(0, k, r, 0, Math.PI, false); s.closePath();
  return new T.ShapeGeometry(s, 12);
}
export function buildBridgeArch({ scene, scan, floors = [0, PLAN.pit.floor], fixtures = [] } = {}) {
  const taken = new Set(fixtures.map((f) => f.id));
  const twice = ARCH_FIXTURES.find((f) => taken.has(f.id));
  if (twice) throw new Error(`bridgeArch: fixture ${twice.id} is the room’s already`);
  const group = new T.Group();
  group.name = 'bridge-arch-hero';
  // (left out of the room’s baked light: its signature stays the room’s own)
  group.userData.roomLightExclude = true;
  group.userData.noLightmap = true;
  const kit = createKit({ scan, floors });
  const m = kit.m;
  const own = { geometries: [], materials: [], textures: [] };
  const keep = (list, x) => (own[list].push(x), x);
  // the lit faces, dimmed with the room’s lamps
  const lits = [[COOL, 1], [COOL, 0.42], [IVORY, 1], [IVORY, 0.42], [DATA, 1], [[0.5, 0.72, 1], 0.55]]
    .map(([c, k]) => ({ c, k, mat: keep('materials', new T.MeshBasicMaterial({ color: new T.Color(c[0] * k, c[1] * k, c[2] * k) })) }));
  const [cool, coolSoft, ivory, ivorySoft, data, emitter] = lits.map((l) => l.mat);
  // (the dais’s bronze-black takes the scan as every metal of the room does: ./deckSurface.js)
  const bronze = keep('materials', tuneImperialMaterial(new T.MeshPhysicalMaterial(), 'bronze', { scan, floors, colour: true }));
  const lens = keep('materials', new T.MeshPhysicalMaterial({ color: 0x04070b, metalness: 0, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.03 }));
  const shadowMap = keep('textures', shadowTexture());
  const shadow = keep('materials', new T.MeshBasicMaterial({ color: 0x000000, alphaMap: shadowMap, transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  const status = [11, 29].map((seed) => keep('materials', new T.MeshBasicMaterial({ map: keep('textures', statusTexture(seed)), color: new T.Color(1.5, 1.5, 1.5) })));

  // My own shapes, batched one instanced mesh a shape and material, in the kit’s frames too.
  const lots = new Map();
  let base = new T.Matrix4();
  let placed = 0;
  function frame(x, y, z, yaw, fn, tilt = 0) {
    kit.frame(x, y, z, yaw, () => {
      const old = base;
      base = base.clone().multiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(tilt, yaw, 0, 'YXZ')).setPosition(x, y, z));
      fn();
      base = old;
    }, tilt);
  }
  function put(geometry, material, x, y, z, { rx = 0, ry = 0, rz = 0, s = [1, 1, 1] } = {}) {
    const key = geometry.uuid + ':' + material.uuid;
    if (!lots.has(key)) lots.set(key, { geometry, material, list: [] });
    const t = new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz, 'YXZ')).scale(new T.Vector3(...s)).setPosition(x, y, z);
    lots.get(key).list.push(t.premultiply(base));
    placed++;
  }
  const shapes = new Map();
  const shape = (key, make) => shapes.get(key) ?? shapes.set(key, keep('geometries', make())).get(key);
  const flat = shape('flat', () => new T.PlaneGeometry());
  const ground = (x, y, z, w, d, yaw = 0) => put(flat, shadow, x, y, z, { rx: -Math.PI / 2, ry: yaw, s: [w, d, 1] });

  // a. The wall lamps: a bevelled frame, a recessed black plate, gunmetal mullions, and a stack of
  // vertical slits, each a soft diffuser with a crisp core down its middle.
  for (const l of LUMINAIRES) {
    const ringGeo = shape(`ring:${l.w}:${l.h}`, () => {
      const outer = roundRect(new T.Shape(), l.w + 0.09, l.h + 0.09, 0.05);
      outer.holes.push(roundRect(new T.Path(), l.w - 0.02, l.h - 0.02, 0.03));
      return new T.ExtrudeGeometry(outer, { depth: 0.03, bevelEnabled: true, bevelSegments: 3, bevelSize: 0.012, bevelThickness: 0.012, curveSegments: 6 });
    });
    const cw = l.w / l.columns, sh = l.h / l.slits;
    const slit = shape(`pill:${cw}:${sh}`, () => pill(cw * 0.46, sh * 0.84));
    const core = shape(`core:${cw}:${sh}`, () => pill(cw * 0.12, sh * 0.76));
    const [diffuse, bright] = l.tone === IVORY ? [ivorySoft, ivory] : [coolSoft, cool];
    frame(l.at[0], l.at[1], l.at[2], l.yaw, () => {
      put(ringGeo, m.gun, 0, 0, 0.035);
      kit.box(m.black, 0, 0, 0.012, l.w, l.h, 0.024);
      for (let c = 0; c < l.columns; c++) {
        const x = (c + 0.5) * cw - l.w / 2;
        for (let k = 0; k < l.slits; k++) {
          const y = (k + 0.5) * sh - l.h / 2;
          put(slit, diffuse, x, y, 0.026);
          put(core, bright, x, y, 0.028);
          if (k > 0) kit.box(m.dark, x, y - sh / 2, 0.045, cw * 0.72, 0.022, 0.035, { shape: 'soft' });
        }
        if (c > 0) kit.box(m.dark, c * cw - l.w / 2, 0, 0.045, 0.026, l.h, 0.04, { shape: 'soft' });
      }
      for (const s of [-1, 1]) {
        kit.box(m.trim, s * (l.w / 2 + 0.002), 0, 0.05, 0.012, l.h - 0.04, 0.02);
        kit.box(m.gun, 0, s * (l.h / 2 + 0.07), 0.03, l.w + 0.04, 0.05, 0.06, { shape: 'soft' });
        for (const u of [-1, 1]) kit.box(m.trim, u * (l.w / 2 + 0.02), s * (l.h / 2 + 0.07), 0.065, 0.018, 0.018, 0.012, { shape: 'round', rx: Math.PI / 2 });
      }
    });
  }

  // b. The pits: stairs with handrails and a coaming, the floor’s data trenches, the corners’ gussets.
  for (const st of STAIRS) {
    const drop = -PLAN.pit.floor, run = st.top - st.foot, rise = drop / st.risers, tread = run / (st.risers - 1);
    const slope = Math.atan2(drop, run), length = Math.hypot(drop, run);
    for (let k = 1; k < st.risers; k++) {
      const z = st.top - (k - 0.5) * tread, y = -k * rise;
      kit.box(m.gun, st.x, y - 0.02, z, st.width, 0.04, tread + 0.05, { shape: 'soft' });
      kit.box(m.rubber, st.x, y + 0.003, z + 0.01, st.width - 0.1, 0.006, tread * 0.6);
      kit.box(m.trim, st.x, y - 0.005, z - tread / 2 - 0.02, st.width - 0.04, 0.03, 0.025);
    }
    for (const s of [-1, 1]) {
      const sx = st.x + s * (st.width / 2 + 0.03);
      kit.box(m.dark, sx, -drop / 2 - 0.08, (st.top + st.foot) / 2, 0.05, 0.24, length, { rx: -slope });
      const hx = sx + s * 0.02;
      kit.pipe([hx, PLAN.pit.floor + 0.92, st.foot - 0.05], [hx, 0.92, st.top + 0.05], 0.022, m.trim);
      kit.pipe([hx, 0.92, st.top + 0.05], [hx, 0.92, st.top + 0.22], 0.022, m.trim);
      for (const u of [0.15, 0.55, 0.95]) {
        const z = st.foot + u * run, y = PLAN.pit.floor + u * drop;
        kit.pipe([hx, y, z], [hx, y + 0.9, z], 0.016, m.gun);
      }
      kit.pipe([hx, 0, st.top + 0.2], [hx, 0.92, st.top + 0.2], 0.016, m.gun);
    }
    // the coaming: a raised lip round the opening, and the scuffed plate where boots step down
    kit.box(m.trim, st.x, 0.018, st.top + 0.03, st.width + 0.14, 0.036, 0.06, { shape: 'soft' });
    kit.box(m.trim, st.x, 0.004, st.top + 0.2, st.width, 0.008, 0.26);
    for (let k = 0; k < 6; k++) kit.box(m.black, st.x, 0.009, st.top + 0.1 + k * 0.04, st.width - 0.08, 0.004, 0.012);
    ground(st.x, PLAN.pit.floor + 0.004, st.foot - 0.1, st.width + 0.5, 0.7);
  }
  for (const t of TRENCHES) {
    const y = PLAN.pit.floor, len = t.to - t.from, mid = (t.from + t.to) / 2;
    // (laid on the pit’s floor, flush-mounted: a black bed, the lit cells, the lips, the grate)
    kit.box(m.black, t.x, y + 0.004, mid, 0.16, 0.008, len);
    for (const s of [-1, 1]) kit.box(m.trim, t.x + s * 0.09, y + 0.007, mid, 0.022, 0.014, len + 0.04);
    const n = Math.floor(len / 0.3);
    for (let i = 0; i < n; i++) {
      const z = t.from + (i + 0.5) * (len / n);
      // (the telemetry: a pulse of brighter cells every few, the rest at a working glow)
      kit.box(i % 5 === 2 ? data : coolSoft, t.x, y + 0.0095, z, 0.05, 0.003, len / n - 0.08);
      kit.box(m.gun, t.x, y + 0.0125, z - len / n / 2, 0.16, 0.004, 0.018);
    }
  }
  const gusset = shape('gusset', () => {
    const tri = new T.Shape();
    tri.moveTo(0, 0); tri.lineTo(0.3, 0); tri.lineTo(0, 0.3); tri.closePath();
    const g = new T.ExtrudeGeometry(tri, { depth: 0.02, bevelEnabled: true, bevelSegments: 2, bevelSize: 0.004, bevelThickness: 0.004 });
    return g.translate(0, 0, -0.01);
  });
  for (const s of [-1, 1]) {
    const ring = PLAN.outline;
    ring.forEach(([px, pz], i) => {
      // (none in the outboard aft corner: the stair stands there)
      if (px === PLAN.pit.outer && pz === PLAN.pit.aft) return;
      const [ax, az] = ring[(i + ring.length - 1) % ring.length], [bx, bz] = ring[(i + 1) % ring.length];
      const ua = Math.hypot(ax - px, az - pz), ub = Math.hypot(bx - px, bz - pz);
      let dx = (ax - px) / ua + (bx - px) / ub, dz = (az - pz) / ua + (bz - pz) / ub;
      const dl = Math.hypot(dx, dz) || 1;
      dx /= dl; dz /= dl;
      const x = s * (px + dx * 0.2), z = pz + dz * 0.2;
      put(gusset, m.gun, x, PLAN.pit.floor, z, { ry: Math.atan2(-dz, s * dx) });
      kit.box(m.trim, x, PLAN.pit.floor + 0.02, z, 0.05, 0.04, 0.05, { shape: 'round' });
      ground(x + s * dx * 0.12, PLAN.pit.floor + 0.004, z + dz * 0.12, 0.6, 0.6);
    });
  }

  // c. The forward walk: armoured struts on the viewports’ edges, the status housings beside the
  // middle bay, the threshold plates worn where the watch crosses.
  for (const mu of MULLIONS) {
    const rise = mu.head - mu.foot, len = Math.hypot(2 * mu.lean, rise), rz = Math.atan2(2 * mu.lean, rise);
    frame(mu.at[0], 0, mu.at[2], mu.yaw, () => {
      const cy = (mu.foot + mu.head) / 2;
      kit.box(m.gun, 0, cy, -0.04, 0.1, len, 0.14, { rz });
      kit.box(m.dark, 0, cy, 0.04, 0.17, len - 0.06, 0.07, { shape: 'soft', rz });
      for (const s of [-1, 1]) kit.box(m.trim, s * 0.09 * Math.cos(rz), cy + s * 0.09 * Math.sin(rz), 0.05, 0.012, len - 0.1, 0.03, { rz });
      for (let k = 0; k < 7; k++) {
        const u = (k + 0.5) / 7, x = mu.lean - 2 * mu.lean * u, y = mu.foot + rise * u;
        kit.box(m.trim, x, y, 0.08, 0.028, 0.012, 0.028, { shape: 'round', rx: Math.PI / 2 });
      }
      kit.box(m.gun, mu.lean, mu.foot + 0.03, 0.02, 0.24, 0.07, 0.2, { shape: 'soft' });
      kit.box(m.gun, -mu.lean, mu.head - 0.03, 0.02, 0.24, 0.07, 0.2, { shape: 'soft' });
    });
  }
  for (const s of [-1, 1]) {
    // (bay 0’s frame: its sill’s top at y 0.845, its glass 0.17 behind z −9)
    frame(s * 0.98, 0.845, -8.96, 0, () => {
      kit.box(m.dark, 0, 0.035, 0, 0.46, 0.07, 0.2, { shape: 'soft' });
      kit.box(m.black, 0, 0.012, 0, 0.5, 0.024, 0.22);
      frame(0, 0.085, 0.01, 0, () => {
        kit.box(m.gun, 0, 0, 0, 0.44, 0.1, 0.05, { shape: 'soft' });
        put(flat, status[s < 0 ? 0 : 1], 0, 0, 0.027, { s: [0.38, 0.075, 1] });
        kit.box(m.trim, 0, 0.056, 0.02, 0.44, 0.012, 0.06);
      }, -0.7);
    });
  }
  for (const [x, z, w] of [[0, -4.75, 2.1], [0, 8.85, 2.86]]) {
    kit.box(m.trim, x, 0.003, z, w, 0.006, 0.16);
    for (let k = -2; k <= 2; k++) kit.box(m.black, x, 0.0065, z + k * 0.028, w - 0.06, 0.003, 0.01);
    for (const s of [-1, 1]) kit.box(m.gun, x + s * (w / 2 + 0.02), 0.004, z, 0.04, 0.008, 0.16);
  }

  // d. The holocomm dais, round and low: a lit ring under the plinth’s overhang, a second step
  // etched with radial marks and a ring, a lens ring round a recessed lens, the emitter at its
  // heart. One turned profile, bevelled at every edge, in 96 steps round.
  const [px, , pz] = AT, R = PALPATINE_PAD.radius, top = PALPATINE_PAD.mount;
  const arc = (cx, cy, rad, a0, a1) => Array.from({ length: 5 }, (_, i) => {
    const a = a0 + ((a1 - a0) * (i + 1)) / 5;
    return new T.Vector2(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
  });
  const body = shape('dais', () => new T.LatheGeometry([
    new T.Vector2(R - 0.09, 0), new T.Vector2(R - 0.09, 0.015), new T.Vector2(R - 0.015, 0.015),
    ...arc(R - 0.015, 0.03, 0.015, -Math.PI / 2, 0), new T.Vector2(R, 0.1),
    ...arc(R - 0.015, 0.1, 0.015, 0, Math.PI / 2), new T.Vector2(0.63, 0.115), new T.Vector2(0.63, top - 0.01),
    ...arc(0.62, top - 0.01, 0.01, 0, Math.PI / 2), new T.Vector2(0.19, top), new T.Vector2(0.19, top - 0.02), new T.Vector2(0, top - 0.02),
  ], 96));
  put(body, bronze, px, 0, pz);
  put(shape('dais-glow', () => new T.RingGeometry(R - 0.09, R - 0.01, 96).rotateX(-Math.PI / 2)), emitter, px, 0.003, pz);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, r = 0.44;
    kit.box(m.black, px + Math.cos(a) * r, top + 0.0005, pz + Math.sin(a) * r, i % 4 ? 0.22 : 0.3, 0.002, 0.008, { ry: -a });
  }
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2, r = R - 0.1;
    kit.box(m.trim, px + Math.cos(a) * r, 0.118, pz + Math.sin(a) * r, 0.03, 0.01, 0.03, { shape: 'round' });
  }
  put(shape('etch-ring', () => new T.TorusGeometry(0.58, 0.003, 8, 96).rotateX(Math.PI / 2)), m.black, px, top + 0.0005, pz);
  put(shape('lens-ring', () => new T.TorusGeometry(0.2, 0.026, 16, 64).rotateX(Math.PI / 2)), bronze, px, top, pz);
  put(shape('lens', () => new T.CylinderGeometry(0.19, 0.19, 0.02, 64)), lens, px, top - 0.015, pz);
  put(shape('emitter', () => new T.CircleGeometry(0.055, 48).rotateX(-Math.PI / 2)), emitter, px, top - 0.004, pz);
  ground(px, 0.001, pz, (R * 2) / 0.55, (R * 2) / 0.55);
  const mount = new T.Object3D();
  mount.name = 'palpatine-mount';
  mount.position.set(px, PALPATINE_PAD.mount, pz);
  group.add(mount);

  for (const { geometry, material, list } of lots.values()) {
    const mesh = new T.InstancedMesh(geometry, material, list.length);
    list.forEach((t, i) => mesh.setMatrixAt(i, t));
    if (material === shadow) { mesh.renderOrder = 1; mesh.castShadow = mesh.receiveShadow = false; }
    group.add(mesh);
  }
  kit.build(group);
  scene?.add(group);
  function set({ white = 1, red = 0 } = {}) {
    // (the alarm dims the lamps’ white and tints them toward its red, as the room’s faces do)
    for (const { c, k, mat } of lits) mat.color.setRGB((c[0] * white + 0.6 * red) * k, c[1] * white * k, c[2] * white * k);
  }
  set();
  return {
    group, mount, fixtures: [...fixtures, ...ARCH_FIXTURES],
    faces: { cool, ivory, data, emitter }, set,
    count: () => placed + kit.count(),
    dispose() {
      group.parent?.remove(group);
      kit.dispose();
      own.geometries.forEach((g) => g.dispose());
      own.materials.forEach((x) => x.dispose());
      own.textures.forEach((x) => x.dispose());
    },
  };
}
