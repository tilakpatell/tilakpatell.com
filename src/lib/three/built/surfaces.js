// The station’s surfaces, painted: each a recipe on the painter (./paint.js),
// a tile that repeats with no seam and is so many metres across wherever it
// is laid (SURFACES’ `tile`), so every wall and deck has the same texels a
// metre. The owner’s reference station’s (its tex.js), its numbers kept: the
// plates, the rivets, the polished traffic wear, the oil, the scratches.
// Nothing here knows three.
//
// A recipe: (S, seed?) → the painter’s build ({ size, colour, normal, orm, cut }), S the tile’s side in
// texels; drawn in the units of a 1,024 or 512 tile (`u`), so it is the same picture at any size.
//
//   STRUCTURE: { [name]: { paint, tile, size } }: the hangar’s and the hull’s own. tile: metres a tile (0: one
//     tile a face, a crate’s); size: its side as a share of the level’s tile size (./maps.js)

import { makeCanvas } from '../../canvas';
import { createPainter, noiseField, seeded } from './paint';

const TAU = Math.PI * 2;
// ── surfaces ──

// Hangar deck: 2x2 steel plates per 4 m tile, with tread, hatches, drains, wear.
function deck(S, seed = 3) {
  const p = createPainter(S),
    R = seeded(seed),
    n = S / 2,
    u = S / 1024;
  p.base('#4c5056', 0.6, 0.34, 0.7);
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 2; i++) {
      const x = i * n,
        y = j * n,
        t = R(),
        tone = 70 + R() * 18;
      p.rect(x, y, n, n, { c: `rgb(${tone | 0},${(tone * 1.03) | 0},${(tone * 1.08) | 0})`, r: 0.26 + R() * 0.16, m: 0.6 + R() * 0.25 });
      if (t < 0.3) {
        const m = n * 0.1,
          st = 24 * u;
        for (let yy = y + m, row = 0; yy < y + n - m; yy += st, row++)
          for (let xx = x + m + (row % 2) * st * 0.5; xx < x + n - m; xx += st) p.fill((c) => c.ellipse(xx, yy, 7 * u, 2.6 * u, (row % 2 ? 1 : -1) * 0.7, 0, TAU), { h: 0.78, r: 0.24, m: 0.8 });
      } else if (t < 0.58) {
        const m = n * 0.17;
        p.rect(x + m, y + m, n - 2 * m, n - 2 * m, { h: 0.55, c: '#42464c', r: 0.4 });
        p.line((c) => c.rect(x + m, y + m, n - 2 * m, n - 2 * m), 3 * u, { h: 0.25, c: '#1c1e21', r: 0.75, m: 0.3 });
        for (const [bx, by] of [
          [m + 14 * u, m + 14 * u],
          [n - m - 14 * u, m + 14 * u],
          [m + 14 * u, n - m - 14 * u],
          [n - m - 14 * u, n - m - 14 * u],
        ]) {
          p.circle(x + bx, y + by, 5 * u, { h: 0.8, c: '#9ba0a6', r: 0.2, m: 0.95 });
          p.circle(x + bx, y + by, 2 * u, { h: 0.45, c: '#2a2c30' });
        }
        p.rect(x + n * 0.44, y + n * 0.47, n * 0.12, n * 0.06, { h: 0.3, c: '#1a1c1f', r: 0.7 });
      } else if (t < 0.75) {
        for (let k = 0; k < 7; k++) p.rect(x + n * 0.28, y + n * (0.27 + k * 0.068), n * 0.44, n * 0.026, { h: 0.08, c: '#0b0c0d', r: 0.85, m: 0.2 });
      }
      p.line((c) => c.rect(x, y, n, n), 9 * u, { h: 0.1, c: '#141517', r: 0.8, m: 0.3 });
      p.line((c) => c.rect(x + 9 * u, y + 9 * u, n - 18 * u, n - 18 * u), 2 * u, { h: 0.7, c: '#8c9197', r: 0.26, m: 0.85, a: 0.7 });
      for (const [bx, by] of [
        [0.06, 0.06],
        [0.94, 0.06],
        [0.06, 0.94],
        [0.94, 0.94],
        [0.5, 0.06],
        [0.5, 0.94],
        [0.06, 0.5],
        [0.94, 0.5],
      ]) {
        p.circle(x + bx * n, y + by * n, 6 * u, { h: 0.85, c: '#a2a7ad', r: 0.2, m: 0.95 });
        p.circle(x + bx * n, y + by * n, 2.4 * u, { h: 0.5, c: '#303236' });
      }
    }
  for (let k = 0; k < 26; k++) p.blob('R', R() * S, R() * S, (60 + R() * 170) * u, 0.1, 0.55); // polished traffic wear
  for (let k = 0; k < 14; k++) p.blob('R', R() * S, R() * S, (40 + R() * 120) * u, 0.7, 0.35); // scuffed
  for (let k = 0; k < 12; k++) {
    const x = R() * S,
      y = R() * S,
      r = (30 + R() * 90) * u;
    p.blob('C', x, y, r, '#101112', 0.5);
    p.blob('R', x, y, r, 0.12, 0.6);
  } // oil
  p.scratches(R, 190, 20 * u, 200 * u, { r: 0.72, a: 0.5 });
  p.scratches(R, 70, 30 * u, 260 * u, { c: '#b9bdc2', a: 0.22, m: 0.95 });
  p.noise({ c: 0.05, r: 0.1, h: 0.025, m: 0.08 }, noiseField(S, seed, 8, 6));
  p.noise({ r: 0.09, c: 0.03 }, noiseField(S, seed + 9, 2, 4));
  return p.build({ normal: 2.6 });
}

