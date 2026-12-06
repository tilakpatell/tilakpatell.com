// The castle’s relief: what makes an opening read as cut into a wall when
// it is laid onto one. A wall here is a ring or a box with no hole in it
// (mesh.js), so a window is built proud of it instead: a moulded surround
// standing out of the wall with a reveal inside it and a splay outside,
// the glass back at the wall’s face, stone mullions and a transom in front
// of the glass, a sill thrown out under it. A door’s portal is the same
// thought in orders: arches stepping in toward the leaves, on jambs, over
// steps. Everything is laid into the kit’s mesh by material, so a castle of
// four hundred windows is still a draw a material.
//
//   archAt(w, h, x, pointed) → the height of an arched opening’s head at x from its middle (pure)
//   surround(m, { at, turn, outline, fw, depth, splay, mat })   the moulding round an outline’s sides and head
//   windowAt(ctx, { at, turn, w, h, pointed, lights, transom, depth, fw, lit, glass, segs })
//   portal(m, { at, turn, w, h, orders, depth, steps, mat })   a door’s orders, its jambs’ plinths and its steps
//   dressBox(m, { at, w, d, h, turn, rows, buttress, cornice }) / dressRound(m, { at, r, h, sides, rows })
//   bayAt(m, { at, turn, w, h }) / roundel(m, { at, turn, r, fw, depth })
//   corbelTable(m, { from, to, y, out, tone }) / dressWall(m, { from, to, base, h, thick, tone })
//   faced(m, mat, a, b, c, d, want)   a quad whose outside is toward `want`

import { archOutline } from './mesh';
import { TONES } from './materials';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// the head of an arched opening w wide and h high, at x from its middle: a
// pointed arch’s two arcs are struck from the far springing, radius w
export function archAt(w, h, x, pointed = true) {
  const hw = w / 2;
  const ax = Math.min(Math.abs(x), hw);
  if (pointed) {
    const spring = Math.max(0, h - w * (Math.sqrt(3) / 2));
    return spring + Math.sqrt(Math.max(0, w * w - (ax + hw) * (ax + hw)));
  }
  const spring = Math.max(0, h - hw);
  return spring + Math.sqrt(Math.max(0, hw * hw - ax * ax));
}

// a frame on a wall’s face: u along it, v up, o out of it
function frameOf(at, turn) {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  return {
    c,
    s,
    L: (u, v, o) => [at[0] + u * c + o * s, at[1] + v, at[2] - u * s + o * c],
    // (a direction in the frame, for a face’s outward side)
    D: (u, v, o) => [u * c + o * s, v, -u * s + o * c],
  };
}

// a quad whose outside is toward `want`, whichever way its corners were given
export function faced(m, mat, a, b, c, d, want) {
  if (dot(cross(sub(b, a), sub(d, a)), want) < 0) m.quad(mat, b, a, d, c);
  else m.quad(mat, a, b, c, d);
}

// A load-bearing pointed arch, open through the wall. Its wedge stones, the
// masonry over them and the soffit share edges on both faces of the arcade.
export function pointedBay(m, { at, turn, width, rise, height, band, depth, curveRadius = Infinity }) {
  const frame = frameOf(at, turn);
  // At a tower corner, mitre both faces to the next bay along its radius.
  const L = (x, y, z) => frame.L(x * (1 + z / curveRadius), y, z);
  const clear = width - 2 * band;
  const naturalRise = clear * Math.sqrt(3) / 2;
  const head = archOutline(clear, naturalRise, { segs: 5 }).slice(2, -1).reverse();
  const front = depth / 2;
  for (let i = 0; i < head.length - 1; i++) {
    const [x0, h0] = head[i];
    const [x1, h1] = head[i + 1];
    const y0 = h0 * rise / naturalRise;
    const y1 = h1 * rise / naturalRise;
    const u0 = x0 * width / clear;
    const u1 = x1 * width / clear;
    const v0 = h0 * (rise + band) / naturalRise;
    const v1 = h1 * (rise + band) / naturalRise;
    for (const side of [1, -1]) {
      const z = side * front;
      const face = (a, b, c, d) => side > 0 ? m.quad('ashlar', a, b, c, d) : m.quad('ashlar', b, a, d, c);
      m.tone(i % 3 === 0 ? TONES.stone : TONES.pale);
      face(L(x0, y0, z), L(x1, y1, z), L(u1, v1, z), L(u0, v0, z));
      m.tone(TONES.stone);
      face(L(u0, v0, z), L(u1, v1, z), L(u1, height, z), L(u0, height, z));
    }
    m.tone(TONES.plinth);
    m.quad('ashlar', L(x0, y0, front), L(x0, y0, -front), L(x1, y1, -front), L(x1, y1, front));
  }
}

