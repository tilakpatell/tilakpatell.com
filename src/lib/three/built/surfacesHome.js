// The home stations’ own surfaces, painted (./paint.js): the owner’s
// parametric painters (his runner’s tex3.js), each a size and an options
// object, so one painter serves several rooms in different stone, glaze or
// cloth without two rooms reading alike; and the rows that paint the Home
// station’s rooms from them. His numbers kept. Nothing here knows three.
//
//   HOME: { [name]: { paint, tile, size } }, as ./surfaces.js’s STRUCTURE (./maps.js gathers the three)
//   texPanelled, texMarble, texPlaster, texGlazed, texParquet, texPavers, texLeaves, texCarpet, texPadded,
//   texCloth, texBooks, texWainscot (S, o) → the painter’s build: his, by his names and options (the last two
//   his Résumé’s, painted once a station wears them)

import { createPainter, noiseField, seeded } from './paint';

const clamp = (v) => Math.max(0, Math.min(255, v)) | 0;
const rgb = (r, g, b) => `rgb(${clamp(r)},${clamp(g)},${clamp(b)})`;
// (his tone read a colour through three, which takes a written colour as sRGB and keeps it linear: its linear
// value scaled and written as the picture’s own, which darkens it; kept, since his pictures are the bar, as
// ./surfacesRooms.js keeps it)
const linear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const tone = (hex, k = 1, add = 0) => {
  const n = Number.parseInt(hex.slice(1), 16);
  return rgb(linear(((n >> 16) & 255) / 255) * 255 * k + add, linear(((n >> 8) & 255) / 255) * 255 * k + add, linear((n & 255) / 255) * 255 * k + add);
};
/** Call fn at the nine wrapped offsets so anything drawn across an edge comes back on the other side. */
const wrap9 = (S, fn) => {
  for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) fn(ox, oy);
};

/** Large rectangular cladding panels with open reveals, optional metal inlay and fixings. */
export function texPanelled(S, o = {}) {
  const p = createPainter(S),
    R = seeded(o.seed || 201),
    u = S / 1024,
    cols = o.cols || 2,
    rows = o.rows || 2,
    base = o.base || '#d9d3c6',
    rough = o.rough ?? 0.5,
    metal = o.metal ?? 0;
  p.base(base, 0.5, rough, metal);
  const pw = S / cols,
    ph = S / rows,
    g = (o.gap || 7) * u;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const x = i * pw,
        y = j * ph,
        k = 0.93 + R() * 0.12;
      p.rect(x + g, y + g, pw - 2 * g, ph - 2 * g, { c: tone(base, k), h: 0.62, r: rough + (R() - 0.5) * 0.08, m: metal });
      p.rect(x + g, y + g, pw - 2 * g, 3 * u, { c: '#fff', a: 0.1, h: 0.66 });
      p.rect(x + g, y + ph - g - 3 * u, pw - 2 * g, 3 * u, { c: '#000', a: 0.18, h: 0.56 });
      if (o.fix !== false)
        for (const [fx, fy] of [
          [22, 22],
          [pw / u - 22, 22],
          [22, ph / u - 22],
          [pw / u - 22, ph / u - 22],
        ])
          p.circle(x + fx * u, y + fy * u, 4.5 * u, { c: tone(base, 0.55), h: 0.7, r: 0.3, m: 1 });
    }
  for (let i = 0; i < cols; i++) p.rect(i * pw - g, 0, 2 * g, S, { c: tone(base, 0.16), h: 0.2, r: 0.85, m: 0 });
  for (let j = 0; j < rows; j++) p.rect(0, j * ph - g, S, 2 * g, { c: tone(base, 0.16), h: 0.2, r: 0.85, m: 0 });
  p.rect(S - g, 0, g, S, { c: tone(base, 0.16), h: 0.2, r: 0.85, m: 0 });
  p.rect(0, S - g, S, g, { c: tone(base, 0.16), h: 0.2, r: 0.85, m: 0 });
  if (o.trim)
    for (const y of o.trimAt || [0.5]) {
      p.rect(0, S * y - 9 * u, S, 18 * u, { c: o.trim, h: 0.7, r: 0.24, m: 1 });
      p.rect(0, S * y + 9 * u, S, 3 * u, { c: '#000', a: 0.5, h: 0.3 });
    }
  for (let k = 0; k < (o.stain ?? 14); k++) p.blob('C', R() * S, R() * S, (60 + R() * 200) * u, R() < 0.5 ? '#000' : '#fff', 0.05);
  for (let k = 0; k < 14; k++) p.blob('R', R() * S, R() * S, (60 + R() * 180) * u, R() < 0.5 ? 0.25 : 0.8, 0.14);
  p.scratches(R, o.scratch ?? 30, 10 * u, 70 * u, { c: tone(base, 1.2), r: 0.7, a: 0.2 }, 0.7);
  p.noise({ c: 0.014, r: 0.05, h: 0.01 }, noiseField(S, o.seed || 201, 8, 5));
  return p.build({ normal: o.normal ?? 2.4 });
}