// Hangar wall cladding: painted steel panels, vents, rivet rows; 4 m tile.
function wall(S, seed = 7) {
  const p = createPainter(S),
    R = seeded(seed),
    u = S / 1024;
  p.base('#7d8187', 0.6, 0.56, 0.25);
  const rows = [
    [0, 0.26],
    [0.26, 0.2],
    [0.46, 0.34],
    [0.8, 0.2],
  ];
  for (const [ry, rh] of rows) {
    let x = 0;
    while (x < S - 1) {
      let w = [S / 4, S / 2, S / 4, S / 2][Math.floor(R() * 4)];
      if (x + w > S) w = S - x;
      const y = ry * S,
        h = rh * S,
        tone = 118 + R() * 22,
        kind = R();
      p.rect(x, y, w, h, { c: `rgb(${tone | 0},${(tone * 1.025) | 0},${(tone * 1.07) | 0})`, r: 0.48 + R() * 0.14, m: 0.18 + R() * 0.15 });
      if (kind < 0.2 && w > S / 3) {
        const m = 34 * u;
        p.rect(x + m, y + m, w - 2 * m, h - 2 * m, { h: 0.42, c: '#2b2e33', r: 0.62, m: 0.5 });
        for (let yy = y + m + 8 * u; yy < y + h - m - 8 * u; yy += 15 * u) {
          p.rect(x + m + 8 * u, yy, w - 2 * m - 16 * u, 7 * u, { h: 0.7, c: '#565a61', r: 0.4, m: 0.7 });
          p.rect(x + m + 8 * u, yy + 7 * u, w - 2 * m - 16 * u, 5 * u, { h: 0.2, c: '#0c0d0f' });
        }
      } else if (kind < 0.45) {
        const m = 26 * u;
        p.rect(x + m, y + m, w - 2 * m, h - 2 * m, { h: 0.66, r: 0.42 });
        p.line((c) => c.rect(x + m, y + m, w - 2 * m, h - 2 * m), 2.5 * u, { h: 0.4, c: '#3a3d42', r: 0.7 });
      } else if (kind < 0.55) {
        p.rect(x + w * 0.1, y + h * 0.35, w * 0.8, h * 0.12, { c: '#b9772a', r: 0.5, m: 0.05 });
      }
      p.line((c) => c.rect(x, y, w, h), 6 * u, { h: 0.14, c: '#1b1d20', r: 0.8, m: 0.4 });
      p.line((c) => c.rect(x + 6 * u, y + 6 * u, w - 12 * u, h - 12 * u), 1.6 * u, { h: 0.72, c: '#a0a5ab', r: 0.3, m: 0.8, a: 0.6 });
      for (let bx = x + 20 * u; bx < x + w - 10 * u; bx += 44 * u)
        for (const by of [y + 15 * u, y + h - 15 * u]) {
          p.circle(bx, by, 3.6 * u, { h: 0.82, c: '#9a9fa5', r: 0.25, m: 0.9 });
        }
      x += w;
    }
  }
  for (let k = 0; k < 38; k++) {
    const x = R() * S,
      y = R() * S,
      r = (2 + R() * 7) * u,
      n = 5 + Math.floor(R() * 4),
      a0 = R() * TAU;
    p.fill(
      (c) => {
        for (let q = 0; q < n; q++) {
          const a = a0 + (q / n) * TAU,
            rr = r * (0.45 + R() * 0.75);
          c[q ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr * 1.6, y + Math.sin(a) * rr);
        }
        c.closePath();
      },
      { c: '#9a9ea4', m: 0.9, r: 0.34, h: 0.56, a: 0.8 },
    );
  } // paint chips
  for (let k = 0; k < 16; k++) {
    const x = R() * S,
      y = R() * S;
    p.fill((c) => c.rect(x, y, (4 + R() * 8) * u, (60 + R() * 180) * u), { c: '#3a3530', a: 0.16 });
  } // streak stains
  p.scratches(R, 80, 20 * u, 120 * u, { r: 0.75, a: 0.4 });
  p.noise({ c: 0.045, r: 0.09, h: 0.02 }, noiseField(S, seed, 8, 6));
  p.noise({ c: 0.04, r: 0.06 }, noiseField(S, seed + 3, 2, 3));
  return p.build({ normal: 2.4 });
}