// the outline’s sides and head (not its sill), each point with the way out of the opening there
function sidesOf(outline) {
  const pts = outline.slice(1);
  const normals = pts.map((p, i) => {
    let nx = 0;
    let ny = 0;
    for (const [a, b] of [
      [pts[i - 1], p],
      [p, pts[i + 1]],
    ]) {
      if (!a || !b) continue;
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const l = Math.hypot(dx, dy) || 1;
      nx += dy / l;
      ny -= dx / l;
    }
    const l = Math.hypot(nx, ny) || 1;
    return [nx / l, ny / l];
  });
  return { pts, normals };
}

export function surround(m, { at, turn, outline, fw = 0.22, depth = 0.35, splay = 0.12, mat = 'ashlar', from = 0, glow = 0 }) {
  const { L, D } = frameOf(at, turn);
  const { pts, normals } = sidesOf(outline);
  for (let i = 0; i < pts.length - 1; i++) {
    const [p, q] = [pts[i], pts[i + 1]];
    const [n0, n1] = [normals[i], normals[i + 1]];
    const mid = [(n0[0] + n1[0]) / 2, (n0[1] + n1[1]) / 2];
    const P = (pt, n, k, o) => L(pt[0] + n[0] * k, pt[1] + n[1] * k, o);
    // the reveal, looking into the opening; the face; the splay back to the wall
    // (the reveal is what a lit window’s light falls on: it carries the window’s threshold)
    m.lit(glow);
    faced(m, mat, P(p, n0, 0, from), P(q, n1, 0, from), P(q, n1, 0, depth), P(p, n0, 0, depth), D(-mid[0], -mid[1], 0));
    m.lit(0);
    faced(m, mat, P(p, n0, 0, depth), P(q, n1, 0, depth), P(q, n1, fw, depth), P(p, n0, fw, depth), D(0, 0, 1));
    faced(m, mat, P(p, n0, fw, depth), P(q, n1, fw, depth), P(q, n1, fw + splay, from), P(p, n0, fw + splay, from), D(mid[0], mid[1], 0.6));
  }
}

