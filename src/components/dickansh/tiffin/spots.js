// Where things are on a station's worktop, now that everything it cooks
// with is out on it at once: the work in the middle (the tawa, the idli
// pot, the kadai's oil, the stove's pot, the serving tray, the tumbler),
// the bins in a grid in front to the cook's left, the tools in a row behind
// the work and beside it to the right, and your tray in front to the right. And where
// what's dragged acts: the work, the stove's board, one of the idli moulds,
// one of the plates on the serving tray, the serving tray itself. In the
// station's frame (./house.js anchors: its top's middle, y up, the world's
// axes), as ./closeups.js draws them. Pure, and tested.
//
// BURNER: the burner stand's top over the worktop (the pans sit on it).
// frameOf(kind) → { u: [x, z] (toward the cook), l: [x, z] (to their right), yaw
//   (a thing's turn to face the cook) }; at(kind, u, l) → [x, z].
// place(base, i, n, top) → [x, y, z]: the i-th of n katoris on a base
//   ('plate', 'leaf' or 'tumbler'), top(base) its top's height.
// boardAt() → { x, z, yaw }: the stove's chopping board, toward the cook.
// handsAt(kind) → [x, y, z]: where your tray is set down (but at the
//   plating table).
// toolAt(kind, i) → [x, z]: the i-th tool's place, where no row is (the old
//   grid, kept for what isn't in toolRows); toolRows(kind, looks): below.
// binsAt(kind) → { u, l, scale? }: the middle of the bins' front row (and
//   at most how big, if smaller); binGrid(n) → { cols, rows, scale }: how n
//   bins are laid. meterAt(kind) → { u, l }: the meter's foot.
// plateAt(i) → [x, y, z]: the i-th plate on the plating table's serving tray.
// counterAt(i) → [x, y, z]: the i-th food set down on its counter.
// sideAt(i) → [x, z]: the i-th side's pot on it; BELL, BASES: theirs.
// targets(kind, to, view, { top }) → [{ x, y, z, r }]: where it acts, by
//   what it's for ('work', 'board', 'mould', 'plate', 'tray'), each with how
//   near counts as there; the index is the act's value.

import { STATIONS } from './plan';

export const BURNER = 0.07; // (the top of the house's burner stand over the worktop: the flames stay under it)

export function frameOf(kind) {
  const S = STATIONS[kind] ?? STATIONS.tawa;
  const [dx, dz] = [S.stand[0] - (S.box[0] + S.box[1]) / 2, S.stand[1] - (S.box[2] + S.box[3]) / 2];
  const d = Math.hypot(dx, dz) || 1;
  const u = [dx / d, dz / d];
  const l = [u[1], -u[0]];
  return { u, l, yaw: Math.atan2(-l[1], l[0]) };
}
export function at(kind, u, l) {
  const f = frameOf(kind);
  return [f.u[0] * u + f.l[0] * l, f.u[1] * u + f.l[1] * l];
}

export function place(base, i, n, top) {
  if (base === 'leaf') return i < 5 ? [-0.19 + i * 0.093, top('leaf'), -0.115] : [0.215, top('leaf'), -0.02 + (i - 5) * 0.09];
  if (base === 'tumbler') return [0.1 + i * 0.09, 0, 0];
  if (i < 2 && n <= 2) {
    const a = n === 1 ? -Math.PI / 2 : -Math.PI / 2 + (i ? 0.62 : -0.62);
    return [Math.cos(a) * 0.088, top('plate'), Math.sin(a) * 0.088];
  }
  return [0.19, 0, -0.092 + (i - (n <= 2 ? 2 : 0)) * 0.092];
}

export function boardAt() {
  const [x, z] = at('stove', 0.32, 0);
  const { u } = frameOf('stove');
  return { x, z, yaw: Math.atan2(u[0], u[1]) };
}

// Everything is set where the station's camera (./plan.js eye) sees it and
// the HUD doesn't cover it: the tickets and the day's card along the top, the
// main ticket down the right, the station's card at the foot's middle.
// your tray, in front to the cook's right (none at the plating table: what
// you carried is set down on its counter)
const HANDS = { u: 0.43, l: 0.36 };
export const handsAt = (kind) => {
  const { u, l } = LAYOUT[kind]?.hands ?? HANDS;
  const [x, z] = at(kind, u, l);
  return [x, 0, z];
};

