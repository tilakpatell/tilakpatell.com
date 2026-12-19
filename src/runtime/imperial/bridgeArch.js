// The bridge’s hero architecture: what the Imperial-II bridge of the films carries that the room
// (./bridge.js) draws only roughly, built into the room by bridge.js. Every place is read from
// ./bridgePlan.js, the one plan of the bridge (x starboard, z aft, the command deck at y 0, the crew
// pits’ floor at y −1.7, the viewports on a circle of 9 m about the origin, forward of z 0).
//
//   LUMINAIRES, STAIRS, MULLIONS: where the wall lamps, the pit stairs and the viewport struts go  (pure)
//     Each wall lamp names the row of the lamps’ table its light is (`fixture`): the jambs’ are
//     the room’s own side rows (bridge.js’s `side-port`, `side-starboard`); the aft door’s two are
//     a row each, a light at its own face. `outer`: its housing’s width and height, inside the flat
//     of the face it hangs on (`face`), `proud` off it.
//   PIT_RUNS: each wall of a pit’s outline as the room lines it with consoles: where the consoles
//     start and stop short of each corner (`start`, `end`: the other wall’s consoles’ face), and the
//     bays left open for a stair (`gaps`, framed by jambs)  (pure)
//   GUSSETS: the pits’ floor brackets, each corner’s clear of both walls’ consoles  (pure)
//   CRESTS: the Empire’s crest on the side stations’ bulkheads, four, each its place and facing  (pure)
//   ARCH_FIXTURES: the rows the arch adds: the aft lamps’ two, each a light at its own jamb  (pure)
//   buildBridgeArch({ scene, scan, floors, fixtures, hero }) → { group, fixtures, faces, set, count, dispose }
//     `group` (bridge-arch-hero) is static architecture and goes into the room’s baked light like
//     the rest of the room; `fixtures`: the room’s table and the arch’s together, an id used twice
//     refused; `set({ white, red })` dims the lit faces with the room’s lamps (./deckLamps.js’s `set`).
//     `hero`: what ./bridgeHero.js has drawn from the owner’s Blender kit ({ lamps, stairs, mullions },
//     each true where the kit’s part stands): those parts are not drawn again here.
// The bridge is the films’ command bridge alone: the Emperor’s holocomm is a chamber of its own off
// the command passage (./holocomm.js).
// The wall lamps (the stacked slotted lozenges) and the viewports’ armoured struts are the films’
// own Imperial sets (ESB, ROTJ); the stairs are compact, flush with each pit’s aft wall, clear of
// Piett and every crew post (the ruling on #3001), each through a framed opening in the aft wall’s
// consoles, clear of the outboard wall’s and of the aftmost chair (./bridgePhasing.test.js).
import * as T from 'three';
import { createKit } from './deckKit';
import { PIT_WALL, PLAN, VIEWPORTS } from './bridgePlan';

