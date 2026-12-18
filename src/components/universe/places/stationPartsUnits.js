// The parts a structure built in units of its own still wears: the lattice's things (things/built.js,
// things/kitProps.js) and the wreck field's ships (places/shipWrecks.js), whose parts are laid in their own
// units, not in metres. They are stationParts.js's as they stood before a generated station was planned in
// metres ([the decision](docs/decisions/2026-12-17-a-generated-station-is-planned-in-metres.md)), kept as
// they were so nothing those structures draw changes; a station's hull (hull.metric) wears the true ones.
// They go when their own lane makes them true. Pure, as the hull's builder is.

import { LIGHT, PAINT, lin, times } from './stationPaint';

const TAU = Math.PI * 2;

// A band of windows on a face x by y looking down +z: rows of panes between mullions under a dark
// lintel, most lit, each its own warmth and none quite as bright as the next; a run of them dark.
export function windows(h, w, hgt, { cols = 8, rows = 1, lit = 0.62, light = LIGHT.window, proud = 0.1 } = {}) {
  const [cw, ch] = [w / cols, hgt / rows];
  const mull = Math.min(0.34, Math.min(cw, ch) * 0.34);
  h.box('dark', [w + 0.3, hgt + 0.3, proud], { bevel: 0.03, color: PAINT.dark });
  let dark = 0;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      // (dark panes come in runs, as rooms do)
      if (dark > 0) dark--;
      else if (h.rand() > lit) dark = 1 + Math.floor(h.rand() * 3);
      const on = dark === 0;
      const k = 0.18 + h.rand() * h.rand() * 0.82;
      const tone = h.rand() < 0.2 ? LIGHT.cool : light;
      h.at([-w / 2 + cw * (i + 0.5), -hgt / 2 + ch * (j + 0.5), proud / 2 + 0.012], null, (g) => {
        // (a lit pane is a room seen into, drawn behind the glass: materials.js's RoomMaterial; a dark one, glass)
        if (on) g.pane('room', cw - mull, ch - mull, { color: times(tone, k * 0.7) });
        else g.box('pane', [cw - mull, ch - mull, 0.02], { bevel: 0, color: [0.02, 0.025, 0.03] });
      });
    }
  // a sill proud of the band, to catch the star
  h.fine((f) => f.at([0, -hgt / 2 - 0.16, proud / 2 + 0.06], null, (q) => q.box('worn', [w + 0.5, 0.14, 0.24], { bevel: 0.04, color: PAINT.steel })));
}

// A hab block: a chamfered body, raised plates on its four sides and its roof, a recessed dark
// belt round its middle with a band of windows in it, and an accent stripe.
export function habBlock(h, [w, hgt, d], { paint = PAINT.white, accent = PAINT.teal, windowsOn = ['+x', '-x', '+z', '-z'], light = LIGHT.window, plate = 3.2, belt = 0.3 } = {}) {
  const bev = Math.min(w, hgt, d) * 0.06;
  h.box('plating', [w, hgt, d], { bevel: bev, color: times(paint, 0.4) });
  const side = (name, pos, rot, fw, fh) =>
    h.at(pos, rot, (q) => {
      const beltH = fh * belt;
      const upper = (fh - beltH) / 2 - bev;
      // (the plates above and under the belt, the belt itself set back between them)
      q.at([0, beltH / 2 + upper / 2, 0], null, (p) => p.plates('plating', fw - bev * 2.4, upper, { min: plate, color: paint, lift: 0.3, thick: 0.14, gap: 0.2, tone: 0.09 }));
      q.at([0, -beltH / 2 - upper / 2, 0], null, (p) => p.plates('plating', fw - bev * 2.4, upper, { min: plate, color: paint, lift: 0.3, thick: 0.14, gap: 0.2, tone: 0.09 }));
      q.at([0, 0, 0.04], null, (p) => p.box('dark', [fw - bev * 2.4, beltH - 0.2, 0.08], { bevel: 0.02, color: PAINT.graphite }));
      q.at([0, beltH / 2 + 0.25, 0.2], null, (p) => p.box('plating', [fw - bev * 2.4, 0.4, 0.14], { bevel: 0.04, color: accent }));
      if (windowsOn.includes(name)) q.at([0, 0, 0.1], null, (p) => windows(p, fw - bev * 5, beltH * 0.6, { cols: Math.max(4, Math.round(fw / 0.95)), rows: Math.max(2, Math.round((beltH * 0.6) / 0.62)), light }));
    });
  side('+z', [0, 0, d / 2], null, w, hgt);
  side('-z', [0, 0, -d / 2], [0, Math.PI, 0], w, hgt);
  side('+x', [w / 2, 0, 0], [0, Math.PI / 2, 0], d, hgt);
  side('-x', [-w / 2, 0, 0], [0, -Math.PI / 2, 0], d, hgt);
  // the roof's plates, and what stands on it
  h.fine((f) => f.at([0, hgt / 2 + 0.3, 0], null, (q) => roofClutter(q, w - bev * 4, d - bev * 4)));
  h.at([0, hgt / 2, 0], [-Math.PI / 2, 0, 0], (p) => p.plates('plating', w - bev * 2.4, d - bev * 2.4, { min: plate * 1.3, color: times(paint, 0.94), lift: 0.34, thick: 0.14, gap: 0.2, tone: 0.08 }));
}