// the tools, in the order they're set out: three columns to the right of
// the work (your tray in front of them), then in front of the work, then
// (a station with more than nine) a row behind it
const TOOL_SLOTS = [
  [-0.16, 0.36],
  [-0.16, 0.54],
  [-0.16, 0.72],
  [0.02, 0.36],
  [0.02, 0.54],
  [0.02, 0.72],
  [0.2, 0.54],
  [0.2, 0.72],
  [0.42, -0.08],
  [-0.34, 0.1],
  [-0.34, 0.3],
  [-0.34, -0.1],
];
export function toolAt(kind, i) {
  const [u, l] = TOOL_SLOTS[i] ?? [-0.34, -0.1 - (i - TOOL_SLOTS.length + 1) * 0.2];
  return at(kind, u, l);
}
// the tools, as they're set out at a station (all but the plating table's), in
// the order the station lists them (its steps' order): what pours (a batter's
// bucket and ladle, a jug) in a row along the back on a steel shelf, the hand
// tools (the spreader, the oil, the turner, the stirring ladle, the lid, the
// sugar, the raw things for the fryer) in a row in front of it on a wooden
// board, each row from the work outward, each thing given the room it takes
// (a pot's lid the most); a row past four goes on behind the shelf.
// toolRows(kind, looks) → { places: [[x, z]] (one a look, in its order),
//   mats: [{ kind ('shelf' | 'board'), x, z, long, deep }] (under each row,
//   along l) }.
export const pours = (look) => look.startsWith('batter') || look === 'decoction' || look === 'tea' || look === 'milk';
const ROW = { pour: -0.17, hand: 0.07 };
const FROM = 0.27; // (each row's near end, from the work's middle, to the cook's right)
// Each cooking station laid out as a grid: all that goes in on the cook's
// left, well clear of the work, in lined-up columns (each thing a column's
// room), the hand tools in front, what pours behind them, the bins (if any)
// behind those or, at the stove, the bins in front and its tools behind; on
// the right, in one column, the meter at the back and your tray (where
// what's finished goes) in front of it, both in from the edges. The tawa:
// its columns the bins', from the front the oil's tray (the oil, the turner,
// the ladle outermost), the batters, the ingredients.
// side: the tools' side (−1 the left; there everything's turned round, its
// handle out to the left); rows: each row's u; from: their near end, out from
// the work; room: each thing's; most: in a row, then another behind it
// (pitch behind); order: the looks' order, from the work out (else the
// station's); one: everything in one row; cols: how many columns wide every row's tray is (all flush);
// deep: each row's tray's depth; lie: a thing laid in its cell its own way
// (turn: its turn from the side's, back: how far back its middle's set, for
// a handle reaching to the cook), lieOf; hand: the hand row's mat; bins: binsAt's (its front row);
// meter: meterAt's; hands: handsAt's (the camera looks to keep it all in from
// the screen's edges: ./plan.js)
const COLUMN = (0.15 + 0.014) * 0.854; // (a bin and the gap beside it, at the tawa's bins' size: ./bins.js)
const LAYOUT = {
  tawa: {
    side: -1,
    rows: { hand: 0.325, pour: 0.125 },
    from: 0.4 - COLUMN / 2,
    room: COLUMN,
    cols: 3,
    deep: { hand: 0.2, pour: 0.15 },
    order: ['oil', 'turner', 'spreader'],
    // (the turner and the ladle lying in their cells, handles to the cook: the ladle's bowl at the cell's back)
    lie: { spreader: { turn: -Math.PI / 2, back: 0.08 }, turner: { turn: -Math.PI / 2, back: 0.035 } },
    hand: 'tray',
    bins: { u: -0.06, l: -0.4 - COLUMN, scale: 0.854 },
    meter: { u: -0.05, l: 0.42 },
    hands: { u: 0.25, l: 0.42 },
  },
  // the batter behind, the lid in front, in one column
  steamer: { side: -1, rows: { hand: 0.3, pour: 0.02 }, from: 0.36, room: 0.3, cols: 1, hand: 'tray', meter: { u: -0.05, l: 0.45 }, hands: { u: 0.25, l: 0.45 } },
  // what's fried, two across, more in a row behind: a block
  fryer: { side: -1, rows: { hand: 0.3 }, from: 0.36, room: 0.155, cols: 2, most: 2, pitch: 0.18, hand: 'tray', meter: { u: -0.05, l: 0.45 }, hands: { u: 0.25, l: 0.45 } },
  // the jugs and the sugar in one row on one tray (the filter's to the work's left, so further out)
  coffee: { side: -1, rows: { hand: 0.12, pour: 0.12 }, one: true, from: 0.36, room: 0.17, hand: 'tray', meter: { u: -0.05, l: 0.45 }, hands: { u: 0.25, l: 0.45 } },
  // the bins in front (there are many), the ladle, the dough and the lid behind them
  stove: { side: -1, rows: { hand: -0.22 }, from: 0.36, order: ['ladle', 'dough', 'lid'], hand: 'tray', bins: { u: 0.45, l: -0.6, scale: 0.48 }, meter: { u: -0.05, l: 0.45 }, hands: { u: 0.25, l: 0.45 } },
};
const MOST = 4;
const roomOf = (look, kind) => (look === 'lid' ? (kind === 'steamer' ? 0.29 : 0.37) : pours(look) ? 0.17 : 0.155);
export function toolRows(kind, looks) {
  const lay = LAYOUT[kind] ?? {};
  const side = lay.side ?? 1;
  const ROWS = lay.rows ?? ROW;
  const from = lay.from ?? FROM;
  const places = [];
  const rows = {}; // 'pour:0' → { kind, u, from, to }
  const count = { pour: 0, hand: 0 };
  let extra = 0;
  const rank = (i) => (lay.order?.includes(looks[i]) ? lay.order.indexOf(looks[i]) : i);
  const by = looks.map((_, i) => i).sort((a, b) => rank(a) - rank(b));
  for (const i of by) {
    const look = looks[i];
    const group = lay.one || pours(look) ? 'pour' : 'hand';
    const k = count[group]++;
    const most = lay.most ?? MOST;
    const r = k < most ? 0 : 1 + Math.floor((k - most) / most);
    // (past four in a row, on behind the shelf)
    const key = `${group}:${r}`;
    const behind = lay.pitch != null ? ROWS[group] - lay.pitch * r : Math.min(ROWS.pour, ROWS.hand) - 0.19 * (extra + 1);
    if (r && !rows[key] && lay.pitch == null) extra++;
    const row = (rows[key] ??= { kind: group === 'pour' ? 'shelf' : (lay.hand ?? 'board'), u: r ? behind : ROWS[group], from, to: from });
    const room = lay.room ?? roomOf(look, kind);
    const l = row.to + room / 2;
    row.to += room;
    // (a lid wider than the row is deep: its tray deeper, to hold it)
    if (look === 'lid') row.deep = Math.max(row.deep ?? 0, room);
    places[i] = at(kind, row.u - (lay.lie?.[look]?.back ?? 0), side * l);
  }
  const mats = Object.values(rows).map((r) => {
    // (with a station's columns set, every row's tray the same width, flush: as many columns as it has)
    const to = lay.cols ? r.from + lay.cols * (lay.room ?? 0) : r.to;
    const [x, z] = at(kind, r.u, (side * (r.from + to)) / 2);
    const group = r.kind === 'shelf' ? 'pour' : 'hand';
    return { kind: r.kind, x, z, long: to - r.from + 0.02, deep: Math.max(lay.deep?.[group] ?? (r.kind === 'board' ? 0.16 : 0.17), r.deep ?? 0) };
  });
  return { places, mats };
}