// Dark structural steel: ribs, frames, housings.
function hull(S, seed = 11) {
  const p = createPainter(S),
    R = seeded(seed),
    u = S / 512;
  p.base('#3b3e43', 0.6, 0.5, 0.7);
  for (let k = 0; k < 4; k++) {
    const y = ((k + 0.5) * S) / 4;
    p.line(
      (c) => {
        c.moveTo(0, y);
        c.lineTo(S, y);
      },
      3 * u,
      { h: 0.2, c: '#141517', r: 0.8 },
    );
  }
  for (let k = 0; k < 2; k++) {
    const x = ((k + 0.5) * S) / 2;
    p.line(
      (c) => {
        c.moveTo(x, 0);
        c.lineTo(x, S);
      },
      3 * u,
      { h: 0.2, c: '#141517', r: 0.8 },
    );
  }
  for (let y = S / 8; y < S; y += S / 4) for (let x = S / 16; x < S; x += S / 8) p.circle(x, y, 3.2 * u, { h: 0.85, c: '#6c7077', r: 0.25, m: 0.95 });
  for (let k = 0; k < 40; k++) p.blob('R', R() * S, R() * S, (20 + R() * 70) * u, R() < 0.5 ? 0.2 : 0.75, 0.4);
  p.scratches(R, 120, 10 * u, 90 * u, { c: '#8a8f96', a: 0.25, r: 0.3, m: 1 });
  p.noise({ c: 0.04, r: 0.12, h: 0.03 }, noiseField(S, seed, 8, 5));
  return p.build({ normal: 2 });
}

// Brushed steel with directional grain.
function brushed(S, seed = 13) {
  const p = createPainter(S),
    R = seeded(seed);
  p.base('#b4b8be', 0.5, 0.3, 1);
  for (let k = 0; k < S * 3; k++) {
    const y = R() * S,
      x = R() * S,
      l = S * (0.2 + R() * 0.8),
      v = R();
    for (const ox of [-S, 0]) {
      p.rect(x + ox, y, l, 1, { r: 0.16 + v * 0.34, a: 0.35 });
      p.rect(x + ox, y, l, 1, { h: 0.4 + v * 0.2, a: 0.3 });
      p.rect(x + ox, y, l, 1, { c: v > 0.5 ? '#d0d3d8' : '#8f9399', a: 0.12 });
    }
  }
  p.noise({ r: 0.05 }, noiseField(S, seed, 4, 4));
  return p.build({ normal: 0.9 });
}