// What stands on a roof w by d (about the frame's origin, up +y): vent boxes with louvred tops, a run of
// pipe on stands, a whip aerial or two, a rail round the edge.
export function roofClutter(h, w, d) {
  const n = Math.max(2, Math.round((w * d) / 90));
  for (let i = 0; i < n; i++) {
    const [x, z] = [(h.rand() - 0.5) * (w - 4), (h.rand() - 0.5) * (d - 4)];
    const [bw, bh, bd] = [1.6 + h.rand() * 2.2, 0.7 + h.rand() * 0.9, 1.4 + h.rand() * 1.8];
    h.at([x, bh / 2, z], [0, h.rand() < 0.5 ? 0 : Math.PI / 2, 0], (q) => {
      q.box('worn', [bw, bh, bd], { bevel: 0.1, color: PAINT.steel });
      for (let k = 0; k < 4; k++) q.at([0, bh / 2 + 0.03, -bd / 2 + (bd * (k + 0.5)) / 4], null, (m) => m.box('dark', [bw * 0.8, 0.06, bd * 0.12], { bevel: 0.02, color: PAINT.dark }));
    });
  }
  // a pipe run along one edge, on stands
  const z = d / 2 - 1;
  h.beam('worn', [-w / 2 + 1, 0.5, z], [w / 2 - 1, 0.5, z], 0.22, { seg: 10, color: PAINT.bone });
  for (let x = -w / 2 + 2; x < w / 2 - 1; x += 4) h.at([x, 0.2, z], null, (q) => q.box('dark', [0.3, 0.5, 0.6], { bevel: 0.05, color: PAINT.graphite }));
  // a rail round the edge: posts and two bars
  for (const s of [-1, 1]) {
    for (const y of [0.5, 0.95]) {
      h.beam('dark', [-w / 2, y, (s * d) / 2], [w / 2, y, (s * d) / 2], 0.045, { seg: 5, color: PAINT.steel });
      h.beam('dark', [(s * w) / 2, y, -d / 2], [(s * w) / 2, y, d / 2], 0.045, { seg: 5, color: PAINT.steel });
    }
    for (let x = -w / 2; x <= w / 2 + 0.01; x += w / Math.max(2, Math.round(w / 3))) h.beam('dark', [x, 0, (s * d) / 2], [x, 0.95, (s * d) / 2], 0.05, { seg: 5, color: PAINT.steel });
    for (let zz = -d / 2; zz <= d / 2 + 0.01; zz += d / Math.max(2, Math.round(d / 3))) h.beam('dark', [(s * w) / 2, 0, zz], [(s * w) / 2, 0.95, zz], 0.05, { seg: 5, color: PAINT.steel });
  }
  for (let i = 0; i < 2; i++) h.beam('dark', [(h.rand() - 0.5) * w * 0.8, 0, (h.rand() - 0.5) * d * 0.8], [(h.rand() - 0.5) * w * 0.8, 3 + h.rand() * 3, (h.rand() - 0.5) * d * 0.8], 0.04, { seg: 5, color: PAINT.steel });
}

// A mast up +y: a lattice of four legs and cross-braces, a strobe at its head.
export function mast(h, height, { r = 0.5, light = LIGHT.red } = {}) {
  const leg = r * 0.16;
  for (const [x, z] of [
    [-r, -r],
    [r, -r],
    [r, r],
    [-r, r],
  ])
    h.beam('dark', [x, 0, z], [x * 0.35, height, z * 0.35], leg, { seg: 6, color: PAINT.steel });
  h.fine((f) => {
    const n = Math.round(height / (r * 2.4));
    for (let i = 0; i < n; i++) {
      const [y0, y1] = [(height * i) / n, (height * (i + 1)) / n];
      const k = (y) => r * (1 - 0.65 * (y / height));
      f.beam('dark', [-k(y0), y0, -k(y0)], [k(y1), y1, -k(y1)], leg * 0.6, { seg: 5, color: PAINT.steel });
      f.beam('dark', [k(y0), y0, k(y0)], [-k(y1), y1, k(y1)], leg * 0.6, { seg: 5, color: PAINT.steel });
      f.beam('dark', [-k(y0), y0, k(y0)], [-k(y1), y1, -k(y1)], leg * 0.6, { seg: 5, color: PAINT.steel });
      f.beam('dark', [k(y0), y0, -k(y0)], [k(y1), y1, k(y1)], leg * 0.6, { seg: 5, color: PAINT.steel });
    }
  });
  h.at([0, height + r * 0.3, 0], null, (q) => q.box('blink', [r * 0.5, r * 0.5, r * 0.5], { bevel: r * 0.1, color: light }));
}