// the bins: a grid in front to the cook's left, its front row's middle at
// binsAt; binGrid(n) → { cols, rows, scale }: three across, more (and each
// smaller) past six rows deep, never wider than the screen's left keeps in
// sight beside the work
export const binsAt = (kind) => LAYOUT[kind]?.bins ?? { u: 0.45, l: -0.44 };
// the station's meter (./stationmeter.js): behind the bins at the cook's left, or the layout's
export const meterAt = (kind) => LAYOUT[kind]?.meter ?? { u: -0.1, l: -0.42 };
// how a thing lies in its cell (./worktop.js): { turn, back }, or null
export const lieOf = (kind, look) => LAYOUT[kind]?.lie?.[look] ?? null;
// which side of the work a station's tools stand (1 the cook's right, −1 the left)
export const sideOf = (kind) => LAYOUT[kind]?.side ?? 1;
export function binGrid(n) {
  const cols = Math.max(1, Math.min(n, Math.max(3, Math.ceil(n / 6))));
  return { cols, rows: Math.ceil(n / cols), scale: Math.min(0.95, 3.2 / cols) };
}

// ── the plating table ──
// the plates on the serving tray two by two in the middle, what you carried
// set down in a column to their right, the sides' pots in a grid to the left
// (the front row first), the bases in front to the right, the bell in front
// of the middle
const PLATES = [
  [-0.05, -0.02],
  [-0.05, 0.26],
  [0.2, -0.02],
  [0.2, 0.26],
];
export const plateAt = (i) => {
  const [x, z] = at('plating', ...(PLATES[i] ?? PLATES[0]));
  return [x, 0.004, z];
};
const COUNTER = [
  [-0.2, 0.48],
  [-0.03, 0.48],
  [0.14, 0.48],
  [-0.26, 0.3],
];
export function counterAt(i) {
  const [u, l] = COUNTER[i] ?? [-0.24, 0.33 - (i - COUNTER.length + 1) * 0.18];
  const [x, z] = at('plating', u, l);
  return [x, 0, z];
}
export function sideAt(i) {
  const col = i % 3;
  const row = Math.floor(i / 3);
  return at('plating', 0.42 - row * 0.16, -0.32 - col * 0.17);
}
export const BELL = { u: 0.45, l: -0.15 };
export const BASES = { u: 0.47, l: 0.2 };