/** Stone slabs with veins. o: base, vein, slabs (per tile side), inlay (metal strip colour at the joints), polish. */
export function texMarble(S, o = {}) {
  const p = createPainter(S),
    R = seeded(o.seed || 211),
    u = S / 1024,
    n = o.slabs || 2,
    base = o.base || '#d8cfbd',
    vein = o.vein || '#8a7a62',
    rough = o.polish ?? 0.16,
    sz = S / n;
  p.base(base, 0.5, rough, 0);
  const nf = noiseField(S, (o.seed || 211) + 3, 4, 5, 0.55);
  for (let k = 0; k < 26; k++) p.blob('C', R() * S, R() * S, (120 + R() * 320) * u, R() < 0.5 ? tone(base, 0.8) : tone(base, 1.1, 8), 0.16);
  // veins: wandering lines, thick trunks with thin branches
  const veinLine = (x, y, a, len, w, al) => {
    const pts = [[x, y]];
    let ca = a;
    for (let s = 0; s < len; s += 18 * u) {
      ca += (R() - 0.5) * 0.5;
      x += Math.cos(ca) * 18 * u;
      y += Math.sin(ca) * 18 * u;
      pts.push([x, y]);
    }
    wrap9(S, (ox, oy) =>
      p.line(
        (c) => {
          c.moveTo(pts[0][0] + ox, pts[0][1] + oy);
          for (const q of pts) c.lineTo(q[0] + ox, q[1] + oy);
        },
        w,
        { c: vein, a: al, cap: 'round' },
      ),
    );
    return pts;
  };
  for (let k = 0; k < (o.veins ?? 9); k++) {
    const a = (o.dir ?? 0.6) + (R() - 0.5) * 0.7,
      pts = veinLine(R() * S, R() * S, a, (400 + R() * 700) * u, (2.5 + R() * 5) * u, 0.22 + R() * 0.3);
    for (let q = 0; q < 3; q++) {
      const s = pts[Math.floor(R() * pts.length)];
      veinLine(s[0], s[1], a + (R() < 0.5 ? 1 : -1) * (0.5 + R() * 0.7), (80 + R() * 260) * u, (1 + R() * 1.6) * u, 0.2 + R() * 0.25);
    }
  }
  for (let k = 0; k < 40; k++) veinLine(R() * S, R() * S, R() * 6.28, (30 + R() * 120) * u, 0.8 * u, 0.12);
  // joints
  const jc = o.inlay || tone(base, 0.35),
    jw = (o.inlay ? 7 : 3) * u,
    jv = { c: jc, h: o.inlay ? 0.52 : 0.3, r: o.inlay ? 0.22 : 0.7, m: o.inlay ? 1 : 0 };
  for (let i = 0; i < n; i++) {
    p.rect(i * sz - jw / 2, 0, jw, S, jv);
    p.rect(0, i * sz - jw / 2, S, jw, jv);
  }
  p.rect(S - jw / 2, 0, jw / 2, S, jv);
  p.rect(0, S - jw / 2, S, jw / 2, jv);
  for (let k = 0; k < 16; k++) p.blob('R', R() * S, R() * S, (60 + R() * 200) * u, R() < 0.6 ? rough * 0.5 : rough + 0.3, 0.2);
  p.scratches(R, 40, 20 * u, 120 * u, { r: rough + 0.3, a: 0.25 }, 0.6);
  p.noise({ c: 0.03, r: 0.03 }, nf);
  return p.build({ normal: o.normal ?? 0.9 });
}