export function windowAt(ctx, { at, turn, w, h, pointed = true, lights = w > 2.4 ? 3 : w > 1.05 ? 2 : 1, transom = h > 6, depth = Math.min(0.45, 0.2 + w * 0.12), fw = Math.min(0.34, 0.14 + w * 0.06), lit = null, glass = 'glass', tone = TONES.glass, segs = 4 }) {
  const pane = ctx.mesh;
  // (far off, a pane is a pixel or two: its head a single point, which still reads as a pointed window)
  const outline = archOutline(w, h, { pointed, segs: ctx.far ? 1 : segs });
  if (lit != null) pane.lit(lit);
  pane.tone(tone);
  pane.shape(glass, { at, turn, outline, out: 0.03 });
  pane.lit(0);
  if (ctx.far) return;
  // (the stone round the pane is fine work: laid apart where the builder keeps a mesh for it, ctx.fine,
  // which castle.js draws only from near by and never into a shadow)
  const m = ctx.fine ?? ctx.mesh;
  const { L } = frameOf(at, turn);
  m.tone(TONES.pale);
  // (what the window’s own light falls on when it is lit: its reveal and its sill; the mullions stay
  // dark against the pane, which is how a lit window shows its lights)
  const glow = glass === 'glass' ? (lit ?? 0) : 0;
  surround(m, { at, turn, outline, fw, depth, splay: fw * 0.6, glow });
  // the sill: a slab thrown out under the opening, a thinner course under it
  const sw = w + 2 * fw + 0.3;
  m.lit(glow);
  m.box('ashlar', { at: L(0, -0.24, (depth + 0.22) / 2), size: [sw, 0.24, depth + 0.22], turn });
  m.lit(0);
  m.box('ashlar', { at: L(0, -0.42, (depth + 0.04) / 2), size: [sw - 0.3, 0.18, depth + 0.04], turn });
  // the mullions between its lights, each up to the arch over it, and a transom across a tall one
  const bar = Math.min(0.2, 0.08 + w * 0.03);
  const o = depth * 0.45;
  const tracery = lights === 3 && pointed && w >= 2.4;
  const spring = Math.max(0, h - w * Math.sqrt(3) / 2);
  for (let k = 1; k < lights; k++) {
    const u = -w / 2 + (k / lights) * w;
    const barHeight = tracery ? spring : archAt(w, h, u, pointed) - 0.02;
    m.box('ashlar', { at: L(u, 0, o), size: [bar, barHeight, bar], turn });
  }
  if (transom) m.box('ashlar', { at: L(0, h * 0.42, o + bar * 0.25), size: [w, bar, bar], turn });
  if (tracery) {
    // Three lancets grow out of the two mullions. Their curved heads support
    // a circular light under the great arch, visible against the lit glass.
    const bay = w / 3;
    const clear = bay - bar;
    const rise = clear * Math.sqrt(3) / 2;
    const head = archOutline(clear, rise, { segs: 4 }).slice(2, -1);
    for (const center of [-bay, 0, bay]) {
      surround(m, { at: L(center, spring, o - bar / 2), turn, outline: [[0, 0], ...head], fw: bar / 2, depth: bar, splay: 0 });
    }
    const radius = w * 0.16;
    roundel(m, { at: L(0, spring + rise + radius + bar / 2, o - bar / 2), turn, r: radius + bar / 2, fw: bar / 2, depth: bar * 1.08, segs: 18 });
  }
}

// A door’s portal: `orders` arches stepping in from the outermost, proud of
// the wall, to the opening, each on its own jambs; a plinth under each
// jamb; and steps out in front, widest at the bottom.
export function portal(m, { at, turn, w, h, orders = 3, depth = 1.1, steps = 3, rise = 0.16, mat = 'ashlar', tone = TONES.pale }) {
  const { L } = frameOf(at, turn);
  const band = 0.34;
  for (let k = 0; k < orders; k++) {
    // (the innermost order nearest the leaves; each one out stands further off the wall)
    const grow = k * band;
    const out = (depth * (k + 1)) / orders;
    const outline = archOutline(w + 2 * grow, h + grow, { pointed: true, segs: 5 });
    m.tone(tone.map((v) => v * (1 - 0.06 * ((k + 1) % 2))));
    surround(m, { at, turn, outline, fw: band, depth: out, splay: k === orders - 1 ? 0.3 : 0, mat, from: k === 0 ? 0 : (depth * k) / orders });
  }
  // the jambs’ plinths: a block either side under all the orders
  const reach = orders * band;
  m.tone(TONES.plinth);
  for (const side of [1, -1]) m.box(mat, { at: L(side * (w / 2 + reach / 2 + 0.05), 0, depth / 2 + 0.06), size: [reach + 0.3, 0.9, depth + 0.24], turn });
  // the steps up to the threshold: the top one the widest landing, each below it out further
  m.tone(TONES.stone);
  for (let i = 0; i < steps; i++) {
    const d = depth + 0.6 + i * 0.45;
    m.box(mat, { at: L(0, -0.6, d / 2), size: [w + 2 * reach + 1.2 + i * 0.9, 0.6 + (steps - i) * rise, d], turn });
  }
}