// Neutral painted metal with chips; tint it through material.color.
function paint(S, seed = 17) {
  const p = createPainter(S),
    R = seeded(seed),
    u = S / 512;
  p.base('#e9e9e9', 0.6, 0.42, 0.05);
  for (let k = 0; k < 110; k++) {
    const x = R() * S,
      y = R() * S,
      r = (2 + R() * R() * 16) * u;
    p.fill(
      (c) => {
        c.ellipse(x, y, r, r * (0.4 + R() * 0.6), R() * 3, 0, TAU);
      },
      { c: '#6f7378', m: 0.95, r: 0.34, h: 0.52 },
    );
  }
  for (let k = 0; k < 20; k++) p.blob('C', R() * S, R() * S, (30 + R() * 80) * u, '#77706a', 0.16);
  for (let k = 0; k < 20; k++) p.blob('R', R() * S, R() * S, (30 + R() * 90) * u, R() < 0.5 ? 0.22 : 0.7, 0.4);
  p.scratches(R, 90, 10 * u, 110 * u, { c: '#8d9196', a: 0.35, m: 0.9, r: 0.35 });
  p.noise({ c: 0.035, r: 0.08, h: 0.03 }, noiseField(S, seed, 8, 5));
  return p.build({ normal: 1.6 });
}

// Polished dark composite tile for the promenade and bays; 2 m tile, 2x2.
function gloss(S, seed = 19) {
  const p = createPainter(S),
    R = seeded(seed),
    n = S / 2,
    u = S / 1024;
  p.base('#2c2f35', 0.6, 0.14, 0.35);
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 2; i++) {
      const t = 40 + R() * 9;
      p.rect(i * n, j * n, n, n, { c: `rgb(${t | 0},${(t * 1.05) | 0},${(t * 1.16) | 0})`, r: 0.1 + R() * 0.07 });
      p.line((c) => c.rect(i * n, j * n, n, n), 4 * u, { h: 0.25, c: '#08090a', r: 0.6, m: 0.2 });
    }
  for (let k = 0; k < 30; k++) p.blob('R', R() * S, R() * S, (50 + R() * 200) * u, R() < 0.6 ? 0.05 : 0.34, 0.5);
  p.scratches(R, 120, 20 * u, 160 * u, { r: 0.4, a: 0.35 }, 0.8);
  p.noise({ c: 0.02, r: 0.05, h: 0.012 }, noiseField(S, seed, 4, 6));
  return p.build({ normal: 1.4 });
}

// Clean interior wall panel for bays and promenade; 2 m tile.
function panel(S, seed = 23) {
  const p = createPainter(S),
    R = seeded(seed),
    u = S / 1024;
  p.base('#8d9198', 0.6, 0.5, 0.15);
  const cols = [0, 0.5],
    rows = [0, 0.62];
  for (const cx of cols)
    for (const ry of rows) {
      const x = cx * S,
        y = ry * S,
        w = S / 2,
        h = (ry === 0 ? 0.62 : 0.38) * S,
        t = 132 + R() * 14;
      p.rect(x, y, w, h, { c: `rgb(${t | 0},${(t * 1.025) | 0},${(t * 1.07) | 0})`, r: 0.44 + R() * 0.1 });
      p.line((c) => c.rect(x, y, w, h), 5 * u, { h: 0.15, c: '#1d1f23', r: 0.7, m: 0.5 });
      p.line((c) => c.rect(x + 5 * u, y + 5 * u, w - 10 * u, h - 10 * u), 1.5 * u, { h: 0.72, c: '#b5b9bf', r: 0.3, a: 0.5 });
    }
  for (let k = 0; k < 24; k++) p.blob('R', R() * S, R() * S, (40 + R() * 140) * u, R() < 0.5 ? 0.34 : 0.62, 0.2);
  p.scratches(R, 50, 10 * u, 80 * u, { r: 0.7, a: 0.3 }, 0.7);
  p.noise({ c: 0.025, r: 0.06, h: 0.015 }, noiseField(S, seed, 8, 5));
  return p.build({ normal: 1.8 });
}