/** Smooth trowelled plaster. */
export function texPlaster(S, o = {}) {
  const p = createPainter(S),
    R = seeded(o.seed || 221),
    u = S / 1024,
    base = o.base || '#cfc7b6';
  p.base(base, 0.5, o.rough ?? 0.62, 0);
  for (let k = 0; k < 60; k++) p.blob('C', R() * S, R() * S, (80 + R() * 260) * u, R() < 0.5 ? tone(base, 0.86) : tone(base, 1.08, 6), 0.12);
  for (let k = 0; k < 220; k++) {
    const x = R() * S,
      y = R() * S,
      a = R() * 6.28,
      l = (60 + R() * 200) * u;
    // (his drew each with its own draws of the random source inside the nine wraps: kept, so the same plaster)
    wrap9(S, (ox, oy) =>
      p.line(
        (c) => {
          c.moveTo(x + ox, y + oy);
          c.quadraticCurveTo(x + ox + Math.cos(a) * l * 0.5 + 30 * u, y + oy + Math.sin(a) * l * 0.5, x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l);
        },
        (14 + R() * 30) * u,
        { c: R() < 0.5 ? '#fff' : '#000', a: 0.025, h: R() < 0.5 ? 0.54 : 0.46, r: R() < 0.5 ? 0.5 : 0.72, cap: 'round' },
      ),
    );
  }
  if (o.band) {
    p.rect(0, S * 0.5 - 5 * u, S, 10 * u, { c: o.band, h: 0.68, r: 0.25, m: 1 });
    p.rect(0, S * 0.5 + 5 * u, S, 3 * u, { c: '#000', a: 0.4, h: 0.4 });
  }
  p.noise({ c: 0.02, r: 0.07, h: 0.02 }, noiseField(S, o.seed || 221, 16, 5, 0.6));
  return p.build({ normal: o.normal ?? 1.3 });
}

/** Glazed ceramic tiles, hand-made: each one a little off in tone and level. */
export function texGlazed(S, o = {}) {
  const p = createPainter(S),
    R = seeded(o.seed || 231),
    u = S / 1024,
    n = o.n || 8,
    base = o.base || '#1f4a3c',
    sz = S / n,
    g = (o.gap || 5) * u,
    brick = !!o.brick;
  p.base(o.grout || '#2a2622', 0.3, 0.85, 0);
  for (let j = 0; j < n * (brick ? 2 : 1); j++)
    for (let i = -1; i < n; i++) {
      const w = sz,
        h = brick ? sz / 2 : sz,
        x0 = i * sz + (brick && j % 2 ? sz / 2 : 0),
        y = j * h,
        k = 0.78 + R() * 0.42,
        lift = 0.6 + R() * 0.1,
        rr = (o.rough ?? 0.12) + R() * 0.1;
      for (const x of x0 < 0 ? [x0, x0 + S] : [x0]) {
        p.rect(x + g, y + g, w - 2 * g, h - 2 * g, { c: tone(base, k), h: lift, r: rr });
        p.rect(x + g * 2.2, y + g * 2.2, w - 4.4 * g, h - 4.4 * g, { h: lift + 0.08 });
        p.rect(x + g, y + g, w - 2 * g, 2.5 * u, { c: '#fff', a: 0.16 });
        p.rect(x + g, y + h - g - 2.5 * u, w - 2 * g, 2.5 * u, { c: '#000', a: 0.25 });
        if (R() < 0.12) p.circle(x + w * (0.3 + R() * 0.4), y + h * (0.3 + R() * 0.4), (3 + R() * 8) * u, { c: tone(base, 0.5), a: 0.5, r: 0.5 });
      }
    }
  if (o.band) p.rect(0, S * 0.5 - sz * 0.14, S, sz * 0.28, { c: o.band, h: 0.74, r: 0.22, m: 1 });
  p.noise({ c: 0.02, r: 0.04, h: 0.012 }, noiseField(S, o.seed || 231, 8, 5));
  return p.build({ normal: o.normal ?? 2.6 });
}