// A running light: a small housing and its lamp, which blinks.
export function navLight(h, light = LIGHT.red, r = 0.35) {
  h.box('dark', [r * 1.6, r * 0.8, r * 1.6], { bevel: r * 0.15, color: PAINT.dark });
  h.at([0, r * 0.7, 0], null, (q) => q.box('blink', [r, r, r], { bevel: r * 0.2, color: light }));
}

// An open truss along x: four chords and a zig-zag of braces on each face.
export function truss(h, len, r = 1.2, { color = PAINT.steel, chord = 0.14 } = {}) {
  const c = [
    [-r, -r],
    [r, -r],
    [r, r],
    [-r, r],
  ];
  for (const [y, z] of c) h.beam('dark', [-len / 2, y, z], [len / 2, y, z], chord, { seg: 6, color });
  const n = Math.max(2, Math.round(len / (r * 2)));
  for (let i = 0; i < n; i++) {
    const [x0, x1] = [-len / 2 + (len * i) / n, -len / 2 + (len * (i + 1)) / n];
    for (let k = 0; k < 4; k++) {
      const [a, b] = [c[k], c[(k + 1) % 4]];
      const flip = (i + k) % 2;
      h.beam('dark', [x0, ...(flip ? a : b)], [x1, ...(flip ? b : a)], chord * 0.6, { seg: 5, color });
      h.fine((f) => f.beam('dark', [x0, ...a], [x0, ...b], chord * 0.6, { seg: 5, color }));
    }
  }
}

// Curved plates round a drum of radius r, between y0 and y1: `cols` round by `rows` up, each raised a
// little by its own amount, a gap between them, so the drum under them shows as seams; `skip` the share
// of them missing one by one, and `holes` how many patches of them are torn away together (a wreck's: the
// plates round a hole are scorched), in `slot`'s material.
export function drumPlates(h, r, y0, y1, { cols = 12, rows = 2, color = PAINT.white, gap = 0.16, tone = 0.08, arc = TAU, start = 0, skip = 0, holes = 0, slot = 'plating' } = {}) {
  const [da, dy] = [arc / cols, (y1 - y0) / rows];
  const g = gap / r;
  // (each hole: where it is among the plates, and how many plates wide)
  const torn = Array.from({ length: holes }, () => [h.rand() * cols, h.rand() * rows, 1.1 + h.rand() * 1.3]);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const lone = skip && h.rand() < skip; // (a plate gone by itself)
      // (a course of plates is laid half a plate round from the one under it, as plating is)
      const a0 = start + da * (i + (j % 2) * 0.5);
      const t = 0.1 + h.rand() * 0.22;
      let k = 1 - tone + h.rand() * tone * 2;
      // (how far it is from the nearest hole, in holes' widths: inside one it is gone, by one it is scorched)
      let near = Infinity;
      for (const [ci, cj, w] of torn) near = Math.min(near, Math.hypot(i + (j % 2) * 0.5 - ci, (j - cj) * 2) / w);
      if (lone || near < 1) continue;
      if (near < 1.7) k *= 0.35 + ((near - 1) / 0.7) * 0.65;
      const [ya, yb] = [y0 + dy * j + gap / 2, y0 + dy * (j + 1) - gap / 2];
      const c = Math.min(0.08, t * 0.5);
      // (a light cut's plate is its face alone, without its chamfered edges)
      const lean = h.detail < 0.5;
      h.lathe(
        slot,
        lean
          ? [
              [r + t, ya],
              [r + t, yb],
            ]
          : [
              [r, ya],
              [r + t, ya + c],
              [r + t, yb - c],
              [r, yb],
            ],
        { seg: Math.max(2, Math.round((48 * da) / TAU)), arc: da - g, start: a0 + g / 2, color: [color[0] * k, color[1] * k, color[2] * k] },
      );
    }
}