// Catwalk grating with real holes (alpha) so lights cast slotted shadows.
function grate(S, seed = 29) {
  const p = createPainter(S),
    u = S / 512;
  p.base('#585c62', 0.7, 0.42, 0.9);
  const a = makeCanvas(S, S);
  const ax = a.getContext('2d');
  ax.fillStyle = '#fff';
  ax.fillRect(0, 0, S, S);
  ax.fillStyle = '#000';
  const st = S / 8;
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 4; x++) {
      const px = x * st * 2 + (y % 2) * st + st * 0.18,
        py = y * st + st * 0.22,
        w = st * 1.64,
        h = st * 0.56;
      ax.beginPath();
      ax.roundRect(px, py, w, h, h / 2);
      ax.fill();
      ax.beginPath();
      ax.roundRect(px - S, py, w, h, h / 2);
      ax.fill();
      p.line((c) => c.roundRect(px, py, w, h, h / 2), 3 * u, { h: 0.9, c: '#888d93', r: 0.25 });
    }
  p.noise({ c: 0.04, r: 0.1 }, noiseField(S, seed, 8, 4));
  return p.build({ normal: 2, cut: a });
}

// Yellow/black hazard chevrons with chipped paint; 1 m tile.
function hazard(S, seed = 31) {
  const p = createPainter(S),
    R = seeded(seed),
    u = S / 512;
  p.base('#d8a316', 0.6, 0.5, 0.05);
  for (let k = -4; k < 8; k++)
    p.fill(
      (c) => {
        const x = (k * S) / 4;
        c.moveTo(x, 0);
        c.lineTo(x + S / 8, 0);
        c.lineTo(x + S / 8 + S, S);
        c.lineTo(x + S, S);
        c.closePath();
      },
      { c: '#15161a', r: 0.58 },
    );
  for (let k = 0; k < 150; k++) {
    const x = R() * S,
      y = R() * S,
      r = (2 + R() * R() * 14) * u;
    p.fill((c) => c.ellipse(x, y, r, r * 0.6, R() * 3, 0, TAU), { c: '#74787d', m: 0.95, r: 0.36, h: 0.52 });
  }
  p.scratches(R, 90, 10 * u, 90 * u, { c: '#3a3a3a', a: 0.4, r: 0.7 });
  p.noise({ c: 0.05, r: 0.1, h: 0.03 }, noiseField(S, seed, 8, 5));
  return p.build({ normal: 1.5 });
}

// One cargo-crate face per tile (neutral, tinted via material.color).
function crate(S, seed = 37) {
  const p = createPainter(S),
    R = seeded(seed),
    u = S / 512;
  p.base('#d9d9d9', 0.5, 0.5, 0.1);
  const b = 44 * u;
  for (let x = b + 12 * u; x < S - b - 20 * u; x += 34 * u) {
    p.rect(x, b, 17 * u, S - 2 * b, { h: 0.66, c: '#e6e6e6', r: 0.42 });
    p.rect(x + 17 * u, b, 4 * u, S - 2 * b, { h: 0.34, c: '#9a9a9a' });
  }
  p.line((c) => c.rect(b / 2, b / 2, S - b, S - b), b, { h: 0.82, c: '#bdbdbd', r: 0.38, m: 0.5 });
  p.line((c) => c.rect(b, b, S - 2 * b, S - 2 * b), 4 * u, { h: 0.25, c: '#3a3a3a', r: 0.8 });
  p.line((c) => c.rect(1, 1, S - 2, S - 2), 5 * u, { h: 0.3, c: '#555' });
  for (const [cx, cy] of [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ]) {
    const x = cx * (S - 86 * u),
      y = cy * (S - 86 * u);
    p.rect(x, y, 86 * u, 86 * u, { h: 0.95, c: '#8f9399', m: 0.95, r: 0.3 });
    p.circle(x + 43 * u, y + 43 * u, 12 * u, { h: 0.7, c: '#5d6166', r: 0.4 });
  }
  p.rect(S * 0.3, S * 0.4, S * 0.4, S * 0.2, { c: '#f3f3f3', h: 0.6, r: 0.6, m: 0 });
  for (let k = 0; k < 5; k++) p.rect(S * 0.33, S * (0.43 + k * 0.03), S * (0.12 + R() * 0.2), S * 0.012, { c: '#333' });
  for (let k = 0; k < 90; k++) {
    const x = R() * S,
      y = R() * S,
      r = (2 + R() * R() * 12) * u;
    p.fill((c) => c.ellipse(x, y, r, r * 0.5, R() * 3, 0, TAU), { c: '#74787d', m: 0.95, r: 0.34 });
  }
  for (let k = 0; k < 14; k++) p.blob('C', R() * S, R() * S, (30 + R() * 80) * u, '#5b544c', 0.2);
  p.scratches(R, 80, 10 * u, 120 * u, { c: '#777', a: 0.35, r: 0.7 });
  p.noise({ c: 0.04, r: 0.1, h: 0.03 }, noiseField(S, seed, 8, 5));
  return p.build({ normal: 2.4 });
}