/** Basket-weave parquet: squares of parallel strips, turned square to square. */
export function texParquet(S, o = {}) {
  const p = createPainter(S),
    R = seeded(o.seed || 241),
    u = S / 1024,
    n = o.n || 4,
    strips = o.strips || 4,
    base = o.base || '#7a4f2c',
    sz = S / n,
    sw = sz / strips;
  p.base(tone(base, 0.4), 0.35, 0.7, 0);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++)
      for (let k = 0; k < strips; k++) {
        const horiz = (i + j) % 2 === 0,
          x = i * sz + (horiz ? 0 : k * sw),
          y = j * sz + (horiz ? k * sw : 0),
          w = horiz ? sz : sw,
          h = horiz ? sw : sz,
          t = 0.72 + R() * 0.5,
          e = 1.2 * u;
        p.rect(x + e, y + e, w - 2 * e, h - 2 * e, { c: tone(base, t), h: 0.58 + R() * 0.05, r: (o.rough ?? 0.3) + R() * 0.12 });
        for (let q = 0; q < 9; q++) {
          const f = R(),
            ll = 0.3 + R() * 0.7;
          if (horiz) p.rect(x + e + (1 - ll) * R() * w, y + e + f * (h - 2 * e), ll * w * 0.9, 1.2 * u, { c: '#000', a: 0.1 + R() * 0.12 });
          else p.rect(x + e + f * (w - 2 * e), y + e + (1 - ll) * R() * h, 1.2 * u, ll * h * 0.9, { c: '#000', a: 0.1 + R() * 0.12 });
        }
      }
  for (let k = 0; k < 20; k++) p.blob('R', R() * S, R() * S, (60 + R() * 200) * u, R() < 0.5 ? 0.15 : 0.6, 0.2);
  p.noise({ c: 0.018, r: 0.05, h: 0.008 }, noiseField(S, o.seed || 241, 8, 5));
  return p.build({ normal: o.normal ?? 1.6 });
}

/** Cut stone pavers in running courses of uneven length, with dark or mossy joints. */
export function texPavers(S, o = {}) {
  const p = createPainter(S),
    R = seeded(o.seed || 251),
    u = S / 1024,
    rows = o.rows || 5,
    base = o.base || '#8f8a7c',
    rh = S / rows,
    g = (o.gap || 7) * u;
  p.base(o.joint || '#2c2f24', 0.25, 0.9, 0);
  for (let j = 0; j < rows; j++) {
    let x = -R() * S * 0.2;
    const y = j * rh,
      first = x;
    while (x < S) {
      const w = Math.min((S / 5) * (0.7 + R() * 1.1), S + first - x);
      if (w < 30 * u) break;
      const k = 0.8 + R() * 0.34,
        lift = 0.58 + R() * 0.1;
      for (const xx of x < 0 ? [x, x + S] : [x]) {
        p.rect(xx + g, y + g, w - 2 * g, rh - 2 * g, { c: tone(base, k), h: lift, r: (o.rough ?? 0.72) + R() * 0.12 });
        p.rect(xx + 2.4 * g, y + 2.4 * g, w - 4.8 * g, rh - 4.8 * g, { h: lift + 0.07 });
        for (let q = 0; q < 5; q++) p.blob('C', xx + R() * w, y + R() * rh, (20 + R() * 60) * u, R() < 0.5 ? '#000' : '#fff', 0.07);
      }
      x += w;
    }
  }
  if (o.moss)
    for (let k = 0; k < 90; k++) {
      const j = Math.floor(R() * rows),
        x = R() * S,
        y = j * rh + (R() - 0.5) * 10 * u;
      p.blob('C', x, y, (8 + R() * 30) * u, o.moss, 0.5);
      p.blob('H', x, y, (8 + R() * 24) * u, 0.5, 0.4);
    }
  p.noise({ c: 0.03, r: 0.06, h: 0.03 }, noiseField(S, o.seed || 251, 16, 5, 0.6));
  return p.build({ normal: o.normal ?? 3 });
}

