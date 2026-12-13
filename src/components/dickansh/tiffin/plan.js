// The Tiffin House, on Granby Ct, as plain
// data: the lot east of the turning circle that was a neighbour's
// (./../granbyplan.js COURT), its building, the dining hall and the kitchen,
// where everything stands, where the staff and the guests walk, and where
// the camera comes down to over each station. No three.js, so it's tested in
// Node; ./house.js builds from these numbers and ../granbyplan.js walks them,
// so what's drawn is what's walked. World metres; the front looks down −x,
// at the court.
//
// TIFFIN: { lot, box, floor, ceiling, front, partition, door, swing, pass,
//   counter, wash, tables, stations, shelves, cylinders, sink, forecourt }
// SEATS: [{ table, i, x, z, face }] every chair, `face` the yaw sat facing
//   (hall.js's: 0 looks down −z)
// STATIONS: the kitchen's stations by kind: { kind, box, top, stand: [x, z],
//   face, eye: [x, y, z], look: [x, y, z] }
// FRONT_LEAF, SWING_LEAF, OPEN: the doors' leaves (./doors.js draws them, ./doorway.js moves them)
// doorSolids() → the leaves where they stand open; tiffinSolids() → the walk's solids (those too);
//   tiffinFloors() → its floors
// nearTo(x, z, y, { job }) → what F does where you stand: { id, label } or null
//   (a chair to sit on, the manager, the order window, a station)
// route(from, to, { avoid, must }) → [[x, z], …] the way between two of NODES's
//   places, along the hall's and the kitchen's aisles (for the staff and the
//   guests); `avoid`: station kinds whose close-up the way keeps out of
//   (seenFrom), but for its first and last metre, where it may start or end at
//   one; where no way keeps out of all of them, out of as many as it can, and
//   always out of `must`'s (the one you're working at); the shortest way if
//   none keeps out of those
// seenFrom(kind, x, z) → whether someone stood at x, z is in that station's
//   close-up: any of their body, feet to head and a quarter-metre either side,
//   inside its camera's frame (eye to look, 58° up and down, a 16:9 screen, a
//   tenth's margin)
// queueSpot(i) → [x, z] the i-th place in the line at the order window
// inside(x, z) → whether that's in the building

export const FLOOR = 0.15; // the floor, a step up off the court
export const CEILING = 3.7;
export const WALL = 0.25;
const PARAPET = 4.5;

const [X0, X1, Z0, Z1] = [24, 39, 69, 87];
const MID = 33; // the wall between the hall and the kitchen
const ZC = 78; // the middle of the front, the doors and the pass

export const TIFFIN = {
  // the lot (the neighbour's lot's walls: COURT.lot's 18 by 22) and the building on it
  lot: [22, 40, 67, 89],
  box: [X0, X1, Z0, Z1],
  floor: FLOOR,
  ceiling: CEILING,
  parapet: PARAPET,
  front: X0,
  partition: MID,
  // the front doors, a pair of glass doors under the board, and the windows either side
  door: [ZC - 1.2, ZC + 1.2],
  windows: [
    [70.6, 75.4],
    [80.6, 85.4],
  ],
  // the swing door from the hall to the kitchen, at the north end of the wall between
  swing: [84.3, 85.9],
  // the pass: a counter in the wall between, open over it, where the orders come in and the plates go out
  pass: [ZC - 2, ZC + 2],
  passTop: 1.05,
  passLintel: 2.25,
  // the cash counter by the doors, the manager behind it, the till and the Lakshmi picture
  counter: [24.5, 27.7, 72.2, 73.0],
  manager: [26.1, 71.4],
  // the hand-wash basin on the south wall, the menu boards over the hall
  wash: [29.4, 30.6, 69.25, 69.75],
  // eight tables of four: six in the hall's north half, two by the window at the south
  tables: [
    [26.0, 82.2],
    [28.4, 82.2],
    [30.8, 82.2],
    [26.0, 85.2],
    [28.4, 85.2],
    [30.8, 85.2],
    [29.0, 71.6],
    [31.4, 71.6],
  ],
  table: 0.9, // a table's side
  tableTop: 0.76,
  // the kitchen's dressing: steel shelves on the south wall, the gas cylinders, the sink
  shelves: [36.8, 38.75, 69.25, 69.8],
  cylinders: [
    [38.35, 83.2],
    [38.35, 83.8],
  ],
  sink: [37.4, 38.75, 85.4, 86.75],
  // the dry store: two crates of onions and tomatoes and three sacks of rice and dal on the floor
  // against the wall between, from the pass's end to the swing door (./props.js; ./house.js on `low`)
  store: [MID + WALL / 2, MID + WALL / 2 + 0.55, 80.6, 84.0],
  // out front: the benches, the tiffin cart, the board over the doors
  benches: [
    [22.7, 72.4],
    [22.7, 83.6],
  ],
  cart: [22.6, 87.6],
  // the banana plants tied either side of the doors, out on the forecourt by the step (./front.js)
  plants: [
    [X0 - 1.0, ZC - 1.62],
    [X0 - 1.0, ZC + 1.62],
  ],
  board: { x: X0 - 0.12, z0: 70.5, z1: 85.5, y0: 3.75, y1: 4.95 },
};