// Fine smudge/micro-roughness map shared by glossy props.
function micro(S, seed = 41) {
  const p = createPainter(S),
    R = seeded(seed),
    u = S / 512;
  p.base('#ffffff', 0.5, 0.5, 1);
  for (let k = 0; k < 60; k++) p.blob('R', R() * S, R() * S, (20 + R() * 90) * u, R() < 0.5 ? 0.2 : 0.8, 0.35);
  p.scratches(R, 200, 10 * u, 120 * u, { r: 0.85, a: 0.25 }, 0.6);
  p.noise({ r: 0.12, h: 0.02 }, noiseField(S, seed, 8, 6));
  return p.build({ normal: 0.6 });
}

// Woven speaker cloth / acoustic fabric.
function fabric(S, seed = 43) {
  const p = createPainter(S);
  p.base('#1b1c1f', 0.5, 0.9, 0);
  const st = S / 96;
  for (let y = 0; y < 96; y++) for (let x = 0; x < 96; x++) if ((x + y) % 2 === 0) p.rect(x * st, y * st, st * 0.9, st * 0.9, { h: 0.75, c: '#26282c' });
  p.noise({ c: 0.02, h: 0.05 }, noiseField(S, seed, 16, 4));
  return p.build({ normal: 2.2 });
}

// Exterior hull plating: pale ceramic panels, access hatches, scorch streaks; 6 m tile.
function plating(S, seed = 51) {
  const p = createPainter(S),
    R = seeded(seed),
    u = S / 1024;
  p.base('#b9bcc0', 0.6, 0.5, 0.3);
  const cut = (x, y, w, h, d) => {
    if (d > 3 || (d > 0 && R() < 0.22) || w < S / 9 || h < S / 9) {
      const t = 176 + R() * 30,
        dark = R() < 0.05;
      p.rect(x, y, w, h, {
        c: dark ? `rgb(${(t * 0.74) | 0},${(t * 0.75) | 0},${(t * 0.78) | 0})` : `rgb(${t | 0},${(t * 1.01) | 0},${(t * 1.03) | 0})`,
        r: 0.52 + R() * 0.2,
        m: dark ? 0.7 : 0.15 + R() * 0.25,
        h: 0.56 + R() * 0.1,
      });
      p.line((c) => c.rect(x, y, w, h), 5 * u, { h: 0.12, c: '#1a1b1e', r: 0.8, m: 0.5 });
      p.line((c) => c.rect(x + 5 * u, y + 5 * u, w - 10 * u, h - 10 * u), 1.4 * u, { h: 0.78, c: '#e2e4e6', r: 0.3, a: 0.5 });
      if (R() < 0.3 && w > 90 * u && h > 60 * u) {
        const m = 16 * u;
        p.rect(x + m, y + m, Math.min(w - 2 * m, 70 * u), Math.min(h - 2 * m, 40 * u), { h: 0.4, c: '#3b3e43', r: 0.6, m: 0.7 });
      }
      if (R() < 0.5)
        for (const [bx, by] of [
          [10, 10],
          [w / u - 10, 10],
          [10, h / u - 10],
          [w / u - 10, h / u - 10],
        ])
          p.circle(x + bx * u, y + by * u, 2.6 * u, { h: 0.85, c: '#8d9197', m: 0.95, r: 0.25 });
      return;
    }
    if (w > h ? R() < 0.8 : R() < 0.2) {
      const k = 0.3 + R() * 0.4;
      cut(x, y, w * k, h, d + 1);
      cut(x + w * k, y, w * (1 - k), h, d + 1);
    } else {
      const k = 0.3 + R() * 0.4;
      cut(x, y, w, h * k, d + 1);
      cut(x, y + h * k, w, h * (1 - k), d + 1);
    }
  };
  cut(0, 0, S / 2, S / 2, 0);
  cut(S / 2, 0, S / 2, S / 2, 0);
  cut(0, S / 2, S / 2, S / 2, 0);
  cut(S / 2, S / 2, S / 2, S / 2, 0);
  for (let k = 0; k < 14; k++) {
    const x = R() * S,
      y = R() * S;
    p.fill((c) => c.rect(x, y, (5 + R() * 12) * u, (80 + R() * 240) * u), { c: '#3d3a36', a: 0.14 });
  }
  for (let k = 0; k < 30; k++) p.blob('R', R() * S, R() * S, (40 + R() * 120) * u, R() < 0.5 ? 0.3 : 0.7, 0.3);
  p.noise({ c: 0.04, r: 0.08, h: 0.02 }, noiseField(S, seed, 8, 6));
  return p.build({ normal: 2.6 });
}