/** A planted wall: thousands of overlapping leaves, darkest deepest. */
export function texLeaves(S, o = {}) {
  const p = createPainter(S),
    R = seeded(o.seed || 261),
    u = S / 1024,
    cols = o.cols || ['#17351c', '#21502a', '#2f6b34', '#4a8a3c', '#6fa64a'];
  p.base('#0a140c', 0.1, 0.85, 0);
  const N = o.count || 5200;
  for (let i = 0; i < N; i++) {
    const d = i / N,
      x = R() * S,
      y = R() * S,
      a = R() * 6.28,
      l = (16 + R() * 30) * u * (1.2 - d * 0.3),
      w = l * (0.28 + R() * 0.22),
      ci = Math.min(cols.length - 1, Math.floor(d * cols.length + (R() - 0.5) * 1.4)),
      col = cols[Math.max(0, ci)];
    wrap9(S, (ox, oy) => {
      if (x + ox < -l || x + ox > S + l || y + oy < -l || y + oy > S + l) return;
      p.fill((c) => c.ellipse(x + ox, y + oy, l, w, a, 0, 7), { c: tone(col, 0.8 + R() * 0.4), h: 0.2 + d * 0.7, r: 0.42 + R() * 0.25 });
      p.line(
        (c) => {
          c.moveTo(x + ox - Math.cos(a) * l, y + oy - Math.sin(a) * l);
          c.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l);
        },
        1.2 * u,
        { c: '#000', a: 0.22, h: 0.15 + d * 0.6 },
      );
    });
  }
  if (o.flowers) for (let i = 0; i < 70; i++) p.circle(R() * S, R() * S, (4 + R() * 5) * u, { c: o.flowers[Math.floor(R() * o.flowers.length)], h: 0.95, r: 0.6 });
  return p.build({ normal: o.normal ?? 3.4 });
}

/** Cut-pile carpet with an optional woven motif. */
export function texCarpet(S, o = {}) {
  const p = createPainter(S),
    R = seeded(o.seed || 271),
    u = S / 1024,
    base = o.base || '#1b2a4a';
  p.base(base, 0.5, 0.96, 0);
  if (o.motif) {
    const n = o.n || 4,
      sz = S / n;
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const cx = (i + 0.5) * sz,
          cy = (j + 0.5) * sz;
        p.line(
          (c) => {
            c.moveTo(cx, cy - sz * 0.42);
            c.lineTo(cx + sz * 0.42, cy);
            c.lineTo(cx, cy + sz * 0.42);
            c.lineTo(cx - sz * 0.42, cy);
            c.closePath();
          },
          5 * u,
          { c: o.motif, a: 0.8, h: 0.56 },
        );
        p.circle(cx, cy, sz * 0.07, { c: o.motif, a: 0.8, h: 0.56 });
        p.circle(i * sz, j * sz, sz * 0.05, { c: o.motif, a: 0.6 });
      }
  }
  for (let k = 0; k < 30; k++) p.blob('C', R() * S, R() * S, (80 + R() * 220) * u, R() < 0.5 ? '#000' : '#fff', 0.05);
  p.noise({ c: 0.05, h: 0.12 }, noiseField(S, o.seed || 271, 128, 3, 0.8));
  p.noise({ c: 0.02, h: 0.05 }, noiseField(S, (o.seed || 271) + 1, 16, 4));
  return p.build({ normal: o.normal ?? 1.5 });
}

/** Upholstered wall panels: cloth stretched over pads, stitched at the seams. */
export function texPadded(S, o = {}) {
  const p = createPainter(S),
    R = seeded(o.seed || 281),
    u = S / 1024,
    cols = o.cols || 2,
    rows = o.rows || 2,
    base = o.base || '#2a3550',
    pw = S / cols,
    ph = S / rows;
  p.base(tone(base, 0.3), 0.2, 0.9, 0);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const x = i * pw,
        y = j * ph,
        k = 0.9 + R() * 0.2;
      for (let s = 0; s < 7; s++) {
        const e = (6 + s * 7) * u;
        p.rect(x + e, y + e, pw - 2 * e, ph - 2 * e, { c: s === 0 ? tone(base, k) : undefined, h: 0.5 + s * 0.055, r: s === 0 ? 0.92 : undefined });
      }
      p.line((c) => c.rect(x + 16 * u, y + 16 * u, pw - 32 * u, ph - 32 * u), 1.5 * u, { c: tone(base, 1.5), a: 0.35 });
    }
  if (o.band) p.rect(0, S * 0.5 - 4 * u, S, 8 * u, { c: o.band, h: 0.8, r: 0.25, m: 1 });
  p.noise({ c: 0.035, h: 0.05 }, noiseField(S, o.seed || 281, 128, 3, 0.8));
  return p.build({ normal: o.normal ?? 2.2 });
}