// the doors' leaves: the front's pair on pivots inside the opening, at its jambs, opening inward a little
// short of square; the swing door's on a hinge in the middle of the wall between, at its south jamb,
// opening into the kitchen (its hall side is where everyone comes up to it: a leaf swung out there
// would stand in their way). Each leaf as wide as its half of the opening less its jamb's lining
export const FRONT_LEAF = { x: X0 + WALL / 2 - 0.06, w: (TIFFIN.door[1] - TIFFIN.door[0]) / 2 - 0.025 };
export const SWING_LEAF = { w: TIFFIN.swing[1] - TIFFIN.swing[0] };
export const OPEN = { front: (Math.PI / 2) * 0.95, swing: (Math.PI / 2) * 0.92 };
// where each leaf stands wide open, as a box the walk keeps out of: the front's along their jambs into
// the hall, the swing door's along the kitchen's side of the wall (open only while someone comes
// through, shut in the gap with no one near, where there's no one to walk into it)
export function doorSolids() {
  const out = [];
  const leaf = (hx, hz, a, w) => {
    // (a pivot turned by a: its leaf runs along (cos a, −sin a), as three turns about y)
    const tx = hx + Math.cos(a) * w;
    const tz = hz - Math.sin(a) * w;
    out.push({ box: [Math.min(hx, tx) - 0.03, Math.max(hx, tx) + 0.03, Math.min(hz, tz) - 0.03, Math.max(hz, tz) + 0.03], y0: 0, y1: FLOOR + 2.3 });
  };
  const [d0, d1] = TIFFIN.door;
  leaf(FRONT_LEAF.x, d0 + 0.02, -Math.PI / 2 + OPEN.front, FRONT_LEAF.w);
  leaf(FRONT_LEAF.x, d1 - 0.02, Math.PI / 2 - OPEN.front, FRONT_LEAF.w);
  leaf(MID, TIFFIN.swing[0], -Math.PI / 2 + OPEN.swing, SWING_LEAF.w);
  return out;
}