// A square block’s dressing: a battered plinth course and its chamfer, a
// string course under each row of windows, a cornice stepped out under its
// top, and clasping buttresses up its corners, each set back once on the
// way. `at` is the middle of its foot.
export function dressBox(m, { at, w, d, h, turn = 0, rows = [], tone = TONES.pale, buttress = Math.min(w, d) > 9, cornice = true }) {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  const P = (u, v, y) => [at[0] + u * c + v * s, at[1] + y, at[2] - u * s + v * c];
  m.tone(TONES.plinth);
  m.box('ashlar', { at: P(0, 0, -0.2), size: [w + 0.7, 1.3, d + 0.7], turn, top: true });
  m.tone(tone);
  m.box('ashlar', { at: P(0, 0, 1.1), size: [w + 0.4, 0.28, d + 0.4], turn });
  for (const y of rows) if (y > 3 && y < h - 2) m.box('ashlar', { at: P(0, 0, y - 0.95), size: [w + 0.3, 0.26, d + 0.3], turn });
  if (cornice) {
    m.box('ashlar', { at: P(0, 0, h - 0.95), size: [w + 0.3, 0.3, d + 0.3], turn });
    m.box('ashlar', { at: P(0, 0, h - 0.65), size: [w + 0.6, 0.3, d + 0.6], turn });
  }
  if (!buttress) return;
  const bw = Math.min(1.6, Math.min(w, d) * 0.12);
  m.tone(tone.map((v) => v * 0.94));
  for (const [u, v] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const x = u * (w / 2 - bw / 2 + 0.35);
    const z = v * (d / 2 - bw / 2 + 0.35);
    m.box('ashlar', { at: P(x, z, 0), size: [bw + 0.3, h * 0.45, bw + 0.3], turn });
    m.box('ashlar', { at: P(x, z, h * 0.45), size: [bw, h * 0.4, bw], turn });
    // (each set-off weathered: a sloped cap, drawn as a low pyramid of two courses)
    m.box('ashlar', { at: P(x, z, h * 0.85), size: [bw * 0.7, 0.5, bw * 0.7], turn });
  }
}

// A round tower’s: a battered foot, a string course under each row of windows
export function dressRound(m, { at, r, h, sides, rows = [], tone = TONES.pale }) {
  m.tone(TONES.plinth);
  m.ring('ashlar', { at: [at[0], at[1] - 0.2, at[2]], r: r + 0.42, r2: r + 0.12, h: 2.2, sides });
  m.tone(tone);
  m.ring('ashlar', { at: [at[0], at[1] + 2, at[2]], r: r + 0.2, r2: r + 0.02, h: 0.3, sides });
  for (const y of rows) {
    if (y < 4 || y > h - 2) continue;
    m.ring('ashlar', { at: [at[0], at[1] + y - 0.95, at[2]], r: r + 0.02, r2: r + 0.16, h: 0.12, sides });
    m.ring('ashlar', { at: [at[0], at[1] + y - 0.83, at[2]], r: r + 0.16, r2: r + 0.02, h: 0.16, sides });
  }
}

// An opening that is a void (the clock tower’s pendulum bay): its surround, dark behind
export function bayAt(m, { at, turn, w, h }) {
  const outline = archOutline(w, h, { pointed: true, segs: 5 });
  m.tone(TONES.iron);
  m.shape('iron', { at, turn, outline, out: 0.03 });
  m.tone(TONES.pale);
  surround(m, { at, turn, outline, fw: 0.45, depth: 0.7, splay: 0.3 });
  const { L } = frameOf(at, turn);
  m.box('ashlar', { at: L(0, -0.35, 0.5), size: [w + 1.4, 0.35, 1], turn });
}

// A round moulding (a clock’s rim): the surround’s section swept round a circle
export function roundel(m, { at, turn, r, fw = 0.4, depth = 0.4, segs = 28, mat = 'ashlar' }) {
  const ring = Array.from({ length: segs + 1 }, (_, i) => [Math.cos((i / segs) * Math.PI * 2) * r, Math.sin((i / segs) * Math.PI * 2) * r]);
  // (surround() reads an outline from its second point: the first is a fan’s middle)
  surround(m, { at, turn, outline: [[0, 0], ...ring.reverse()], fw, depth, splay: fw * 0.5, mat });
}