/** Plain woven upholstery, pale, so a material's colour tints it. */
export function texCloth(S, o = {}) {
  const p = createPainter(S),
    R = seeded(o.seed || 291),
    n = 128,
    st = S / n;
  p.base('#cfcfcf', 0.5, 0.94, 0);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const up = (x + y) % 2 === 0;
      p.rect(x * st, y * st, st * 0.92, st * 0.92, { h: up ? 0.7 : 0.42, c: up ? '#dcdcdc' : '#bdbdbd' });
    }
  for (let k = 0; k < 24; k++) p.blob('C', R() * S, R() * S, S * (0.06 + R() * 0.16), R() < 0.5 ? '#000' : '#fff', 0.05);
  p.noise({ c: 0.04, h: 0.06 }, noiseField(S, o.seed || 291, 32, 4, 0.7));
  return p.build({ normal: o.normal ?? 1.8 });
}

/** A wall of books: shelves of spines in leather and cloth, gold bands and labels, a few leaning, the boards between them. One tile is `rows` shelves tall. */
export function texBooks(S, o = {}) {
  const p = createPainter(S),
    R = seeded(o.seed || 331),
    u = S / 1024,
    rows = o.rows || 4,
    wood = o.wood || '#3a2214',
    rh = S / rows,
    board = 26 * u;
  const cols = o.cols || ['#5c1a1a', '#1d2c4a', '#1f3d2e', '#6b4a2a', '#2a2422', '#c9b896', '#3d2a4a', '#7a2f1f', '#16323a', '#8a6a3a'];
  p.base('#0a0604', 0.04, 0.9, 0);
  for (let j = 0; j < rows; j++) {
    const y0 = j * rh,
      top = y0 + board,
      bot = y0 + rh;
    let x = 0;
    while (x < S - 1) {
      let w = (16 + R() * 34) * u;
      if (S - x - w < 14 * u) w = S - x;
      // a gap where one is out on loan
      if (R() < 0.04 && S - x > 80 * u) {
        x += (10 + R() * 26) * u;
        continue;
      }
      const h = (rh - board) * (0.7 + R() * 0.27),
        c = cols[Math.floor(R() * cols.length)],
        k = 0.75 + R() * 0.5,
        y = bot - h,
        lift = 0.55 + R() * 0.2,
        rr = c === '#c9b896' ? 0.7 : 0.38 + R() * 0.25;
      p.rect(x + 0.6 * u, y, w - 1.2 * u, h, { c: tone(c, k), h: lift, r: rr, m: 0 });
      p.rect(x + 0.6 * u, y, 2.2 * u, h, { c: '#000', a: 0.35, h: lift - 0.12 });
      p.rect(x + w - 2.8 * u, y, 2.2 * u, h, { c: '#000', a: 0.3, h: lift - 0.12 });
      p.rect(x + w * 0.3, y, w * 0.25, h, { c: '#fff', a: 0.07 });
      p.rect(x + 0.6 * u, y, w - 1.2 * u, 2 * u, { c: '#fff', a: 0.14, h: lift - 0.06 });
      const gold = R() < 0.7,
        gc = gold ? '#c9a14a' : tone(c, 1.9, 20),
        nb = 1 + Math.floor(R() * 3);
      for (let q = 0; q < nb; q++) {
        const by = y + h * (0.08 + q * 0.07 + (q ? R() * 0.02 : 0));
        p.rect(x + 1.4 * u, by, w - 2.8 * u, 2.4 * u, { c: gc, h: lift + 0.05, r: gold ? 0.3 : 0.5, m: gold ? 1 : 0 });
        p.rect(x + 1.4 * u, y + h - (by - y) - 2.4 * u, w - 2.8 * u, 2.4 * u, { c: gc, h: lift + 0.05, r: gold ? 0.3 : 0.5, m: gold ? 1 : 0 });
      }
      if (w > 24 * u && R() < 0.75) {
        const ly = y + h * (0.3 + R() * 0.12),
          lh = h * (0.1 + R() * 0.12);
        p.rect(x + 3.5 * u, ly, w - 7 * u, lh, { c: R() < 0.5 ? '#1a1210' : tone(c, 0.5), h: lift + 0.03, r: 0.5 });
        for (let q = 0; q < 3; q++) p.rect(x + 6 * u, ly + lh * (0.22 + q * 0.26), (w - 12 * u) * (0.5 + R() * 0.5), 1.6 * u, { c: gc, a: 0.9, m: gold ? 1 : 0, r: 0.35 });
      }
      x += w;
    }
    p.rect(0, y0, S, board, { c: tone(wood, 1.1), h: 0.86, r: 0.42 });
    p.rect(0, y0, S, 3 * u, { c: '#fff', a: 0.1 });
    p.rect(0, top, S, 16 * u, { c: '#000', a: 0.55, h: 0.2 });
    p.rect(0, top - 4 * u, S, 4 * u, { c: o.trim || '#b78d45', h: 0.9, r: 0.28, m: 1 });
  }
  p.noise({ c: 0.02, r: 0.05, h: 0.012 }, noiseField(S, o.seed || 331, 32, 4, 0.6));
  return p.build({ normal: o.normal ?? 3.2 });
}