// Fittings use the kit’s frames: a fitting faces +z of its frame, turned by `yaw` about y.
const COOL = Object.freeze([2.9, 3.2, 3.55]), IVORY = Object.freeze([3.5, 3.1, 2.65]);
const side = (s) => (s < 0 ? 'port' : 'starboard');
// (a lamp’s housing stands this far off the face it hangs on: never in it, never flickering with it)
export const PROUD = 0.004;
// The wall lamps: the side stations’ four jambs (bridge.js’s frame at x ±9.815, z 3.153 ± 3.505,
// face at |x| 8.157, a 0.51 m rounded box of radius 0.075: its flat 0.36 m across) and the two
// cabinets flanking the aft door (centred at x ±1.663, their face at z 8.582, 0.464 m across: flat
// 0.314 m). Each housing is the kit’s (`outer`), narrower than the flat it hangs on.
export const LUMINAIRES = Object.freeze([
  ...[-1, 1].flatMap((s) => [-0.352, 6.658].map((z, i) => Object.freeze({
    id: `arch-lamp-${side(s)}-${i}`, at: [s * (8.157 - PROUD), 1.95, z], yaw: s < 0 ? Math.PI / 2 : -Math.PI / 2,
    w: 0.22, h: 2.36, columns: 2, slits: 7, tone: COOL, fixture: `side-${side(s)}`,
    kit: 'WallLampJamb', outer: Object.freeze([0.336, 2.55]), face: Object.freeze({ width: 0.36, height: 4.15, y: 2, at: s * 8.157 }),
  }))),
  ...[-1, 1].map((s) => Object.freeze({
    id: `arch-lamp-aft-${side(s)}`, at: [s * 1.663, 1.7, 8.582 - PROUD], yaw: Math.PI,
    w: 0.17, h: 2.31, columns: 1, slits: 8, tone: IVORY, fixture: `arch-lamp-aft-${side(s)}`,
    kit: 'WallLampAft', outer: Object.freeze([0.286, 2.5]), face: Object.freeze({ width: 0.314, height: 3.36, y: 1.62, at: 8.582, x: s * 1.663 }),
  })),
]);
// A steep ship’s stair down the outboard aft corner of each pit, compact and flush with the pit’s
// aft wall (z 6.5), forward to its floor: inboard of the outboard wall’s consoles (|x| 5.13) and
// outboard of the aftmost chair (|x| 4.20), through an opening in the aft wall’s consoles. Its
// width and run are the kit’s `PitStair` (0.64 m across, 1.12 m from the lip to its foot).
export const STAIRS = Object.freeze([-1, 1].map((s) => Object.freeze({
  id: `arch-stair-${side(s)}`, x: s * 4.75, top: PLAN.pit.aft, foot: PLAN.pit.aft - 1.12, width: 0.64, risers: 7,
})));
// The opening a stair goes down through: a centimetre clear each side of it, then a jamb.
export const JAMB = 0.05;
const BAY = 0.01;
// The viewports’ shared edges lean (the bays’ trapezoids alternate): one armoured strut on each, ten,
// from the sill consoles’ crest to the header’s underside, following the frame between the two bays.
// `lean`: how far its foot stands toward the next bay (+x of its frame) and its head back from it,
// `along(y)`: where its middle is across its frame at a height.
export const MULLIONS = Object.freeze(Array.from({ length: VIEWPORTS.bays + 1 }, (_, k) => {
  const m = k - (VIEWPORTS.bays + 1) / 2, a = (m + 0.5) * VIEWPORTS.step, r = VIEWPORTS.struts.radius;
  const { slope, foot, head } = VIEWPORTS.struts, sign = m % 2 ? -1 : 1;
  const along = (y) => sign * slope * (VIEWPORTS.middle - y);
  return Object.freeze({ angle: a, at: [Math.sin(a) * r, 0, -Math.cos(a) * r], yaw: -a, sign, slope, lean: along(foot), foot, head, along });
}));