const H = 0.92; // a worktop's height
const SIDE = 0.17; // how far to the cook's right the station's camera looks
const back = X1 - WALL; // the kitchen's back wall's face
// the stations: where each is, the top it's worked on, where the cook stands
// and faces, and where the camera comes down to
const station = (kind, box, stand, face, top = H) => {
  const cx = (box[0] + box[1]) / 2;
  const cz = (box[2] + box[3]) / 2;
  const [sx, sz] = stand;
  // the eye: high over the cook's side of the top, looking well down into the
  // work (into the pot, onto the tawa's face), the work a little over the
  // screen's middle and the worktop's things under it, above the panel; and
  // a little to the cook's right (SIDE), so the worktop is in the screen's
  // left three quarters, the main ticket down the right not over it
  const dx = cx - sx;
  const dz = cz - sz;
  const d = Math.hypot(dx, dz) || 1;
  const ux = dx / d;
  const uz = dz / d;
  // (the cook's right, as ../spots.js frameOf has it)
  const rx = -uz * SIDE;
  const rz = ux * SIDE;
  return {
    kind,
    box,
    top,
    stand,
    face,
    eye: [sx + ux * 0.3 + rx, top + 1.15, sz + uz * 0.3 + rz],
    look: [cx - ux * 0.12 + rx, top, cz - uz * 0.12 + rz],
  };
};
// (faces: the walk's yaw, ../walk.js forwardOf: 0 looks down −z, −π/2 down +x,
// π/2 down −x, π down +z)
export const STATIONS = {
  tawa: station('tawa', [back - 1.1, back, 72.6, 75.4], [36.9, 74.0], -Math.PI / 2),
  stove: station('stove', [back - 1.1, back, 76.4, 78.8], [36.9, 77.6], -Math.PI / 2),
  fryer: station('fryer', [back - 1.1, back, 79.8, 82.2], [36.9, 81.0], -Math.PI / 2),
  steamer: station('steamer', [34.3, 36.7, Z0 + WALL, 70.5], [35.5, 71.5], 0),
  plating: station('plating', [35.4, 36.4, 76.4, 79.6], [34.75, 78.0], -Math.PI / 2),
  coffee: station('coffee', [34.4, 36.8, 85.5, Z1 - WALL], [35.6, 84.6], Math.PI),
};
// what each station's view must show, the work, its bins and its tools, as a box in the view's
// tan space from its eye (u across, v down: ./framing.js), measured on its view as laid out at
// 16:9; the view is fitted to the part of the screen the HUD leaves free (./TiffinHud.jsx)
const FRAMES = {
  tawa: { u: [-0.82, 0.47], v: [-0.4, 0.23] },
  stove: { u: [-0.81, 0.5], v: [-0.33, 0.25] },
  fryer: { u: [-0.34, 0.58], v: [-0.39, 0.25] },
  steamer: { u: [-0.25, 0.31], v: [-0.31, 0.17] },
  plating: { u: [-0.84, 0.46], v: [-0.45, 0.26] },
  coffee: { u: [-0.16, 0.53], v: [-0.26, 0.18] },
};
for (const [kind, frame] of Object.entries(FRAMES)) STATIONS[kind].frame = frame;
TIFFIN.stations = STATIONS;
export const STATION_NAMES = { tawa: 'the tawa', stove: 'the stove', fryer: 'the fryer', steamer: 'the idli steamer', plating: 'the plating table', coffee: 'the coffee counter' };

// every chair: four round a table, facing it
export const SEATS = TIFFIN.tables.flatMap(([x, z], table) =>
  [
    [0, -0.62, Math.PI],
    [0, 0.62, 0],
    [-0.62, 0, -Math.PI / 2],
    [0.62, 0, Math.PI / 2],
  ].map(([dx, dz, face], i) => ({ table, i, x: x + dx, z: z + dz, face })),
);

// the staff's and the guests' places, and the aisles between them
const PASS_HALL = [MID - 0.75, ZC];
export const NODES = {
  street: [16.5, ZC],
  out: [22.4, ZC],
  in: [25.6, ZC], // (past the open front leaves' tips, so the way to the cash counter clears the south one)
  aisle: [28.6, ZC],
  pass: PASS_HALL, // (the hall's side of the pass: the line's head, the server's pick-up)
  cash: [26.1, 74.0], // (before the counter: where a guest pays)
  manager: TIFFIN.manager,
  north: [28.6, 80.6], // (the aisle along the hall's north tables)
  far: [32.3, 80.6],
  swingHall: [32.3, 85.1],
  swingKitchen: [35.05, 85.05], // (past the swing door's leaf where it stands open into the kitchen)
  kitchen: [34.4, 81.0], // (the kitchen's own aisle, between the pass and the back wall's stations)
  kpass: [33.75, ZC], // (the kitchen's side of the pass, where the job's orders come in)
  ksouth: [34.0, 74.4], // (the kitchen's south end, by the tawa and the steamer)
  south: [29.0, 73.4], // (by the south tables)
  ...Object.fromEntries(Object.values(STATIONS).map((s) => [s.kind, s.stand])),
};
const EDGES = [
  ['street', 'out'],
  ['out', 'in'],
  ['in', 'aisle'],
  ['in', 'cash'],
  ['aisle', 'pass'],
  ['aisle', 'north'],
  ['aisle', 'south'],
  ['cash', 'south'],
  ['north', 'far'],
  ['far', 'swingHall'],
  ['swingHall', 'swingKitchen'],
  ['swingKitchen', 'kitchen'],
  ['swingKitchen', 'coffee'],
  ['kitchen', 'kpass'],
  ['kitchen', 'fryer'],
  ['fryer', 'stove'],
  ['stove', 'tawa'],
  ['kitchen', 'plating'],
  ['kpass', 'plating'],
  ['kpass', 'ksouth'],
  ['ksouth', 'tawa'],
  ['ksouth', 'steamer'],
  ['kitchen', 'coffee'],
];