/** Wood panelling: raised fields in rails and stiles, with grain. One tile is cols x rows panels. */
export function texWainscot(S, o = {}) {
  const p = createPainter(S),
    R = seeded(o.seed || 341),
    u = S / 1024,
    cols = o.cols || 2,
    rows = o.rows || 2,
    base = o.base || '#4a2c17',
    rough = o.rough ?? 0.36,
    pw = S / cols,
    ph = S / rows,
    st = (o.stile || 52) * u;
  p.base(base, 0.5, rough, 0);
  const grain = (x, y, w, h, vert, k) => {
    const n = Math.round((vert ? w : h) / (2.2 * u));
    for (let i = 0; i < n; i++) {
      const t = R(),
        a = 0.05 + R() * 0.16,
        c = R() < 0.6 ? '#000' : tone(base, 1.7, 14),
        wob = (R() - 0.5) * 10 * u;
      if (vert) {
        const gx = x + t * w;
        p.line(
          (q) => {
            q.moveTo(gx, y);
            q.bezierCurveTo(gx + wob, y + h * 0.33, gx - wob, y + h * 0.66, gx + wob * 0.4, y + h);
          },
          (0.8 + R() * 1.8) * u,
          { c, a: a * k },
        );
      } else {
        const gy = y + t * h;
        p.line(
          (q) => {
            q.moveTo(x, gy);
            q.bezierCurveTo(x + w * 0.33, gy + wob, x + w * 0.66, gy - wob, x + w, gy + wob * 0.4);
          },
          (0.8 + R() * 1.8) * u,
          { c, a: a * k },
        );
      }
    }
  };
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const x = i * pw,
        y = j * ph,
        k = 0.9 + R() * 0.2;
      p.rect(x, y, pw, ph, { c: tone(base, k * 0.92), h: 0.6, r: rough + 0.04 });
      grain(x, y, pw, st, false, 1);
      grain(x, y + ph - st, pw, st, false, 1);
      grain(x, y + st, st, ph - 2 * st, true, 1);
      grain(x + pw - st, y + st, st, ph - 2 * st, true, 1);
      p.rect(x + st, y + st, pw - 2 * st, ph - 2 * st, { c: tone(base, 0.5), h: 0.3, r: rough + 0.1 });
      for (let s2 = 0; s2 < 6; s2++) {
        const e = st + (5 + s2 * 4.5) * u;
        p.rect(x + e, y + e, pw - 2 * e, ph - 2 * e, { c: s2 === 5 ? tone(base, k * 1.06) : undefined, h: 0.36 + s2 * 0.05, r: s2 === 5 ? rough - 0.04 : undefined });
      }
      const e = st + 28 * u;
      grain(x + e, y + e, pw - 2 * e, ph - 2 * e, true, 1.3);
      if (R() < 0.5) {
        const kx = x + e + R() * (pw - 2 * e),
          ky = y + e + R() * (ph - 2 * e);
        for (let q = 0; q < 5; q++) p.line((c) => c.ellipse(kx, ky, (6 + q * 7) * u, (14 + q * 16) * u, 0, 0, 7), 1.4 * u, { c: '#000', a: 0.16 });
      }
      p.line((c) => c.rect(x + 0.5 * u, y + 0.5 * u, pw - u, ph - u), 2.5 * u, { c: '#000', a: 0.5, h: 0.25 });
    }
  if (o.trim)
    for (const y of o.trimAt || [0.5]) {
      p.rect(0, S * y - 6 * u, S, 12 * u, { c: o.trim, h: 0.78, r: 0.26, m: 1 });
      p.rect(0, S * y + 6 * u, S, 3 * u, { c: '#000', a: 0.5, h: 0.3 });
    }
  for (let k = 0; k < 16; k++) p.blob('R', R() * S, R() * S, (60 + R() * 200) * u, R() < 0.5 ? rough * 0.5 : rough + 0.25, 0.18);
  for (let k = 0; k < 10; k++) p.blob('C', R() * S, R() * S, (80 + R() * 260) * u, R() < 0.5 ? '#000' : '#fff', 0.05);
  p.noise({ c: 0.012, r: 0.04, h: 0.008 }, noiseField(S, o.seed || 341, 16, 5));
  return p.build({ normal: o.normal ?? 2.6 });
}