// A round hab along y: a dark drum under curved plates, a rib ring at each end and between its
// courses, a recessed belt of windows round its middle, an accent band.
export function drum(h, r, len, { paint = PAINT.white, accent = PAINT.teal, light = LIGHT.window, belt = 0.22, cols = Math.max(8, Math.round((TAU * r) / 4)), caps = true, window = true } = {}) {
  const y = len / 2;
  h.cyl('plating', r, len, { seg: 40, color: times(paint, 0.4), bevel: Math.min(0.5, r * 0.08), open: !caps });
  const b = (len * belt) / 2;
  drumPlates(h, r, -y + 0.5, -b, { cols, rows: Math.max(1, Math.round((y - b) / 4)), color: paint });
  drumPlates(h, r, b, y - 0.5, { cols, rows: Math.max(1, Math.round((y - b) / 4)), color: paint });
  h.cyl('dark', r + 0.03, b * 2 - 0.2, { seg: 40, color: PAINT.graphite, open: true, bevel: 0 });
  if (window) windowRing(h, r + 0.05, 0, { n: Math.max(10, Math.round((TAU * r) / 1.05)), rows: b * 2 > 2.2 ? 2 : 1, hgt: Math.min(0.7, b * 0.7), light });
  for (const yy of [-y + 0.3, -b - 0.2, b + 0.2, y - 0.3]) h.at([0, yy, 0], null, (q) => q.ring('worn', r + 0.25, 0.5, 0.4, { seg: 40, color: PAINT.steel }));
  h.at([0, b + 0.65, 0], null, (q) => q.ring('plating', r + 0.34, 0.2, 0.36, { seg: 40, color: accent }));
}

// A solar wing out along +x: a boom, and dark blue panels in a frame either side of it.
export function solarWing(h, len, w, { panels = Math.max(2, Math.round(len / 5)) } = {}) {
  const cell = lin(0x0c1a3a);
  h.beam('worn', [0, 0, 0], [len, 0, 0], 0.2, { square: true, color: PAINT.steel });
  const pl = (len - 1) / panels;
  for (let i = 0; i < panels; i++)
    for (const s of [-1, 1])
      h.at([1 + pl * (i + 0.5), 0, s * (w / 4 + 0.25)], null, (q) => {
        q.box('pane', [pl - 0.25, 0.08, w / 2 - 0.2], { bevel: 0.02, color: cell });
        q.fine((f) => {
          for (let k = 1; k < 4; k++) f.at([-pl / 2 + (pl * k) / 4, 0.05, 0], null, (m) => m.box('worn', [0.05, 0.03, w / 2 - 0.2], { bevel: 0, color: PAINT.steel }));
          f.at([0, 0.05, 0], null, (m) => m.box('worn', [pl - 0.25, 0.03, 0.05], { bevel: 0, color: PAINT.steel }));
        });
      });
}

// A gun turret up +y: a low drum, a faceted house on it, two barrels along +z, a red lamp.
export function turret(h, r, { color = PAINT.steel } = {}) {
  h.cyl('worn', r, r * 0.5, { seg: 18, color, bevel: r * 0.08 });
  h.at([0, r * 0.55, 0], null, (q) => q.box('plating', [r * 1.5, r * 0.7, r * 1.7], { bevel: r * 0.22, color: PAINT.graphite }));
  for (const s of [-1, 1]) {
    h.beam('dark', [s * r * 0.32, r * 0.6, r * 0.6], [s * r * 0.32, r * 0.6, r * 2.6], r * 0.11, { seg: 8, color: PAINT.dark });
    h.at([s * r * 0.32, r * 0.6, r * 2.6], [Math.PI / 2, 0, 0], (q) => q.cyl('dark', r * 0.16, r * 0.3, { seg: 8, color: PAINT.graphite }));
  }
  h.at([0, r * 0.98, -r * 0.5], null, (q) => q.box('blink', [r * 0.16, r * 0.12, r * 0.16], { bevel: 0.02, color: LIGHT.red }));
}

// Windows round a drum at height y: `n` panes on its skin, in runs of lit and dark, as windows() lays them.
export function windowRing(h, r, y, { n = 24, hgt = 0.7, lit = 0.6, light = LIGHT.window, rows = 1 } = {}) {
  const w = (TAU * r) / n;
  let dark = 0;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < n; i++) {
      if (dark > 0) dark--;
      else if (h.rand() > lit) dark = 1 + Math.floor(h.rand() * 3);
      const a = (i / n) * TAU;
      const k = 0.18 + h.rand() * h.rand() * 0.82;
      const tone = h.rand() < 0.2 ? LIGHT.cool : light;
      if (h.detail < 0.6 && i % 2) continue; // (every other pane on the lightest cuts, the same ones lit)
      const yy = y + (j - (rows - 1) / 2) * (hgt + 0.25);
      h.at([Math.sin(a) * (r + 0.03), yy, Math.cos(a) * (r + 0.03)], [0, a, 0], (q) =>
        dark === 0 ? q.at([0, 0, 0.02], null, (g) => g.pane('room', w * 0.62, hgt, { color: times(tone, k * 0.9) })) : q.box('pane', [w * 0.62, hgt, 0.04], { bevel: 0, color: [0.02, 0.025, 0.03] }),
      );
    }
}