// Photovoltaic cells: deep blue wafers with silver bus bars; 2 m tile.
function solar(S, seed = 53) {
  const p = createPainter(S),
    R = seeded(seed),
    n = 8,
    cs = S / n,
    u = S / 512;
  p.base('#b8bcc2', 0.5, 0.3, 0.9);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const t = R();
      p.fill((c) => c.roundRect(i * cs + 2 * u, j * cs + 2 * u, cs - 4 * u, cs - 4 * u, 5 * u), {
        c: `rgb(${(8 + t * 8) | 0},${(16 + t * 14) | 0},${(52 + t * 30) | 0})`,
        h: 0.4,
        r: 0.14 + t * 0.08,
        m: 0.55,
      });
      for (const k of [0.33, 0.66]) p.rect(i * cs + 2 * u, j * cs + cs * k, cs - 4 * u, 1.2 * u, { c: '#9aa3ad', r: 0.3, m: 0.9 });
    }
  p.noise({ c: 0.012, r: 0.03 }, noiseField(S, seed, 8, 4));
  return p.build({ normal: 1.2 });
}

// Crinkled gold thermal foil.
function foil(S, seed = 57) {
  const p = createPainter(S),
    R = seeded(seed);
  p.base('#e0a94a', 0.5, 0.3, 1);
  for (let k = 0; k < 420; k++) {
    const x = R() * S,
      y = R() * S,
      r = 6 + R() * 30,
      v = R();
    p.fill(
      (c) => {
        c.moveTo(x, y);
        c.lineTo(x + r, y + (R() - 0.5) * r);
        c.lineTo(x + (R() - 0.5) * r, y + r);
        c.closePath();
      },
      { h: 0.25 + v * 0.55, r: 0.18 + v * 0.25, a: 0.7 },
    );
  }
  p.noise({ h: 0.1, r: 0.06 }, noiseField(S, seed, 16, 4));
  return p.build({ normal: 3.4 });
}

// (size: the tile’s side as a share of the level’s `tex`; 'deck' the level’s own deck size; a number of texels where it is fixed)
const row = (paint, tile, size = 1) => Object.freeze({ paint, tile, size });
export const STRUCTURE = Object.freeze({
  deck: row(deck, 4, 'deck'),
  wall: row(wall, 4),
  hull: row(hull, 2, 0.5),
  brushed: row(brushed, 1, 0.5),
  paint: row(paint, 2, 0.5),
  gloss: row(gloss, 2),
  panel: row(panel, 2),
  grate: row(grate, 1, 0.5),
  hazard: row(hazard, 1, 0.5),
  crate: row(crate, 0, 0.5),
  micro: row(micro, 1, 0.5),
  fabric: row(fabric, 0.5, 256),
  plating: row(plating, 9),
  solar: row(solar, 2, 0.5),
  foil: row(foil, 1.5, 0.5),
});