// (size: a share of the level’s tile, as ./surfaces.js’s rows; cloth his fixed 512. tile: metres a tile where a look
// lays it bare; the Home station lays each at its own, as his did, ./library.js’s std)
const row = (paint, tile, size = 1) => Object.freeze({ paint, tile, size });
export const HOME = Object.freeze({
  cloth: row(() => texCloth(512), 0.6, 512),
  // the hangar: cream ceramic hull panels with a brass rail, a honed slate deck with brass joints
  hCream: row((S) => texPanelled(S, { base: '#d6cfbf', cols: 2, rows: 2, trim: '#b8955a', trimAt: [0.5], rough: 0.46, seed: 301 }), 4),
  hSlate: row((S) => texMarble(S, { base: '#3a3d42', vein: '#8d939c', slabs: 2, inlay: '#b08d57', polish: 0.22, veins: 5, seed: 302, normal: 0.7 }), 4),
  // the lobby and the atrium: travertine floor with brass inlay, warm plaster, a coffered ceiling
  hTravertine: row((S) => texMarble(S, { base: '#d9cdb6', vein: '#a48b68', slabs: 2, inlay: '#b08d57', polish: 0.14, veins: 10, dir: 0.2, seed: 303 }), 3),
  hPlaster: row((S) => texPlaster(S, { base: '#d3c9b5', band: '#b08d57', seed: 304 }), 4),
  hCoffer: row((S) => texPanelled(S, { base: '#d9d1bf', cols: 2, rows: 2, gap: 22, fix: false, stain: 6, scratch: 0, rough: 0.7, seed: 321, normal: 3.2 }), 2),
  // the cantina: bottle-green glazed brick, basket-weave walnut
  hGlaze: row((S) => texGlazed(S, { base: '#1d4a3b', n: 8, brick: true, band: '#b08d57', seed: 305 }), 2.4),
  hParquet: row((S) => texParquet(S, { base: '#6a5440', n: 4, strips: 4, rough: 0.36, seed: 306 }), 2.4),
  // the garden: mossy pavers, ashlar walls, a planted wall
  hPavers: row((S) => texPavers(S, { base: '#9a9484', moss: '#3d5a2a', rows: 5, seed: 307 }), 3),
  hAshlar: row((S) => texPavers(S, { base: '#cfc3ab', joint: '#7a705e', rows: 4, gap: 4, rough: 0.66, seed: 322, normal: 2 }), 3),
  hLeaves: row((S) => texLeaves(S, { seed: 308, flowers: ['#f2e9c8', '#e8b8c8', '#f4d06a'] }), 2),
  // the screen room and the gallery: midnight carpet, padded cloth walls, lacquer panels, a wine carpet
  hCarpet: row((S) => texCarpet(S, { base: '#1a2540', motif: '#31446e', n: 4, seed: 309 }), 2),
  hPadded: row((S) => texPadded(S, { base: '#2b3653', cols: 2, rows: 2, band: '#b08d57', seed: 310 }), 2.4),
  hLacquer: row((S) => texPanelled(S, { base: '#16233b', cols: 1, rows: 2, trim: '#b08d57', trimAt: [0.5], rough: 0.2, fix: false, stain: 4, scratch: 12, seed: 311, normal: 1.4 }), 3),
  hWine: row((S) => texCarpet(S, { base: '#4a1f24', motif: '#6c3338', n: 4, seed: 312 }), 2),
});