const WORK = {
  tawa: { y: BURNER + 0.013, r: 0.24 },
  steamer: { y: BURNER + 0.12, r: 0.14 },
  fryer: { y: BURNER + 0.1, r: 0.2 },
  stove: { y: BURNER + 0.1, r: 0.18 },
  plating: { y: 0.01, r: 0.7 },
  coffee: { y: 0.11, r: 0.1 },
};
// the idli tray's four moulds, round its middle (./closeups.js steamer)
const MOULD = [0, 1, 2, 3].map((i) => [Math.cos((i / 4) * Math.PI * 2 + Math.PI / 4) * 0.058, Math.sin((i / 4) * Math.PI * 2 + Math.PI / 4) * 0.058]);

export function targets(kind, to, view = {}, { top = () => 0.01 } = {}) {
  const w = WORK[kind] ?? WORK.tawa;
  if (to === 'board') {
    const b = boardAt();
    return [{ x: b.x, y: 0.03, z: b.z, r: 0.16 }];
  }
  if (to === 'mould') return MOULD.map(([x, z]) => ({ x, y: w.y + 0.03, z, r: 0.04 }));
  if (to === 'plate') return (view.plates ?? []).map((p, i) => ({ ...xyz(plateAt(i)), y: top(p.base) + 0.04, r: p.base === 'leaf' ? 0.2 : 0.15 }));
  if (to === 'tray') {
    if (kind !== 'plating') return [];
    const [x, , z] = plateAt(Math.min(3, view.plates?.length ?? 0));
    return [{ x, y: 0.03, z, r: 0.5 }];
  }
  return [{ x: 0, y: w.y, z: 0, r: w.r }];
}
const xyz = ([x, y, z]) => ({ x, y, z });
// what's taken off: over your tray
export function handsTarget(kind) {
  const [x, y, z] = handsAt(kind);
  return { x, y: y + 0.03, z, r: 0.16 };
}