// the way from one place to another (a place: a NODES name, a seat's index
// as 'seat:<n>', or a table's as 'table:<n>'): along the aisles, by the
// fewest turns
export function placeAt(name) {
  if (NODES[name]) return NODES[name];
  const [kind, n] = String(name).split(':');
  if (kind === 'seat' && SEATS[+n]) return [SEATS[+n].x, SEATS[+n].z];
  if (kind === 'table' && TIFFIN.tables[+n]) return TIFFIN.tables[+n];
  if (kind === 'queue') return queueSpot(+n);
  return null;
}
// the aisle a table's guests and its server come in by
function joinOf(name) {
  const [kind, n] = String(name).split(':');
  if (kind === 'queue') return 'aisle';
  const table = kind === 'seat' ? SEATS[+n]?.table : kind === 'table' ? +n : -1;
  if (table < 0 || table === undefined) return null;
  return TIFFIN.tables[table][1] < ZC ? 'south' : 'north';
}
// the station's camera, as a pinhole: its eye, and the frame's half-sizes as slopes
const VIEW = { fov: 58, aspect: 16 / 9, margin: 1.1 };
export function seenFrom(kind, x, z) {
  const s = STATIONS[kind];
  if (!s) return false;
  const [ex, ey, ez] = s.eye;
  const f = [s.look[0] - ex, s.look[1] - ey, s.look[2] - ez];
  const fl = Math.hypot(...f);
  const fw = f.map((v) => v / fl);
  // (right: forward × up; up′: right × forward)
  const rl = Math.hypot(fw[2], fw[0]) || 1;
  const rt = [-fw[2] / rl, 0, fw[0] / rl];
  const up = [rt[1] * fw[2] - rt[2] * fw[1], rt[2] * fw[0] - rt[0] * fw[2], rt[0] * fw[1] - rt[1] * fw[0]];
  const tv = Math.tan(((VIEW.fov / 2) * Math.PI) / 180) * VIEW.margin;
  const th = tv * VIEW.aspect;
  for (const h of [0.1, 0.5, 0.9, 1.3, 1.7])
    for (const side of [-0.25, 0, 0.25]) {
      const v = [x + rt[0] * side - ex, FLOOR + h - ey, z + rt[2] * side - ez];
      const d = v[0] * fw[0] + v[1] * fw[1] + v[2] * fw[2];
      if (d < 0.1) continue;
      const px = (v[0] * rt[0] + v[1] * rt[1] + v[2] * rt[2]) / d;
      const py = (v[0] * up[0] + v[1] * up[1] + v[2] * up[2]) / d;
      if (Math.abs(px) <= th && Math.abs(py) <= tv) return true;
    }
  return false;
}
// whether the straight walk from a to b is seen from any of `kinds`, leaving out what's within
// `spare` of the ends given (the walk's own start and end, at a station of its own)
function seenOn(a, b, kinds, spare) {
  const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.2));
  for (let i = 0; i <= n; i++) {
    const p = [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n];
    if (spare.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1)) continue;
    if (kinds.some((k) => seenFrom(k, p[0], p[1]))) return true;
  }
  return false;
}