// Where two walls of a pit meet at an angle θ inside it, each wall’s consoles stop depth / tan(θ/2)
// short of the corner: the two runs meet on the corner’s bisector and neither stands in the other.
const ring = PLAN.outline;
const corner = (i) => {
  const [px, pz] = ring[i], [ax, az] = ring[(i + ring.length - 1) % ring.length], [bx, bz] = ring[(i + 1) % ring.length];
  const ua = Math.hypot(ax - px, az - pz), ub = Math.hypot(bx - px, bz - pz);
  const ta = [(ax - px) / ua, (az - pz) / ua], tb = [(bx - px) / ub, (bz - pz) / ub];
  const angle = Math.acos(Math.max(-1, Math.min(1, ta[0] * tb[0] + ta[1] * tb[1])));
  const bis = [ta[0] + tb[0], ta[1] + tb[1]], bl = Math.hypot(...bis) || 1;
  return { at: [px, pz], angle, bisector: [bis[0] / bl, bis[1] / bl] };
};
export const PIT_CORNERS = Object.freeze(ring.map((_, i) => Object.freeze(corner(i))));
// The stairs’ openings, on the starboard outline (the port pit is its mirror): an edge’s gaps are
// distances along it from its first corner.
const bayOf = (st) => [Math.abs(st.x) - st.width / 2 - BAY - JAMB, Math.abs(st.x) + st.width / 2 + BAY + JAMB];
export const PIT_RUNS = Object.freeze(ring.map((from, j) => {
  const to = ring[(j + 1) % ring.length];
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const inset = (i) => PIT_WALL.depth / Math.tan(PIT_CORNERS[i].angle / 2);
  // (a stair’s bay where the edge is the pit’s aft wall)
  const gaps = from[1] === PLAN.pit.aft && to[1] === PLAN.pit.aft
    ? [bayOf(STAIRS[1])].map(([a, b]) => Object.freeze([Math.abs(from[0] - b), Math.abs(from[0] - a)].sort((p, q) => p - q)))
    : [];
  return Object.freeze({ from, to, length, start: inset(j), end: inset((j + 1) % ring.length), gaps: Object.freeze(gaps) });
}));
// The pits’ floor brackets: a vertical triangle at each corner, its tall edge and its rivet clear of
// both walls’ consoles (none at the outboard aft corner: the stair stands there).
export const GUSSETS = Object.freeze(PIT_CORNERS.filter((c) => !(c.at[0] === PLAN.pit.outer && c.at[1] === PLAN.pit.aft)).map((c) => {
  const d = (PIT_WALL.depth + 0.03) / Math.sin(c.angle / 2);
  return Object.freeze({ at: [c.at[0] + c.bisector[0] * d, c.at[1] + c.bisector[1] * d], toward: c.bisector, size: 0.3 });
}));
// The Empire’s crest on the side stations’ bulkheads: the panels either side of each station
// (bridge.js’s frame at x ±9.815, z 3.153, the panels’ face 1.5505 out of it at local x ±4.789,
// y 1.787), stood a little proud of the panels’ face. `local`: its place in the station’s frame.
export const CREST = Object.freeze({ diameter: 1.25, proud: 0.012, face: 1.53 + 0.0205 });
export const CRESTS = Object.freeze([-1, 1].flatMap((s) => [-1, 1].map((u) => {
  const yaw = -s * Math.PI / 2, lz = CREST.face + CREST.proud, lx = u * 4.789;
  // (the station’s frame turned by its yaw: local x along (cos, −sin), local z along (sin, cos))
  return Object.freeze({
    id: `crest-${side(s)}-${u < 0 ? 'fore' : 'aft'}`, local: Object.freeze([lx, 1.787, lz]), yaw,
    at: Object.freeze([s * 9.815 + Math.cos(yaw) * lx + Math.sin(yaw) * lz, 1.787, 3.153 - Math.sin(yaw) * lx + Math.cos(yaw) * lz]),
  });
})));
// (a lamp’s light, 15 cm out from its lit face, outboard of the door’s clear opening: at its own
// jamb, never in the doorway on the line everyone walks in on)
const before = (l, d = 0.22) => [l.at[0] + Math.sin(l.yaw) * d, l.at[1], l.at[2] + Math.cos(l.yaw) * d];
export const ARCH_FIXTURES = Object.freeze([
  // the aft door’s two lamps, each its own light at half the power the pair had as one
  ...LUMINAIRES.filter((l) => l.fixture.startsWith('arch-lamp-aft')).map((l) => Object.freeze({
    id: l.fixture, kind: 'glow', at: before(l), size: [l.w, l.h * 0.9], colour: IVORY.map((c) => c / 3.6), power: 1.2, reach: 4,
  })),
]);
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
export function buildBridgeArch({ scene, scan, floors = [0, PLAN.pit.floor], fixtures = [], hero = {} } = {}) {
  const taken = new Set(fixtures.map((f) => f.id));
  const twice = ARCH_FIXTURES.find((f) => taken.has(f.id));
  if (twice) throw new Error(`bridgeArch: fixture ${twice.id} is the room’s already`);
  const group = new T.Group();
  group.name = 'bridge-arch-hero';
  const kit = createKit({ scan, floors });
  const m = kit.m;
  const own = { geometries: [], materials: [] };
  const keep = (list, x) => (own[list].push(x), x);
  // the lit faces, dimmed with the room’s lamps
  const lits = [[COOL, 1], [COOL, 0.42], [IVORY, 1], [IVORY, 0.42]]
    .map(([c, k]) => ({ c, k, mat: keep('materials', new T.MeshBasicMaterial({ color: new T.Color(c[0] * k, c[1] * k, c[2] * k) })) }));
  const [cool, coolSoft, ivory, ivorySoft] = lits.map((l) => l.mat);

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

  // a. The wall lamps: a bevelled frame, a recessed black plate, gunmetal mullions, and a stack of
  // vertical slits, each a soft diffuser with a crisp core down its middle.
  for (const l of hero.lamps ? [] : LUMINAIRES) {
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

  // b. The pits: stairs with handrails and a coaming, the corners’ gussets.
  for (const st of hero.stairs ? [] : STAIRS) {
    const drop = -PLAN.pit.floor, run = st.top - st.foot, rise = drop / st.risers, tread = run / (st.risers - 1);
    const slope = Math.atan2(drop, run), length = Math.hypot(drop, run);
    for (let k = 1; k < st.risers; k++) {
      const z = st.top - (k - 0.5) * tread, y = -k * rise;
      // (everything inside the stair’s own width: its bay in the consoles is a centimetre wider)
      kit.box(m.gun, st.x, y - 0.02, z, st.width - 0.14, 0.04, tread + 0.05, { shape: 'soft' });
      kit.box(m.rubber, st.x, y + 0.003, z + 0.01, st.width - 0.24, 0.006, tread * 0.6);
      kit.box(m.trim, st.x, y - 0.005, z - tread / 2 - 0.02, st.width - 0.18, 0.03, 0.025);
    }
    for (const s of [-1, 1]) {
      const sx = st.x + s * (st.width / 2 - 0.045);
      kit.box(m.dark, sx, -drop / 2 - 0.08, (st.top + st.foot) / 2, 0.05, 0.24, length, { rx: -slope });
      const hx = st.x + s * (st.width / 2 - 0.03);
      kit.pipe([hx, PLAN.pit.floor + 0.92, st.foot - 0.05], [hx, 0.92, st.top + 0.05], 0.022, m.trim);
      kit.pipe([hx, 0.92, st.top + 0.05], [hx, 0.92, st.top + 0.22], 0.022, m.trim);
      for (const u of [0.15, 0.55, 0.95]) {
        const z = st.foot + u * run, y = PLAN.pit.floor + u * drop;
        kit.pipe([hx, y, z], [hx, y + 0.9, z], 0.016, m.gun);
      }
      kit.pipe([hx, 0, st.top + 0.2], [hx, 0.92, st.top + 0.2], 0.016, m.gun);
    }
    // the coaming: a raised lip round the opening, and the scuffed plate where boots step down
    kit.box(m.trim, st.x, 0.018, st.top + 0.03, st.width, 0.036, 0.06, { shape: 'soft' });
    kit.box(m.trim, st.x, 0.004, st.top + 0.2, st.width, 0.008, 0.26);
    for (let k = 0; k < 6; k++) kit.box(m.black, st.x, 0.009, st.top + 0.1 + k * 0.04, st.width - 0.08, 0.004, 0.012);
  }
  const gusset = shape('gusset', () => {
    const tri = new T.Shape();
    tri.moveTo(0, 0); tri.lineTo(0.3, 0); tri.lineTo(0, 0.3); tri.closePath();
    const g = new T.ExtrudeGeometry(tri, { depth: 0.02, bevelEnabled: true, bevelSegments: 2, bevelSize: 0.004, bevelThickness: 0.004 });
    return g.translate(0, 0, -0.01);
  });
  for (const s of [-1, 1]) {
    for (const g of GUSSETS) {
      const [dx, dz] = g.toward, x = s * g.at[0], z = g.at[1];
      put(gusset, m.gun, x, PLAN.pit.floor, z, { ry: Math.atan2(-dz, s * dx) });
      kit.box(m.trim, x, PLAN.pit.floor + 0.02, z, 0.05, 0.04, 0.05, { shape: 'round' });
    }
  }

  // c. The forward walk: armoured struts on the viewports’ edges, the threshold plates worn where
  // the watch crosses.
  for (const mu of hero.mullions ? [] : MULLIONS) {
    const rise = mu.head - mu.foot, lean = mu.lean, len = Math.hypot(2 * lean, rise), rz = Math.atan2(2 * lean, rise);
    frame(mu.at[0], 0, mu.at[2], mu.yaw, () => {
      const cy = (mu.foot + mu.head) / 2;
      kit.box(m.gun, 0, cy, -0.04, 0.1, len, 0.13, { rz });
      kit.box(m.dark, 0, cy, 0.04, 0.17, len - 0.06, 0.07, { shape: 'soft', rz });
      for (const s of [-1, 1]) kit.box(m.trim, s * 0.09 * Math.cos(rz), cy + s * 0.09 * Math.sin(rz), 0.05, 0.012, len - 0.1, 0.03, { rz });
      for (let k = 0; k < 7; k++) {
        const u = (k + 0.5) / 7, x = lean - 2 * lean * u, y = mu.foot + rise * u;
        kit.box(m.trim, x, y, 0.08, 0.028, 0.012, 0.028, { shape: 'round', rx: Math.PI / 2 });
      }
      kit.box(m.gun, lean, mu.foot + 0.03, 0.01, 0.24, 0.06, 0.2, { shape: 'soft' });
      kit.box(m.gun, -lean, mu.head - 0.03, 0.01, 0.24, 0.06, 0.2, { shape: 'soft' });
    });
  }
  for (const [x, z, w] of [[0, -4.75, 2.1], [0, 8.85, 2.86]]) {
    kit.box(m.trim, x, 0.003, z, w, 0.006, 0.16);
    for (let k = -2; k <= 2; k++) kit.box(m.black, x, 0.0065, z + k * 0.028, w - 0.06, 0.003, 0.01);
    for (const s of [-1, 1]) kit.box(m.gun, x + s * (w / 2 + 0.02), 0.004, z, 0.04, 0.008, 0.16);
  }

  for (const { geometry, material, list } of lots.values()) {
    const mesh = new T.InstancedMesh(geometry, material, list.length);
    list.forEach((t, i) => mesh.setMatrixAt(i, t));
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
    group, fixtures: [...fixtures, ...ARCH_FIXTURES],
    faces: { cool, ivory }, set,
    count: () => placed + kit.count(),
    dispose() {
      group.parent?.remove(group);
      kit.dispose();
      own.geometries.forEach((g) => g.dispose());
      own.materials.forEach((x) => x.dispose());
    },
  };
}