// A corbel table: a row of small brackets under a parapet along a wall’s
// top from one point to another ([x, z]), `out` the way they stand off the
// wall ([dx, dz], a unit), a moulding run over them.
export function corbelTable(m, { from, to, y, out, tone = TONES.stone, every = 0.95 }) {
  const L = Math.hypot(to[0] - from[0], to[1] - from[1]);
  if (L < 1.2) return;
  const turn = Math.atan2(to[0] - from[0], to[1] - from[1]) - Math.PI / 2;
  const n = Math.max(2, Math.round(L / every));
  m.tone(tone.map((v) => v * 0.9));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const x = from[0] + (to[0] - from[0]) * t + out[0] * 0.2;
    const z = from[1] + (to[1] - from[1]) * t + out[1] * 0.2;
    m.box('ashlar', { at: [x, y - 0.55, z], size: [0.32, 0.32, 0.4], turn });
    m.box('ashlar', { at: [x + out[0] * 0.08, y - 0.23, z + out[1] * 0.08], size: [0.32, 0.23, 0.56], turn });
  }
  m.tone(tone);
  m.box('ashlar', { at: [(from[0] + to[0]) / 2 + out[0] * 0.3, y, (from[1] + to[1]) / 2 + out[1] * 0.3], size: [L, 0.2, 0.6], turn });
}

// A curtain wall’s dressing: a battered foot, buttresses along both faces
// each set off twice, an arrow loop in each bay between them (a slit in a
// splayed surround), and a corbel table under its battlement on both sides.
export function dressWall(m, { from, to, base, h, thick, tone = TONES.stone }) {
  const L = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const turn = Math.atan2(to[0] - from[0], to[1] - from[1]) - Math.PI / 2;
  const dir = [(to[0] - from[0]) / L, (to[1] - from[1]) / L];
  const nrm = [Math.sin(turn), Math.cos(turn)];
  const at = (t, side, off) => [from[0] + dir[0] * t + nrm[0] * side * off, from[1] + dir[1] * t + nrm[1] * side * off];
  // (a terrace’s low wall is left plain)
  if (h < 6) return;
  const mid = at(L / 2, 1, 0);
  m.tone(TONES.plinth);
  m.box('ashlar', { at: [mid[0], base - 0.2, mid[1]], size: [L, 1.2, thick + 0.6], turn });
  const bays = Math.max(1, Math.round(L / 8.5));
  for (const side of [1, -1]) {
    for (let i = 0; i <= bays; i++) {
      const [x, z] = at((i / bays) * L, side, thick / 2 + 0.3);
      m.tone(tone.map((v) => v * 0.95));
      m.box('ashlar', { at: [x, base, z], size: [1.3, h * 0.5, 0.9], turn });
      m.box('ashlar', { at: [x - nrm[0] * side * 0.15, base + h * 0.5, z - nrm[1] * side * 0.15], size: [1.1, h * 0.3, 0.6], turn });
      m.tone(TONES.pale);
      m.box('ashlar', { at: [x, base + h * 0.5, z], size: [1.4, 0.2, 0.95], turn });
    }
    for (let i = 0; i < bays; i++) {
      const [x, z] = at(((i + 0.5) / bays) * L, side, thick / 2 + 0.02);
      const facing = side > 0 ? turn : turn + Math.PI;
      const outline = [[0, 0], [0.09, 0], [0.09, 1.9], [0, 2.02], [-0.09, 1.9], [-0.09, 0]];
      m.tone(TONES.iron);
      m.shape('iron', { at: [x, base + h * 0.42, z], turn: facing, outline, out: 0.02 });
      m.tone(TONES.pale);
      surround(m, { at: [x, base + h * 0.42, z], turn: facing, outline, fw: 0.2, depth: 0.16, splay: 0.14 });
    }
    corbelTable(m, { from: at(0, side, thick / 2), to: at(L, side, thick / 2), y: base + h - 0.25, out: [nrm[0] * side, nrm[1] * side], tone });
  }
}