function hops(from, to, ok = () => true) {
  const seen = new Map([[from, null]]);
  const queue = [from];
  while (queue.length) {
    const at = queue.shift();
    if (at === to) break;
    for (const [a, b] of EDGES) {
      const next = a === at ? b : b === at ? a : null;
      if (next && !seen.has(next) && ok(at, next)) {
        seen.set(next, at);
        queue.push(next);
      }
    }
  }
  if (!seen.has(to)) return null;
  const out = [];
  for (let at = to; at; at = seen.get(at)) out.unshift(at);
  return out;
}
// every way of choosing n of list's
function choose(list, n) {
  if (n === 0) return [[]];
  if (n > list.length) return [];
  const [head, ...rest] = list;
  return [...choose(rest, n - 1).map((c) => [head, ...c]), ...choose(rest, n)];
}
export function route(from, to, { avoid = [], must = [] } = {}) {
  const a = NODES[from] ? from : joinOf(from);
  const b = NODES[to] ? to : joinOf(to);
  if (!a || !b) return null;
  const spare = [placeAt(from), placeAt(to)].filter(Boolean);
  const keepOut = (kinds) => (kinds.length ? hops(a, b, (p, q) => !seenOn(NODES[p], NODES[q], kinds, spare)) : null);
  // (out of all of them, else all but one, else all but two, … never leaving `must`'s out)
  const free = avoid.filter((k) => !must.includes(k));
  let path = null;
  for (let drop = 0; drop <= free.length && !path; drop++)
    for (const left of choose(free, free.length - drop)) {
      path = keepOut([...must, ...left]);
      if (path) break;
    }
  path ??= hops(a, b);
  if (!path) return null;
  const pts = path.map((n) => NODES[n]);
  if (!NODES[from]) pts.unshift(placeAt(from));
  if (!NODES[to]) pts.push(placeAt(to));
  // (a seat's own aisle point: straight down the aisle to beside the table, then in)
  return pts.filter((p, i) => i === 0 || p[0] !== pts[i - 1][0] || p[1] !== pts[i - 1][1]);
}

// the line at the order window: back from the pass along the aisle, a little zigzag
export const queueSpot = (i) => [PASS_HALL[0] - 0.85 * (i + 0.4), ZC + (i % 2 ? 0.28 : -0.28)];

const inBox = ([x0, x1, z0, z1], x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1;
export const inside = (x, z) => inBox(TIFFIN.box, x, z);
export const inKitchen = (x, z) => inBox([MID, X1, Z0, Z1], x, z);

// what's in the way: the walls less their openings, the counters, the tables and chairs, the stations
export function tiffinSolids() {
  const out = [];
  const wall = (box, y0 = 0, y1 = PARAPET) => out.push({ box, y0, y1 });
  const t = WALL / 2;
  // the front, either side of the doors and under and over the windows
  wall([X0 - t, X0 + t, Z0, TIFFIN.door[0]]);
  wall([X0 - t, X0 + t, TIFFIN.door[1], Z1]);
  wall([X0 - t, X0 + t, TIFFIN.door[0], TIFFIN.door[1]], 2.4, PARAPET); // (over the doors)
  wall([X1 - t, X1 + t, Z0, Z1]);
  wall([X0, X1, Z0 - t, Z0 + t]);
  wall([X0, X1, Z1 - t, Z1 + t]);
  // the wall between: solid to the pass, the pass's counter, solid to the swing door, then its last bit
  wall([MID - t, MID + t, Z0, TIFFIN.pass[0]]);
  wall([MID - t, MID + t, TIFFIN.pass[0], TIFFIN.pass[1]], 0, TIFFIN.passTop);
  wall([MID - t, MID + t, TIFFIN.pass[0], TIFFIN.pass[1]], TIFFIN.passLintel, PARAPET);
  wall([MID - t, MID + t, TIFFIN.pass[1], TIFFIN.swing[0]]);
  wall([MID - t, MID + t, TIFFIN.swing[0], TIFFIN.swing[1]], 2.3, PARAPET);
  wall([MID - t, MID + t, TIFFIN.swing[1], Z1]);
  // the cash counter, the wash basin
  out.push({ box: TIFFIN.counter, y0: 0, y1: 1.1 }, { box: TIFFIN.wash, y0: 0, y1: 1.2 });
  // the tables and their chairs (a chair: a round about its seat)
  const half = TIFFIN.table / 2;
  for (const [x, z] of TIFFIN.tables) out.push({ box: [x - half, x + half, z - half, z + half], y0: 0, y1: TIFFIN.tableTop + FLOOR });
  for (const s of SEATS) out.push({ round: [s.x + Math.sin(s.face) * 0.12, s.z + Math.cos(s.face) * 0.12, 0.2], y0: 0, y1: 0.6 });
  // the stations, the shelves, the cylinders, the sink
  for (const s of Object.values(STATIONS)) out.push({ box: s.box, y0: 0, y1: s.top + FLOOR });
  out.push({ box: TIFFIN.shelves, y0: 0, y1: 2 }, { box: TIFFIN.sink, y0: 0, y1: 1.0 }, { box: TIFFIN.store, y0: 0, y1: 0.8 });
  for (const [x, z] of TIFFIN.cylinders) out.push({ round: [x, z, 0.18], y0: 0, y1: 1.2 });
  // the doors' leaves, where they stand open
  out.push(...doorSolids());
  // out front: the benches, the cart
  for (const [x, z] of TIFFIN.benches) out.push({ box: [x - 0.25, x + 0.25, z - 0.9, z + 0.9], y0: 0, y1: 0.45 });
  for (const [x, z] of TIFFIN.plants) out.push({ round: [x, z, 0.16], y0: 0, y1: 2.4 });
  out.push({ box: [TIFFIN.cart[0] - 0.6, TIFFIN.cart[0] + 0.6, TIFFIN.cart[1] - 0.9, TIFFIN.cart[1] + 0.9], y0: 0, y1: 1.6 });
  // the lot's walls: down each side and across the back (its front is open, a forecourt)
  const [lx0, lx1, lz0, lz1] = TIFFIN.lot;
  for (const z of [lz0, lz1]) wall([lx0, lx1, z - 0.15, z + 0.15], 0, 1.3);
  wall([lx1 - 0.15, lx1 + 0.15, lz0, lz1], 0, 1.3);
  return out;
}
export const tiffinFloors = () => [{ box: [X0, X1, Z0, Z1], y: FLOOR }];

// what F does where you stand (on foot, feet at y): the nearest thing in reach
const REACH = 1.15;
export function nearTo(x, z, y = 0, { job = false, seatsTaken = new Set() } = {}) {
  if (!inside(x, z) || y > FLOOR + 0.6) return null;
  const near = (p, r = REACH) => Math.hypot(x - p[0], z - p[1]) <= r;
  if (job) {
    // (the nearest of the stations and the window)
    const spots = [...Object.values(STATIONS).map((s) => [s.stand, { id: `station:${s.kind}`, label: `Work ${STATION_NAMES[s.kind]}` }]), [NODES.kpass, { id: 'window', label: 'The order window' }]];
    let best = null;
    for (const [p, what] of spots) {
      const d = Math.hypot(x - p[0], z - p[1]);
      if (d <= 0.8 && (!best || d < best.d)) best = { d, what };
    }
    if (best) return best.what;
  }
  if (!inKitchen(x, z) && near(NODES.cash, 1.3)) return { id: 'manager', label: job ? 'Talk to the manager' : 'Ask the manager for a job' };
  if (inKitchen(x, z)) {
    if (!job && near(NODES.kpass, 1.4)) return { id: 'manager', label: 'Ask for a job' };
    return null;
  }
  let best = null;
  SEATS.forEach((s, n) => {
    if (seatsTaken.has(n)) return;
    const d = Math.hypot(x - s.x, z - s.z);
    if (d <= 0.9 && (!best || d < best.d)) best = { d, n };
  });
  return best ? { id: `seat:${best.n}`, label: 'Sit down' } : null;
}
