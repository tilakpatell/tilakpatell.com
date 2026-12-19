// What a generated station is put together from: its parts, each built
// hard-surfaced from lib/three/hull's shapes. A plan places them in its own
// units (stationPlans.js's PLAN_UNIT metres each); a part's own small sizes
// (a lamp, a rail, a plate's lift, a container, a chord) are true, in metres,
// read from stationKitSizes.js's PART through the frame's scale, so they
// never grow with the station. Pure, as the hull's builder is.
//
// The slots (a mesh and a material each, stationLook.js's):
//   plating  the hull's skin: panels, painted by each part's own colour
//   worn     scratched plate: decks, trim, struts
//   rust     plate run with rust: the weathered stations
//   dark     dark steel: trusses, machinery, housings
//   bay      the inside of the hangar, each corner coloured by its strips' light (baked)
//   pane     a window's dark glass
//   room     a lit window: a room seen through its glass (lib/three/hull/materials.js's RoomMaterial)
//   glow     what gives light and never blinks: windows, strips, floods (a colour over 1)
//   blink    the running lights (stationLook.js turns them on and off)
//
// PAINT: the families' colours (linear), a part's own paint over its material
// habBlock(h, [w, hgt, d], opts)   a hab: a chamfered block under raised plates, a dark belt, lit windows
// bay(h, { w, hgt, depth, glow })  a hangar: its frame, its inside lit by its own strips, its mouth
//     → { at, face, r } in the hull's space
// bayHousing(h, { w, hgt, depth, wall, paint })  a bay in its own shell of four slabs and a back, plated outside
//     → its mouth, as bay's
// drum(h, r, len, opts)           a round hab along y: plated in curved panels, ribbed, a band of windows
// ringHab(h, R, w, hgt, opts)      a wheel about y: a plated band, windows round its rim, spokes to a hub
// greenhouse, furnace, solarWing, turret, spire, pod, hulk: an archetype's own parts
// strut, mast, dish, tank, cargoRack, flood, navLight, truss, pipe, radiator, approach: the smaller things

import { PART, metre } from './stationKitSizes';
import { LIGHT, PAINT, lin, times } from './stationPaint';
import * as units from './stationPartsUnits';

export { LIGHT, PAINT };

// (a hull section's own tone, up or down of its paint: more than this reads as a chequer far off, docs/assets/space-hull.md)
const SECTION_TONE = 0.08;

// A lamp's light, kept with the hull that has it (hull.lamps, a station's: stationPlans.js), at the frame's
// origin: its radius in metres and its colour, and whether it blinks. stationMeshes.js draws each as the point
// of light lib/space/apparent.js says it makes at its distance (its glare), on top of its box.
export function glint(h, size, color, blink = false) {
  if (h.lamps) h.lamps.push({ at: h.point([0, 0, 0]), r: (size / 2) * h.scale, color: [color[0], color[1], color[2]], blink });
}

// A band of windows on a face w by hgt looking down +z: its rows a storey apart and its panes PART.windowBand's,
// drawn as one quad of cells (`rows`, materials.js's RoomMaterial with cells: rows, not geometry), lit in runs, on a
// dark ground under a sill. (cols, rows, lit: the old pane's; the cells are the part's, however big the face.)
function trueWindows(h, w, hgt, { light = LIGHT.window, proud = 0.12 * metre(h) } = {}) {
  const m = metre(h);
  const [cw, ch] = PART.windowBand.cell.map((v) => v * m);
  const across = Math.max(1, Math.round(w / cw));
  const up = Math.max(1, Math.round(hgt / ch));
  h.box('dark', [w + 0.3 * m, hgt + 0.3 * m, proud], { bevel: 0.03 * m, color: PAINT.dark });
  h.at([0, 0, proud / 2 + 0.012 * m], null, (g) => g.band('rows', w, hgt, { cell: [w / across, hgt / up], at: [Math.floor(h.rand() * 997), Math.floor(h.rand() * 997)], color: times(light, 0.7) }));
  // a sill proud of the band, to catch the star
  h.fine((f) => f.at([0, -hgt / 2 - 0.16 * m, proud / 2 + 0.06 * m], null, (q) => q.box('worn', [w + 0.5 * m, 0.14 * m, 0.2 * m], { bevel: 0.04 * m, color: PAINT.steel })));
}

// A hab block: a chamfered body, raised plates on its four sides and its roof, a recessed dark
// belt round its middle with a band of windows in it, and an accent stripe.
function trueHabBlock(h, [w, hgt, d], { paint = PAINT.white, accent = PAINT.teal, windowsOn = ['+x', '-x', '+z', '-z'], light = LIGHT.window, belt = 0.3 } = {}) {
  const m = metre(h);
  const bev = Math.min(w * 0.06, hgt * 0.06, d * 0.06, PART.edge.box[0] * m);
  // (its plates: hull sections of PART.section and up, near flush, a true seam between them)
  const sec = PART.section;
  const plate = { min: sec.box[0] * m, lift: (sec.lift[1] - sec.lift[0]) * m, thick: sec.lift[0] * m, gap: sec.seam * m };
  h.box('plating', [w, hgt, d], { bevel: bev, color: times(paint, 0.4) });
  const side = (name, pos, rot, fw, fh) =>
    h.at(pos, rot, (q) => {
      const beltH = fh * belt;
      const upper = (fh - beltH) / 2 - bev;
      // (the plates above and under the belt, the belt itself set back between them)
      q.at([0, beltH / 2 + upper / 2, 0], null, (p) => p.plates('plating', fw - bev * 2.4, upper, { ...plate, color: paint, tone: SECTION_TONE }));
      q.at([0, -beltH / 2 - upper / 2, 0], null, (p) => p.plates('plating', fw - bev * 2.4, upper, { ...plate, color: paint, tone: SECTION_TONE }));
      q.at([0, 0, 0.04 * m], null, (p) => p.box('dark', [fw - bev * 2.4, beltH - 0.2 * m, 0.08 * m], { bevel: 0.02 * m, color: PAINT.graphite }));
      q.at([0, beltH / 2 + 0.6 * m, 0.15 * m], null, (p) => p.box('plating', [fw - bev * 2.4, 1 * m, 0.2 * m], { bevel: 0.04 * m, color: accent }));
      if (windowsOn.includes(name)) q.at([0, 0, 0.05 * m], null, (p) => trueWindows(p, fw - bev * 5, beltH * 0.6, { cols: Math.max(4, Math.round(fw / 0.95)), rows: Math.max(2, Math.round((beltH * 0.6) / 0.62)), light }));
    });
  side('+z', [0, 0, d / 2], null, w, hgt);
  side('-z', [0, 0, -d / 2], [0, Math.PI, 0], w, hgt);
  side('+x', [w / 2, 0, 0], [0, Math.PI / 2, 0], d, hgt);
  side('-x', [-w / 2, 0, 0], [0, -Math.PI / 2, 0], d, hgt);
  // the roof's plates, and what stands on it
  h.fine((f) => f.at([0, hgt / 2 + 0.3 * m, 0], null, (q) => trueRoofClutter(q, w - bev * 4, d - bev * 4)));
  h.at([0, hgt / 2, 0], [-Math.PI / 2, 0, 0], (p) => p.plates('plating', w - bev * 2.4, d - bev * 2.4, { ...plate, min: plate.min * 1.3, color: times(paint, 0.94), tone: SECTION_TONE }));
}

// What stands on a roof w by d (about the frame's origin, up +y): vent boxes with louvred tops, a run of
// pipe on stands, a whip aerial or two, a rail round the edge.
function trueRoofClutter(h, w, d) {
  const m = metre(h);
  // (true vents, one to about 1,500 m² of roof, a dozen at the most: a roof this size is mostly plate)
  const n = Math.max(2, Math.min(12, Math.round((w * d) / (m * m) / 1500)));
  for (let i = 0; i < n; i++) {
    const [x, z] = [(h.rand() - 0.5) * (w - 8 * m), (h.rand() - 0.5) * (d - 8 * m)];
    const [bw, bh, bd] = [(1.6 + h.rand() * 2.2) * m, (0.7 + h.rand() * 0.9) * m, (1.4 + h.rand() * 1.8) * m];
    h.at([x, bh / 2, z], [0, h.rand() < 0.5 ? 0 : Math.PI / 2, 0], (q) => {
      q.box('worn', [bw, bh, bd], { bevel: 0.1 * m, color: PAINT.steel });
      for (let k = 0; k < 4; k++) q.at([0, bh / 2 + 0.03 * m, -bd / 2 + (bd * (k + 0.5)) / 4], null, (g) => g.box('dark', [bw * 0.8, 0.06 * m, bd * 0.12], { bevel: 0.02 * m, color: PAINT.dark }));
    });
  }
  // a pipe run along one edge, on stands every 8 m
  const z = d / 2 - 1 * m;
  h.beam('worn', [-w / 2 + 1 * m, 0.5 * m, z], [w / 2 - 1 * m, 0.5 * m, z], 0.22 * m, { seg: 10, color: PAINT.bone });
  for (let x = -w / 2 + 2 * m; x < w / 2 - 1 * m; x += 8 * m) h.at([x, 0.2 * m, z], null, (q) => q.box('dark', [0.3 * m, 0.5 * m, 0.6 * m], { bevel: 0.05 * m, color: PAINT.graphite }));
  // a rail round the edge, PART.rail high: posts every 8 m and two bars
  const [tube, high] = [PART.rail.box[0] * m, PART.rail.box[1] * m];
  const posts = (len) => Math.max(2, Math.round(len / (8 * m)));
  for (const s of [-1, 1]) {
    for (const y of [high / 2, high]) {
      h.beam('dark', [-w / 2, y, (s * d) / 2], [w / 2, y, (s * d) / 2], tube, { seg: 5, color: PAINT.steel });
      h.beam('dark', [(s * w) / 2, y, -d / 2], [(s * w) / 2, y, d / 2], tube, { seg: 5, color: PAINT.steel });
    }
    for (let x = -w / 2; x <= w / 2 + 1e-6; x += w / posts(w)) h.beam('dark', [x, 0, (s * d) / 2], [x, high, (s * d) / 2], tube * 1.2, { seg: 5, color: PAINT.steel });
    for (let zz = -d / 2; zz <= d / 2 + 1e-6; zz += d / posts(d)) h.beam('dark', [(s * w) / 2, 0, zz], [(s * w) / 2, high, zz], tube * 1.2, { seg: 5, color: PAINT.steel });
  }
  // a whip aerial or two, 3 to 6 m
  for (let i = 0; i < 2; i++) {
    const [x, zz] = [(h.rand() - 0.5) * w * 0.8, (h.rand() - 0.5) * d * 0.8];
    h.beam('dark', [x, 0, zz], [x + (h.rand() - 0.5) * m, (3 + h.rand() * 3) * m, zz + (h.rand() - 0.5) * m], 0.04 * m, { seg: 5, color: PAINT.steel });
  }
}

// The light at a point of a bay from its strips: each a few point sources facing `n`, falling off with the square of
// the distance, by the cosines at both ends, over a floor of light bounced round the room.
export function bayLightOf(sources, { floor = 0.06 } = {}) {
  return (p, n) => {
    const out = [0, 0, 0];
    let sum = 0;
    for (const s of sources) {
      const d = [s.p[0] - p[0], s.p[1] - p[1], s.p[2] - p[2]];
      const r2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2] + 0.5;
      const r = Math.sqrt(r2);
      const at = Math.max(0, (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) / r); // (the cosine at the wall)
      const from = Math.max(0.15, -(d[0] * s.n[0] + d[1] * s.n[1] + d[2] * s.n[2]) / r); // (and at the lamp)
      const e = (s.power * (at * 0.85 + 0.15) * from) / r2;
      out[0] += e * s.color[0];
      out[1] += e * s.color[1];
      out[2] += e * s.color[2];
      sum += s.power / r2;
    }
    // (what the walls throw back: a share of what reaches the place at all, whichever way it faces)
    const mean = sources.length ? sources.reduce((a, s) => [a[0] + s.color[0], a[1] + s.color[1], a[2] + s.color[2]], [0, 0, 0]).map((v) => v / sources.length) : [1, 1, 1];
    return [out[0] + mean[0] * sum * floor, out[1] + mean[1] * sum * floor, out[2] + mean[2] * sum * floor];
  };
}

// A hangar bay, its mouth at the frame's origin opening down +z, its room behind it (−z): the
// frame round the mouth, the room's deck, walls, roof and back wall lit by strips along the roof
// and lamps down the walls, ribs along it, a pad on the deck, guide lights at the lip.
// → the mouth in the hull's space: { at, face, r }
export function bay(h, { w = 20, hgt = 10, depth = 24, strip = LIGHT.strip, accent = PAINT.hazard, frame = PAINT.graphite } = {}) {
  const [hw, hh] = [w / 2, hgt / 2];
  // the strips: two runs along the roof, and a lamp column down each wall at every rib
  const sources = [];
  const bays = Math.max(2, Math.round(depth / 6));
  const base = [strip[0], strip[1], strip[2]];
  const top = Math.max(...base);
  const hue = base.map((v) => v / top);
  for (let k = 0; k < bays * 2; k++) {
    const z = -depth * ((k + 0.5) / (bays * 2));
    for (const x of [-hw * 0.45, hw * 0.45]) sources.push({ p: [x, hh - 0.25, z], n: [0, -1, 0], power: 9, color: hue });
  }
  for (let k = 0; k < bays; k++) {
    const z = -depth * ((k + 0.5) / bays);
    for (const s of [-1, 1]) sources.push({ p: [s * (hw - 0.3), 0, z], n: [-s, 0, 0], power: 3.2, color: hue });
  }
  const light = bayLightOf(sources);
  const deck = [0.62, 0.64, 0.68];
  const wall = [0.78, 0.8, 0.82];
  // the room: deck, roof, two walls, the back wall, each cut fine for its light
  const nz = Math.max(6, Math.round(depth / 1.6));
  const nx = Math.max(6, Math.round(w / 1.6));
  const ny = Math.max(4, Math.round(hgt / 1.6));
  h.lit('bay', [-hw, -hh, 0], [w, 0, 0], [0, 0, -depth], { nu: nx, nv: nz, light, tone: deck });
  h.lit('bay', [-hw, hh, 0], [0, 0, -depth], [w, 0, 0], { nu: nz, nv: nx, light, tone: wall });
  h.lit('bay', [-hw, -hh, 0], [0, 0, -depth], [0, hgt, 0], { nu: nz, nv: ny, light, tone: wall });
  h.lit('bay', [hw, -hh, 0], [0, hgt, 0], [0, 0, -depth], { nu: ny, nv: nz, light, tone: wall });
  h.lit('bay', [-hw, -hh, -depth], [w, 0, 0], [0, hgt, 0], { nu: nx, nv: ny, light, tone: wall });
  // a part inside it, painted by the light where it stands
  const lit = (pos, n, tone) => {
    const l = light(pos, n);
    return [l[0] * tone[0], l[1] * tone[1], l[2] * tone[2]];
  };
  // ribs: a portal frame every bay, proud of the walls and the roof
  for (let k = 0; k <= bays; k++) {
    const z = -depth * (k / bays) + (k === 0 ? -0.5 : k === bays ? 0.5 : 0);
    const t = [0.5, 0.52, 0.56];
    for (const s of [-1, 1]) h.at([s * (hw - 0.35), 0, z], null, (q) => q.box('bay', [0.7, hgt, 0.9], { bevel: 0.1, color: lit([s * (hw - 0.8), 0, z], [-s, 0, 0], t) }));
    h.at([0, hh - 0.35, z], null, (q) => q.box('bay', [w, 0.7, 0.9], { bevel: 0.1, color: lit([0, hh - 0.8, z], [0, -1, 0], t) }));
  }
  // the strips themselves, in their housings
  for (const x of [-hw * 0.45, hw * 0.45]) {
    h.at([x, hh - 0.12, -depth / 2], null, (q) => {
      q.box('dark', [0.9, 0.2, depth - 2], { bevel: 0.04, color: PAINT.dark });
      q.at([0, -0.11, 0], null, (g) => g.box('glow', [0.5, 0.06, depth - 2.6], { bevel: 0, color: strip }));
    });
  }
  for (let k = 0; k < bays; k++) {
    const z = -depth * ((k + 0.5) / bays);
    for (const s of [-1, 1]) h.at([s * (hw - 0.1), 0, z], null, (q) => q.box('glow', [0.08, hgt * 0.5, 0.3], { bevel: 0, color: times(strip, 0.7) }));
  }
  // the deck's pad: a raised plate, a painted ring of bars round it, lamps at its corners
  h.at([0, -hh + 0.08, -depth * 0.55], null, (q) => {
    const pw = w * 0.5;
    const pd = Math.min(depth * 0.5, pw * 1.1);
    q.box('bay', [pw, 0.16, pd], { bevel: 0.05, color: lit([0, -hh + 0.2, -depth * 0.55], [0, 1, 0], [0.42, 0.44, 0.48]) });
    const mark = lit([0, -hh + 0.2, -depth * 0.55], [0, 1, 0], accent.map((v) => v * 1.4));
    for (const s of [-1, 1]) {
      q.at([s * (pw / 2 - 0.3), 0.09, 0], null, (m) => m.box('bay', [0.3, 0.03, pd - 0.6], { bevel: 0, color: mark }));
      q.at([0, 0.09, s * (pd / 2 - 0.3)], null, (m) => m.box('bay', [pw - 0.6, 0.03, 0.3], { bevel: 0, color: mark }));
      for (const t of [-1, 1]) q.at([s * (pw / 2 + 0.5), 0.12, t * (pd / 2 + 0.5)], null, (m) => m.box('glow', [0.3, 0.1, 0.3], { bevel: 0.03, color: LIGHT.amber }));
    }
  });
  // the back wall's door: a dark leaf in a heavy frame, a hazard bar over it and a lamp either side
  h.at([0, -hh + hgt * 0.36, -depth + 0.2], null, (q) => {
    const [dw, dh] = [w * 0.34, hgt * 0.72];
    const at = [0, -hh + hgt * 0.36, -depth + 0.6];
    q.box('bay', [dw + 1.2, dh + 0.6, 0.4], { bevel: 0.12, color: lit(at, [0, 0, 1], [0.36, 0.38, 0.42]) });
    q.at([0, -0.1, 0.22], null, (m) => m.box('bay', [dw, dh - 0.2, 0.12], { bevel: 0.04, color: lit(at, [0, 0, 1], [0.16, 0.17, 0.19]) }));
    q.at([0, 0, 0.3], null, (m) => m.box('bay', [0.12, dh - 0.3, 0.06], { bevel: 0, color: lit(at, [0, 0, 1], [0.05, 0.05, 0.06]) }));
    q.at([0, dh / 2 + 0.5, 0.26], null, (m) => m.box('bay', [dw + 1.2, 0.36, 0.1], { bevel: 0.03, color: lit(at, [0, 0, 1], accent.map((v) => v * 1.3)) }));
    for (const s of [-1, 1]) q.at([s * (dw / 2 + 1.1), dh * 0.2, 0.3], null, (m) => m.box('glow', [0.26, 0.5, 0.1], { bevel: 0.03, color: LIGHT.amber }));
  });
  // stores along the walls: crates in twos and threes, a drum or two, each lit where it stands
  h.fine((f) => {
    for (const s of [-1, 1])
      for (let k = 0; k < bays; k++) {
        if (f.rand() < 0.35) continue;
        const z = -depth * ((k + 0.5) / bays) + (f.rand() - 0.5) * 2;
        const x = s * (hw - 1.7);
        const n = 1 + Math.floor(f.rand() * 3);
        for (let i = 0; i < n; i++) {
          const size = 0.9 + f.rand() * 0.5;
          const at = [x + (f.rand() - 0.5) * 0.3, -hh + size / 2 + (i === 2 ? size : 0), z + (i === 1 ? size * 1.1 : 0)];
          const tone = [PAINT.bone, PAINT.steel, PAINT.amber, PAINT.teal][Math.floor(f.rand() * 4)];
          f.at(at, [0, f.rand() * 0.4, 0], (q) => q.box('bay', [size, size, size * 1.2], { bevel: 0.06, color: lit(at, [-s, 0.5, 0], tone.map((v) => v * 1.6)) }));
        }
      }
  });
  // the frame round the mouth: a heavy surround proud of the face, chamfered, a lit edge inside it
  const t = Math.max(1.2, w * 0.07);
  h.at([0, hh + t / 2, 0.3], null, (q) => q.box('plating', [w + t * 2, t, 1.6], { bevel: 0.22, color: frame }));
  h.at([0, -hh - t / 2, 0.3], null, (q) => q.box('plating', [w + t * 2, t, 1.6], { bevel: 0.22, color: frame }));
  for (const s of [-1, 1]) {
    h.at([s * (hw + t / 2), 0, 0.3], null, (q) => q.box('plating', [t, hgt, 1.6], { bevel: 0.22, color: frame }));
    // hazard chevrons as raised bars on the jambs, and the lip's guide lights
    h.fine((f) => {
      for (let i = 0; i < 5; i++) f.at([s * (hw + t / 2), -hh + (hgt * (i + 0.5)) / 5, 1.12], [0, 0, s * 0.6], (q) => q.box('plating', [t * 0.8, 0.28, 0.05], { bevel: 0.01, color: accent }));
    });
    h.at([s * (hw - 0.05), 0, 0.2], null, (q) => q.box('glow', [0.1, hgt - 0.6, 0.12], { bevel: 0, color: strip }));
  }
  h.at([0, hh - 0.05, 0.2], null, (q) => q.box('glow', [w - 0.6, 0.1, 0.12], { bevel: 0, color: strip }));
  for (let i = 0; i < 6; i++) h.at([-hw + (w * (i + 0.5)) / 6, -hh - 0.02, 0.9], null, (q) => q.box('blink', [0.36, 0.12, 0.36], { bevel: 0.03, color: LIGHT.green }));
  const at = h.point([0, 0, 0]);
  // (`room` is for stationHangars.js's fit-outs, built in this frame after it: the room's size and its light)
  return { at, face: h.way([0, 0, 1]), r: hw * h.scale, room: { w, hgt, depth, light, lit, strip, accent } };
}

// A strut from a to b: a heavy square leg, a sleeve at each end, a piston beside it.
export function strut(h, a, b, r = 1, { color = PAINT.steel } = {}) {
  h.beam('worn', a, b, r, { square: true, color });
  const mid = [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * 0.5);
  h.fine((f) => {
    f.beam('dark', [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * 0.12), mid, r * 1.25, { square: true, color: PAINT.graphite });
    f.beam('worn', [a[0] + r * 1.4, a[1], a[2]], [mid[0] + r * 1.4, mid[1], mid[2]], r * 0.3, { seg: 10, color: PAINT.white });
  });
  h.at(b, null, (q) => q.box('dark', [r * 4.4, r * 1.2, r * 4.4], { bevel: r * 0.25, color: PAINT.graphite }));
}

// A mast up +y: a lattice of four legs and cross-braces, a strobe at its head.
function trueMast(h, height, { r = 0.5, light = LIGHT.red } = {}) {
  const m = metre(h);
  const leg = Math.min(r * 0.16, 0.3 * m); // (a lattice tower's legs: a third of a metre at most, however tall)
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
  const lamp = PART.strobe.box[0] * m;
  h.at([0, height + lamp / 2, 0], null, (q) => {
    q.box('blink', [lamp, lamp, lamp], { bevel: lamp * 0.2, color: light });
    glint(q, lamp, light, true);
  });
}

// A dish looking up +y on a short yoke: a turned bowl, a feed on three legs.
export function dish(h, r, { color = PAINT.white } = {}) {
  const bowl = [];
  const n = 7;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    bowl.push([r * t, r * 0.32 * t * t]);
  }
  h.lathe('plating', bowl, { seg: 28, color, soft: true }); // (its back)
  h.lathe('worn', [...bowl].reverse().map(([x, y]) => [x, y + r * 0.02]), { seg: 28, color: [color[0] * 0.9, color[1] * 0.9, color[2] * 0.9], soft: true }); // (its face)
  h.ring('dark', r, r * 0.05, r * 0.07, { seg: 28, color: PAINT.graphite });
  h.at([0, r * 0.32, 0], null, (q) => q.ring('dark', r, r * 0.05, r * 0.07, { seg: 28, color: PAINT.graphite }));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    h.beam('dark', [Math.cos(a) * r * 0.8, r * 0.2, Math.sin(a) * r * 0.8], [0, r * 0.75, 0], r * 0.02, { seg: 5, color: PAINT.steel });
  }
  h.at([0, r * 0.75, 0], null, (q) => q.cyl('dark', r * 0.07, r * 0.16, { seg: 10, color: PAINT.graphite }));
  h.at([0, -r * 0.18, 0], null, (q) => q.cyl('dark', r * 0.16, r * 0.4, { seg: 12, color: PAINT.graphite }));
}

// A tank along y: a banded cylinder with domed ends.
export function tank(h, r, len, { color = PAINT.bone } = {}) {
  const dome = (s) => {
    const p = [];
    for (let i = 0; i <= 5; i++) {
      const a = (i / 5) * (Math.PI / 2);
      p.push([r * Math.cos(a), s * (len / 2 + r * 0.6 * Math.sin(a))]);
    }
    return s > 0 ? p : p.reverse();
  };
  h.cyl('plating', r, len, { seg: 20, color, open: true, bevel: 0 });
  h.lathe('plating', dome(1), { seg: 20, color, soft: true });
  h.lathe('plating', dome(-1), { seg: 20, color, soft: true });
  for (const y of [-len * 0.3, 0, len * 0.3]) h.at([0, y, 0], null, (q) => q.ring('dark', r * 1.02, r * 0.1, len * 0.05, { seg: 20, color: PAINT.graphite }));
}

// A stack of cargo in the room the plan gives it (nx by ny by nz of its old boxes, BOX in the plan's units): true
// containers (PART.container) racked in twelves (PART.rack), as many racks as the room holds up to RACKS, in
// frames of posts and rails; each container banded in its own colour, one in a few with a lamp. → its [W, H, D]
const BOX = [3.2, 3, 4.4];
const RACKS = 24;
export function cargoRack(h, [nx, ny, nz], { colors = [PAINT.bone, PAINT.steel, PAINT.teal, PAINT.amber] } = {}) {
  const m = metre(h);
  const [cx, cy, cz] = PART.container.box.map((v) => v * m);
  const gap = 0.3 * m;
  const [ax, ay, az] = PART.rack.of;
  const rack = [ax * (cx + gap) + gap, ay * (cy + gap) + gap, az * (cz + gap) + gap];
  // (the room it was given, and how many racks it holds each way)
  const room = [nx * (BOX[0] + 0.5) + 0.5, ny * (BOX[1] + 0.5) + 0.5, nz * (BOX[2] + 0.5) + 0.5];
  const n = room.map((r, i) => Math.max(1, Math.floor(r / rack[i])));
  while (n[0] * n[1] * n[2] > RACKS) n[n.indexOf(Math.max(...n))]--;
  const [W, H, D] = [n[0] * rack[0], n[1] * rack[1], n[2] * rack[2]];
  const lo = -room[1] / 2; // (standing on the floor of the room it was given)
  const post = 0.2 * m;
  for (let i = 0; i <= n[0]; i++)
    for (let k = 0; k <= n[2]; k++) h.beam('worn', [-W / 2 + i * rack[0], lo, -D / 2 + k * rack[2]], [-W / 2 + i * rack[0], lo + H, -D / 2 + k * rack[2]], post, { square: true, color: PAINT.steel });
  for (let j = 0; j <= n[1] * ay; j++) {
    const y = lo + (j * rack[1]) / ay;
    for (const s of [-1, 1]) {
      h.beam('worn', [-W / 2, y, (s * D) / 2], [W / 2, y, (s * D) / 2], post * 0.75, { square: true, color: PAINT.steel });
      h.beam('worn', [(s * W) / 2, y, -D / 2], [(s * W) / 2, y, D / 2], post * 0.75, { square: true, color: PAINT.steel });
    }
  }
  const [X, Y, Z] = [n[0] * ax, n[1] * ay, n[2] * az];
  for (let i = 0; i < X; i++)
    for (let j = 0; j < Y; j++)
      for (let k = 0; k < Z; k++) {
        if (h.rand() < 0.1) continue; // (a slot stands empty now and then)
        const c = colors[Math.floor(h.rand() * colors.length)];
        const at = [-W / 2 + (rack[0] / ax) * (i + 0.5), lo + (rack[1] / ay) * (j + 0.5), -D / 2 + (rack[2] / az) * (k + 0.5)];
        h.at(at, null, (q) => {
          q.box('worn', [cx, cy, cz], { bevel: 0.05 * m, color: c });
          // (a dark band at each end: its doors and its corner castings)
          q.fine((f) => {
            for (const s of [-1, 1]) f.at([0, 0, s * (cz / 2 - 0.15 * m)], null, (g) => g.box('dark', [cx + 0.04 * m, cy + 0.04 * m, 0.3 * m], { bevel: 0.03 * m, color: PAINT.graphite }));
          });
          if (q.rand() < 0.15) q.at([cx * 0.3, cy * 0.3, cz / 2 + 0.03 * m], null, (g) => g.box('glow', [0.2 * m, 0.2 * m, 0.04 * m], { bevel: 0, color: LIGHT.amber }));
        });
      }
  return [W, H, D];
}

// A floodlight on a post up +y, its head turned to look along `aim` (a unit way, in the frame).
export function flood(h, height, aim = [0, -0.6, 0.8], { light = LIGHT.flood } = {}) {
  const m = metre(h);
  const [fw, fh, fd] = PART.flood.box.map((v) => v * m);
  h.beam('dark', [0, 0, 0], [0, height, 0], 0.15 * m, { seg: 8, color: PAINT.steel });
  const yaw = Math.atan2(aim[0], aim[2]);
  const pitch = -Math.asin(Math.max(-1, Math.min(1, aim[1])));
  h.at([0, height, 0], [pitch, yaw, 0], (q) => {
    q.box('dark', [fw, fh, fd], { bevel: 0.04 * m, color: PAINT.graphite });
    q.at([0, 0, fd / 2 + 0.01 * m], null, (g) => {
      g.box('glow', [fw * 0.86, fh * 0.76, 0.02 * m], { bevel: 0, color: light });
      glint(g, fw * 0.86, light);
    });
  });
}

// A running light: a small housing and its lamp, which blinks.
// (PART.navLight's box, whatever station it is on)
function trueNavLight(h, light = LIGHT.red) {
  const k = PART.navLight.box[0] * metre(h);
  h.box('dark', [k, k * 0.5, k], { bevel: k * 0.1, color: PAINT.dark });
  h.at([0, k * 0.45, 0], null, (q) => {
    q.box('blink', [k * 0.6, k * 0.6, k * 0.6], { bevel: k * 0.12, color: light });
    glint(q, k * 0.6, light, true);
  });
}

// An open truss along x, `r` its half depth: four chords and a zig-zag of braces on each face, each chord and
// brace PART.truss's section (4 m square: a run of that truss), so a deep truss is a frame of true trusses.
function trueTruss(h, len, r = 1.2, { color = PAINT.steel } = {}) {
  const half = (PART.truss.box[1] / 2) * metre(h);
  const c = [
    [-r, -r],
    [r, -r],
    [r, r],
    [-r, r],
  ];
  for (const [y, z] of c) h.beam('dark', [-len / 2, y, z], [len / 2, y, z], half, { square: true, color });
  const n = Math.max(2, Math.round(len / (r * 2)));
  for (let i = 0; i < n; i++) {
    const [x0, x1] = [-len / 2 + (len * i) / n, -len / 2 + (len * (i + 1)) / n];
    for (let k = 0; k < 4; k++) {
      const [a, b] = [c[k], c[(k + 1) % 4]];
      const flip = (i + k) % 2;
      h.beam('dark', [x0, ...(flip ? a : b)], [x1, ...(flip ? b : a)], half * 0.75, { square: true, color });
      h.fine((f) => f.beam('dark', [x0, ...a], [x0, ...b], half * 0.75, { square: true, color }));
    }
  }
}

// A pipe through the points given, with a collar at each join.
export function pipe(h, points, r = 0.4, { color = PAINT.bone } = {}) {
  for (let i = 0; i + 1 < points.length; i++) {
    h.beam('worn', points[i], points[i + 1], r, { seg: 12, color });
    h.at(points[i + 1], null, (q) => q.box('dark', [r * 2.6, r * 2.6, r * 2.6], { bevel: r * 0.5, color: PAINT.graphite }));
  }
}

// A bay in its own shell: four thick slabs round where the old room stood and one behind it, plated outside,
// its open front closed by a docking face PART.mouthFreighter's frame deep (`face`), cut with true mouths: one
// for a freighter low in its middle (the dock's), with the stations' table's hangar behind it (PART.mouthFreighter
// .hangar, 72 by 104 m under 24: the bay flown into is the bay walked out into), and two decks of fighters' mouths
// over it, each a lit tunnel; guide lamps along each lip, chevrons on the freighter's jambs, the approach's booms
// under it in the plan's `lamp`. `fit(h, room)`: the kind's fit-out (stationHangars.js), built in the hangar's own
// frame, a unit HANGAR_UNIT metres, the room 20 of them across as the kit's fit-outs were laid. The shell is the
// plan's massing (w, hgt, depth, wall in its units), so a station keeps its shape.
// → the dock's mouth: { at, face, r } in the hull's space, r half its width
export const HANGAR_UNIT = PART.mouthFreighter.hangar[0] / 20;
export function bayHousing(h, { w = 20, hgt = 9, depth = 24, wall = 3, paint = PAINT.white, accent = PAINT.teal, strip = LIGHT.strip, lamp = LIGHT.white, fit = null } = {}) {
  const m = metre(h);
  const [W, H] = [w + wall * 2, hgt + wall * 2];
  const zc = -depth / 2 - wall / 2;
  const D = depth + wall;
  const body = times(paint, 0.4);
  const sec = PART.section;
  const plate = { min: sec.box[0] * m, lift: (sec.lift[1] - sec.lift[0]) * m, thick: sec.lift[0] * m, gap: sec.seam * m, tone: SECTION_TONE };
  const edge = Math.min(0.35, PART.edge.box[0] * m);
  h.at([0, hgt / 2 + wall / 2, zc], null, (q) => q.box('plating', [W, wall, D], { bevel: edge, color: body }));
  h.at([0, -hgt / 2 - wall / 2, zc], null, (q) => q.box('plating', [W, wall, D], { bevel: edge, color: body }));
  for (const s of [-1, 1]) h.at([s * (w / 2 + wall / 2), 0, zc], null, (q) => q.box('plating', [wall, hgt, D], { bevel: edge, color: body }));
  h.at([0, 0, -depth - wall / 2], null, (q) => q.box('plating', [w, hgt, wall], { bevel: edge, color: body }));
  // its plates: the roof, the two sides and the floor's underside, and an accent stripe down each side
  h.at([0, H / 2, zc], [-Math.PI / 2, 0, 0], (p) => p.plates('plating', W - 1, D - 1, { ...plate, color: paint }));
  h.at([0, -H / 2, zc], [Math.PI / 2, 0, 0], (p) => p.plates('plating', W - 1, D - 1, { ...plate, color: times(paint, 0.8) }));
  for (const s of [-1, 1])
    h.at([(s * W) / 2, 0, zc], [0, (s * Math.PI) / 2, 0], (p) => {
      p.plates('plating', D - 1, H - 1, { ...plate, color: paint });
      p.at([0, H * 0.22, 0.3 * m], null, (q) => q.box('plating', [D - 1.4, 1 * m, 0.2 * m], { bevel: 0.04 * m, color: accent }));
      p.at([0, -H * 0.1, 0.36], null, (q) => windows(q, D * 0.7, 1.3, { cols: Math.round(D / 1), rows: 2, lit: 0.55 }));
    });
  // the docking face and its mouths
  const F = PART.mouthFreighter;
  const face = F.frame * m;
  const [mw, mh] = F.mouth.map((v) => v * m);
  const low = -hgt / 2 + 8 * m; // (the freighter's lip, 8 m over the shell's floor)
  const holes = [{ x: 0, y: low + mh / 2, w: mw, h: mh, kind: 'freighter' }];
  const [aw, ah] = PART.mouthFighter.mouth.map((v) => v * m);
  const pitch = aw + 16 * m;
  const across = Math.min(6, Math.floor((w - 24 * m) / pitch));
  for (let row = 0; row < 2; row++) {
    const y = low + mh + 14 * m + ah / 2 + row * (ah + 12 * m);
    if (y + ah / 2 > hgt / 2 - 6 * m) break;
    for (let i = 0; i < across; i++) holes.push({ x: (i - (across - 1) / 2) * pitch, y, w: aw, h: ah, kind: 'fighter' });
  }
  faceWithHoles(h, w, hgt, face, holes, { color: body, plate: { ...plate, color: paint } });
  // the decks over the mouths: two storeys of windows every 24 m up the face, to its top (its control rooms and
  // the halls behind them), each a band of true cells
  const [, storey] = PART.windowBand.cell.map((v) => v * m);
  const top = Math.max(...holes.map((o) => o.y + o.h / 2)) + 10 * m;
  for (let y = top + storey; y + storey < hgt / 2 - 8 * m; y += 24 * m) h.at([0, y, 0.05 * m], null, (q) => trueWindows(q, w - 30 * m, storey * 2));
  for (const o of holes) {
    const part = o.kind === 'freighter' ? F : PART.mouthFighter;
    const band = [(part.box[0] - part.mouth[0]) / 2, (part.box[1] - part.mouth[1]) / 2].map((v) => v * m);
    h.at([o.x, o.y, 0], null, (q) => mouthFrame(q, o.w, o.h, { big: o.kind === 'freighter', accent: PAINT.hazard, strip, band }));
  }
  // a fighter's mouth opens on a lit tunnel (near), a lit recess far off
  for (const o of holes.filter((x) => x.kind === 'fighter')) {
    const [tw, th, td] = PART.mouthFighter.tunnel.map((v) => v * m);
    h.at([o.x, o.y, -face], null, (q) => {
      q.fine((f) => tunnel(f, tw, th, td, strip));
      q.at([0, 0, -td * 0.5], null, (g) => g.box('glow', [o.w * 0.9, o.h * 0.9, 0.05 * m], { bevel: 0, color: times(strip, 0.06) }));
    });
  }
  // the freighter's hangar, the table's, its floor level with the lip, behind the face
  const [HW, HH, HD] = F.hangar;
  const u = HANGAR_UNIT * m;
  let room = null;
  h.at([0, low + (HH / 2) * m, -face], null, (q) => {
    room = bay(q, { w: HW / HANGAR_UNIT, hgt: HH / HANGAR_UNIT, depth: HD / HANGAR_UNIT, strip });
    if (fit) fit(q, room.room);
  }, u);
  // the approach: two booms under the mouth, 60 m apart and 150 m long, lit along
  h.at([0, low - 2 * m, 0], null, (q) => approach(q, 60 * m, 150 * m, { light: lamp }));
  return { at: h.point([0, low + mh / 2, 0]), face: h.way([0, 0, 1]), r: (mw / 2) * h.scale };
}

// A face w by hgt, `depth` deep (its front at z 0), with rectangular mouths cut through it: bands between the
// mouths' tops and bottoms, each cut where a mouth crosses it, each band's front plated.
function faceWithHoles(h, w, hgt, depth, holes, { color, plate }) {
  const ys = [...new Set([-hgt / 2, hgt / 2, ...holes.flatMap((o) => [o.y - o.h / 2, o.y + o.h / 2])])].sort((a, b) => a - b);
  for (let i = 0; i + 1 < ys.length; i++) {
    const [y0, y1] = [ys[i], ys[i + 1]];
    if (y1 - y0 < 1e-6) continue;
    const cut = holes.filter((o) => o.y - o.h / 2 < y1 - 1e-6 && o.y + o.h / 2 > y0 + 1e-6).sort((a, b) => a.x - b.x);
    const run = (x0, x1) => {
      if (x1 - x0 < 1e-6) return;
      h.at([(x0 + x1) / 2, (y0 + y1) / 2, -depth / 2], null, (q) => q.box('plating', [x1 - x0, y1 - y0, depth], { bevel: 0, color }));
      h.at([(x0 + x1) / 2, (y0 + y1) / 2, 0], null, (p) => p.plates('plating', x1 - x0, y1 - y0, plate));
    };
    let x = -w / 2;
    for (const o of cut) {
      run(x, o.x - o.w / 2);
      x = o.x + o.w / 2;
    }
    run(x, w / 2);
  }
}

// A mouth's frame (its aperture w by hgt about the origin, looking down +z): a surround `band` [across, up] wide
// (its part's box round its aperture) standing half a metre proud, a lit strip down its jambs and over it, guide lamps along its lip every 5 m, and
// on a freighter's, hazard chevrons on the jambs.
function mouthFrame(h, w, hgt, { big = false, accent = PAINT.hazard, strip = LIGHT.strip, band = null } = {}) {
  const m = metre(h);
  // (the surround: the part's box round its aperture, across and up)
  const [t, tv] = band ?? [1.5 * m, 1.5 * m];
  const proud = 0.5 * m;
  for (const s of [-1, 1]) {
    h.at([0, s * (hgt / 2 + tv / 2), proud / 2], null, (q) => q.box('worn', [w + t * 2, tv, proud], { bevel: 0.08 * m, color: PAINT.graphite }));
    h.at([s * (w / 2 + t / 2), 0, proud / 2], null, (q) => q.box('worn', [t, hgt, proud], { bevel: 0.08 * m, color: PAINT.graphite }));
    h.at([s * (w / 2 - 0.1 * m), 0, -0.3 * m], null, (q) => q.box('glow', [0.15 * m, hgt - 1 * m, 0.1 * m], { bevel: 0, color: strip }));
    if (big)
      h.fine((f) => {
        for (let i = 0; i < 5; i++) f.at([s * (w / 2 + t / 2), -hgt / 2 + (hgt * (i + 0.5)) / 5, proud + 0.02 * m], [0, 0, s * 0.6], (q) => q.box('plating', [t * 0.8, 1 * m, 0.04 * m], { bevel: 0, color: accent }));
      });
  }
  h.at([0, hgt / 2 - 0.1 * m, -0.3 * m], null, (q) => q.box('glow', [w - 1 * m, 0.15 * m, 0.1 * m], { bevel: 0, color: strip }));
  const lamp = PART.navLight.box[0] * m;
  const n = Math.max(3, Math.round(w / (5 * m)));
  // (guide lamps on a freighter's lip only: a deck of fighters' mouths so lit would run together into one glare)
  for (let i = 0; i < (big ? n : 0); i++)
    h.at([-w / 2 + (w * (i + 0.5)) / n, -hgt / 2 - tv / 2, proud + lamp / 2], null, (q) => {
      q.box('blink', [lamp, lamp * 0.5, lamp], { bevel: 0, color: LIGHT.green });
      glint(q, lamp, LIGHT.green, true);
    });
}

// A fighter's tunnel behind its mouth (its front at the origin, running back down −z): deck, roof and walls lit
// by two strips along its roof (baked, as a bay's), its back wall dark.
function tunnel(h, w, hgt, depth, strip) {
  const [hw, hh] = [w / 2, hgt / 2];
  const base = [strip[0], strip[1], strip[2]];
  const top = Math.max(...base);
  const hue = base.map((v) => v / top);
  const sources = [];
  for (let k = 0; k < 4; k++) for (const x of [-hw * 0.5, hw * 0.5]) sources.push({ p: [x, hh - 0.2 * metre(h), -depth * ((k + 0.5) / 4)], n: [0, -1, 0], power: 9 * (w / 20) ** 2, color: hue });
  const light = bayLightOf(sources);
  const deck = [0.62, 0.64, 0.68];
  const wall = [0.78, 0.8, 0.82];
  h.lit('bay', [-hw, -hh, 0], [w, 0, 0], [0, 0, -depth], { nu: 4, nv: 6, light, tone: deck });
  h.lit('bay', [-hw, hh, 0], [0, 0, -depth], [w, 0, 0], { nu: 6, nv: 4, light, tone: wall });
  h.lit('bay', [-hw, -hh, 0], [0, 0, -depth], [0, hgt, 0], { nu: 6, nv: 2, light, tone: wall });
  h.lit('bay', [hw, -hh, 0], [0, hgt, 0], [0, 0, -depth], { nu: 2, nv: 6, light, tone: wall });
  h.lit('bay', [-hw, -hh, -depth], [w, 0, 0], [0, hgt, 0], { nu: 4, nv: 2, light, tone: [0.3, 0.31, 0.33] });
  for (const x of [-hw * 0.5, hw * 0.5]) h.at([x, hh - 0.1 * metre(h), -depth / 2], null, (q) => q.box('glow', [0.4 * metre(h), 0.06 * metre(h), depth - 2 * metre(h)], { bevel: 0, color: strip }));
}

// A radiator on a boom out along +x: a frame of two rails, thin panels hung between them with a gap
// between each, its feed pipe along one rail.
// (each panel PART.radiator's 0.2 m thick, its fins every 1.5 m, two dozen a face at the most)
export function radiator(h, len, hgt, { panels = Math.max(2, Math.round(len / 3.4)), color = PAINT.graphite } = {}) {
  const m = metre(h);
  for (const s of [-1, 1]) h.beam('worn', [0, (s * hgt) / 2, 0], [len, (s * hgt) / 2, 0], 0.4 * m, { square: true, color: PAINT.steel });
  h.beam('worn', [0, hgt / 2 + 0.8 * m, 0.2 * m], [len, hgt / 2 + 0.8 * m, 0.2 * m], 0.3 * m, { seg: 8, color: PAINT.bone });
  const w = len / panels;
  const fins = Math.min(24, Math.max(4, Math.round(hgt / (1.5 * m))));
  for (let i = 0; i < panels; i++)
    h.at([w * (i + 0.5), 0, 0], null, (q) => {
      q.box('dark', [w - 0.5 * m, hgt - 0.5 * m, 0.2 * m], { bevel: 0.03 * m, color });
      // (its fins: thin bars across each face, to catch the star)
      q.fine((f) => {
        for (let k = 0; k < fins; k++) for (const s of [-1, 1]) f.at([0, -hgt / 2 + 0.6 * m + ((hgt - 1.2 * m) * k) / (fins - 1), s * 0.12 * m], null, (g) => g.box('worn', [w - 0.8 * m, 0.1 * m, 0.05 * m], { bevel: 0, color: PAINT.steel }));
      });
    });
  h.at([len, 0, 0], null, (q) => q.box('dark', [0.6 * m, hgt + 1 * m, 0.6 * m], { bevel: 0.05 * m, color: PAINT.graphite }));
}

// The way in to a bay: two booms out along +z from under its mouth (`w` apart), a running light every 10 m
// along each (PART.navLight's lamp), which blink, and a steady amber one at each boom's end.
export function approach(h, w, len, { light = LIGHT.white } = {}) {
  const m = metre(h);
  const lamp = PART.navLight.box[0] * m;
  for (const s of [-1, 1]) {
    const x = (s * w) / 2;
    h.beam('dark', [x, 0, 0], [x, 0, len], 0.5 * m, { square: true, color: PAINT.graphite });
    h.fine((f) => f.beam('dark', [x, 0, len * 0.5], [x * 0.9, -6 * m, 0], 0.25 * m, { seg: 5, color: PAINT.steel }));
    const n = Math.max(3, Math.round(len / (10 * m)));
    for (let i = 1; i <= n; i++)
      h.at([x, 0.5 * m + lamp / 2, (len * i) / n], null, (q) => {
        q.box('blink', [lamp, lamp, lamp], { bevel: 0, color: light });
        glint(q, lamp, light, true);
      });
    h.at([x, 0.5 * m + lamp / 2, len + lamp], null, (q) => {
      q.box('glow', [lamp, lamp * 0.75, lamp], { bevel: 0, color: LIGHT.amber });
      glint(q, lamp, LIGHT.amber);
    });
  }
}

const TAU = Math.PI * 2;

// Curved plates round a drum of radius r, between y0 and y1: `cols` round by `rows` up, each raised a
// little by its own amount, a gap between them, so the drum under them shows as seams; `skip` the share
// of them missing one by one, and `holes` how many patches of them are torn away together (a wreck's: the
// plates round a hole are scorched), in `slot`'s material.
function trueDrumPlates(h, r, y0, y1, { cols = 12, rows = 2, color = PAINT.white, gap = PART.section.seam * metre(h), tone = SECTION_TONE, arc = TAU, start = 0, skip = 0, holes = 0, slot = 'plating' } = {}) {
  const m = metre(h);
  const lift = PART.section.lift.map((v) => v * m);
  const [da, dy] = [arc / cols, (y1 - y0) / rows];
  const g = gap / r;
  // (each hole: where it is among the plates, and how many plates wide)
  const torn = Array.from({ length: holes }, () => [h.rand() * cols, h.rand() * rows, 1.1 + h.rand() * 1.3]);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const lone = skip && h.rand() < skip; // (a plate gone by itself)
      // (a course of plates is laid half a plate round from the one under it, as plating is)
      const a0 = start + da * (i + (j % 2) * 0.5);
      const t = lift[0] + h.rand() * (lift[1] - lift[0]);
      let k = 1 - tone + h.rand() * tone * 2;
      // (how far it is from the nearest hole, in holes' widths: inside one it is gone, by one it is scorched)
      let near = Infinity;
      for (const [ci, cj, w] of torn) near = Math.min(near, Math.hypot(i + (j % 2) * 0.5 - ci, (j - cj) * 2) / w);
      if (lone || near < 1) continue;
      if (near < 1.7) k *= 0.35 + ((near - 1) / 0.7) * 0.65;
      const [ya, yb] = [y0 + dy * j + gap / 2, y0 + dy * (j + 1) - gap / 2];
      const c = Math.min(0.05 * m, t * 0.5);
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

// Windows round a drum at height y: `n` panes on its skin, in runs of lit and dark, as windows() lays them.
// Windows round a drum at height y, as rows of cells: the band `rows` panes of `hgt` high (in the old part's
// units, the band it covered), its cells PART.windowBand's, a flat quad a few cells wide each step round.
function trueWindowRing(h, r, y, { hgt = 0.7, light = LIGHT.window, rows = 1 } = {}) {
  const m = metre(h);
  const [cw, ch] = PART.windowBand.cell.map((v) => v * m);
  const band = Math.max(ch, rows * (hgt + 0.25) - 0.25);
  const up = Math.max(1, Math.round(band / ch));
  const per = h.detail < 0.6 ? 4 : 2; // (cells a facet: a light cut's facets wider)
  const n = Math.max(8, Math.round((TAU * r) / (cw * per)));
  const fw = 2 * r * Math.sin(Math.PI / n);
  const at = Math.floor(h.rand() * 997);
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * TAU;
    h.at([Math.sin(a) * r * Math.cos(Math.PI / n), y, Math.cos(a) * r * Math.cos(Math.PI / n)], [0, a, 0], (q) => q.band('rows', fw, band, { cell: [fw / per, band / up], at: [at + i * per, 0], color: times(light, 0.75) }));
  }
}

export function windowRing(h, ...a) {
  if (h.metric) return trueWindowRing(h, ...a);
  return unitWindowRing(h, ...a);
}
function unitWindowRing(h, r, y, { n = 24, hgt = 0.7, lit = 0.6, light = LIGHT.window, rows = 1 } = {}) {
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

// A round hab along y: a dark drum under curved plates, a rib ring at each end and between its
// courses, a recessed belt of windows round its middle, an accent band.
// (a drum's plates: hull sections of about SECTION_ROUND metres round and along)
const SECTION_ROUND = 40;
function trueDrum(h, r, len, { paint = PAINT.white, accent = PAINT.teal, light = LIGHT.window, belt = 0.22, cols = null, caps = true, window = true } = {}) {
  const m = metre(h);
  const y = len / 2;
  const across = (k) => Math.max(1, Math.round(k / (SECTION_ROUND * m)));
  const round = cols ?? Math.max(8, across(TAU * r));
  h.cyl('plating', r, len, { seg: 40, color: times(paint, 0.4), bevel: Math.min(r * 0.08, PART.edge.box[0] * m), open: !caps });
  const b = (len * belt) / 2;
  drumPlates(h, r, -y + 0.5 * m, -b, { cols: round, rows: across(y - b), color: paint });
  drumPlates(h, r, b, y - 0.5 * m, { cols: round, rows: across(y - b), color: paint });
  h.cyl('dark', r + 0.05 * m, b * 2 - 0.2 * m, { seg: 40, color: PAINT.graphite, open: true, bevel: 0 });
  if (window) windowRing(h, r + 0.08 * m, 0, { n: Math.max(10, Math.round((TAU * r) / 1.05)), rows: b * 2 > 2.2 ? 2 : 1, hgt: Math.min(0.7, b * 0.7), light });
  // (its ribs 1.5 m wide and a metre proud, its accent a band a metre wide)
  for (const yy of [-y + 0.75 * m, -b - 0.75 * m, b + 0.75 * m, y - 0.75 * m]) h.at([0, yy, 0], null, (q) => q.ring('worn', r + 0.5 * m, 1 * m, 1.5 * m, { seg: 40, color: PAINT.steel }));
  h.at([0, b + 2 * m, 0], null, (q) => q.ring('plating', r + 0.3 * m, 0.4 * m, 1 * m, { seg: 40, color: accent }));
}

// A wheel about y: a band w wide (out from the axis) and hgt deep at radius R, plated outside and
// in, windows round its rim, `spokes` to a hub of radius `hub`.
export function ringHab(h, R, w, hgt, { paint = PAINT.white, accent = PAINT.teal, spokes = 4, hub = 0, light = LIGHT.window, lit = 0.6 } = {}) {
  h.ring('plating', R, w, hgt, { seg: 64, color: times(paint, 0.4), bevel: Math.min(w, hgt) * 0.12 });
  const [ro, ri] = [R + w / 2, R - w / 2];
  const m = metre(h);
  const cols = Math.max(12, Math.round((TAU * ro) / (SECTION_ROUND * m)));
  // the rim's plates over and under a window belt, the inner face's, the two flat faces'
  drumPlates(h, ro, -hgt / 2 + 0.5 * m, -hgt * 0.14, { cols, rows: 1, color: paint });
  drumPlates(h, ro, hgt * 0.14, hgt / 2 - 0.5 * m, { cols, rows: 1, color: paint });
  h.cyl('dark', ro + 0.05 * m, hgt * 0.28 - 0.2 * m, { seg: 64, color: PAINT.graphite, open: true, bevel: 0 });
  windowRing(h, ro + 0.08 * m, 0, { n: Math.round((TAU * ro) / 1.05), hgt: Math.min(0.7, hgt * 0.16), light, lit });
  h.at([0, hgt * 0.14 + 1 * m, 0], null, (q) => q.ring('plating', ro + 0.3 * m, 0.4 * m, 1 * m, { seg: 64, color: accent }));
  const lift = PART.section.lift.map((v) => v * m);
  for (const s of [-1, 1]) {
    // (a flat face: a course of plates laid as rings of arcs, each a hull section about 40 m round)
    const n = Math.max(12, Math.round((TAU * R) / (SECTION_ROUND * m)));
    for (let i = 0; i < n; i++) {
      const t = lift[0] + h.rand() * (lift[1] - lift[0]);
      const k = 1 - SECTION_TONE + h.rand() * SECTION_TONE * 2;
      const a = (i / n) * TAU;
      const y0 = (s * hgt) / 2;
      const prof = s > 0
        ? [
            [ro - 1 * m, y0 + t],
            [ri + 1 * m, y0 + t],
          ]
        : [
            [ri + 1 * m, y0 - t],
            [ro - 1 * m, y0 - t],
          ];
      h.lathe('plating', prof, { seg: 3, arc: TAU / n - (PART.section.seam * m) / R, start: a, color: [paint[0] * k, paint[1] * k, paint[2] * k] });
    }
  }
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * TAU + TAU / (spokes * 2);
    const [sx, sz] = [Math.sin(a), Math.cos(a)];
    h.beam('worn', [sx * hub, 0, sz * hub], [sx * ri, 0, sz * ri], Math.min(1.6, hgt * 0.22), { square: true, color: PAINT.steel });
    h.fine((f) => {
      for (const y of [-1, 1]) f.beam('dark', [sx * hub, y * hgt * 0.3, sz * hub], [sx * ri, y * hgt * 0.12, sz * ri], 0.4 * m, { seg: 6, color: PAINT.graphite });
    });
  }
}

// A greenhouse along x: a glass vault over a long tray of crops, ribbed, lit green by its grow lamps.
const mix = (a, b, k) => [0, 1, 2].map((i) => a[i] * (1 - k) + b[i] * k);

export function greenhouse(h, len, r, { light = LIGHT.grow } = {}) {
  h.at([0, -0.3, 0], null, (q) => q.box('plating', [len, 0.6, r * 2 + 0.6], { bevel: 0.15, color: PAINT.white }));
  // the vault glazed in flat panes, F facets round its half and a bay between each pair of ribs; most bays a
  // grow room seen through the glass (materials.js's RoomMaterial, lit by its lamps), some dark glass where a
  // crop is resting, in runs as a farm's rows are
  const n = Math.max(3, Math.round(len / 3));
  const F = 5;
  const half = Math.PI / (2 * F);
  const [fw, fd] = [2 * r * Math.sin(half), r * Math.cos(half)];
  const bay = len / n;
  const mull = Math.min(0.3, bay * 0.08);
  let dark = 0;
  for (let i = 0; i < n; i++)
    for (let k = 0; k < F; k++) {
      const t = -Math.PI / 2 + (Math.PI * (k + 0.5)) / F; // (the facet's normal, from +y toward ±z)
      if (dark > 0) dark--;
      else if (h.rand() > 0.8) dark = 1 + Math.floor(h.rand() * 2);
      h.at([-len / 2 + bay * (i + 0.5), fd * Math.cos(t), fd * Math.sin(t)], [t - Math.PI / 2, 0, 0], (g) => {
        // (a grow room's light is mostly white with the crop lamps' tint in it, not the lamps' colour alone)
        if (dark === 0) g.pane('room', bay - mull, fw - mull, { color: times(mix(LIGHT.window, light, 0.3), 0.35 + h.rand() * 0.25) });
        else g.box('pane', [bay - mull, fw - mull, 0.02], { bevel: 0, color: [0.02, 0.025, 0.03] });
      });
    }
  // the ribs between the bays, and glazing bars along the vault between the facets
  h.at([0, 0, 0], [0, 0, Math.PI / 2], (q) => {
    for (let i = 0; i <= n; i++) q.at([0, -len / 2 + bay * i, 0], null, (m) => m.ring('worn', r + 0.05, 0.24, 0.3, { seg: F * 2, arc: Math.PI, start: -Math.PI / 2, color: PAINT.steel }));
  });
  for (let k = 1; k < F; k++) {
    const a = -Math.PI / 2 + (Math.PI * k) / F;
    h.beam('worn', [-len / 2, Math.cos(a) * (r + 0.04), Math.sin(a) * (r + 0.04)], [len / 2, Math.cos(a) * (r + 0.04), Math.sin(a) * (r + 0.04)], 0.08, { square: true, color: PAINT.steel });
  }
  for (const s of [-1, 1]) h.at([(s * len) / 2, r * 0.3, 0], null, (q) => q.box('plating', [0.5, r * 1.5, r * 2 + 0.4], { bevel: 0.12, color: PAINT.bone }));
}

// A furnace along y: a dark banded drum with glowing slots round it and a bright throat at each end.
export function furnace(h, r, len, { light = LIGHT.forge } = {}) {
  h.cyl('dark', r, len, { seg: 32, color: PAINT.graphite, bevel: 0.4 });
  for (let i = -2; i <= 2; i++) h.at([0, (i * len) / 5.2, 0], null, (q) => q.ring('worn', r + 0.2, 0.5, 0.5, { seg: 32, color: PAINT.steel }));
  const n = 14;
  for (let j = -1; j <= 1; j += 2)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      h.at([Math.sin(a) * (r + 0.04), (j * len) / 10.4, Math.cos(a) * (r + 0.04)], [0, a, 0], (q) => q.box('glow', [0.34, len / 7, 0.06], { bevel: 0, color: times(light, 0.5 + h.rand() * 0.8) }));
    }
  for (const s of [-1, 1]) h.at([0, s * (len / 2 + 0.02), 0], null, (q) => q.cyl('glow', r * 0.5, 0.06, { seg: 20, color: times(light, 1.4), bevel: 0 }));
}

// A solar wing out along +x: a boom, and dark blue panels in a frame either side of it.
function trueSolarWing(h, len, w, { panels = Math.max(2, Math.round(len / 5)) } = {}) {
  const m = metre(h);
  const cell = lin(0x0c1a3a);
  h.beam('worn', [0, 0, 0], [len, 0, 0], 0.6 * m, { square: true, color: PAINT.steel });
  const pl = (len - 2 * m) / panels;
  for (let i = 0; i < panels; i++)
    for (const s of [-1, 1])
      h.at([2 * m + pl * (i + 0.5), 0, s * (w / 4 + 0.4 * m)], null, (q) => {
        q.box('pane', [pl - 0.3 * m, 0.15 * m, w / 2 - 0.5 * m], { bevel: 0.02 * m, color: cell });
        q.fine((f) => {
          for (let k = 1; k < 4; k++) f.at([-pl / 2 + (pl * k) / 4, 0.09 * m, 0], null, (g) => g.box('worn', [0.05 * m, 0.03 * m, w / 2 - 0.5 * m], { bevel: 0, color: PAINT.steel }));
          f.at([0, 0.09 * m, 0], null, (g) => g.box('worn', [pl - 0.3 * m, 0.03 * m, 0.05 * m], { bevel: 0, color: PAINT.steel }));
        });
      });
}

// A gun turret up +y: a low drum, a faceted house on it, two barrels along +z, a red lamp.
function trueTurret(h, r, { color = PAINT.steel } = {}) {
  const lamp = PART.navLight.box[0] * metre(h);
  h.cyl('worn', r, r * 0.5, { seg: 18, color, bevel: r * 0.08 });
  h.at([0, r * 0.55, 0], null, (q) => q.box('plating', [r * 1.5, r * 0.7, r * 1.7], { bevel: r * 0.22, color: PAINT.graphite }));
  for (const s of [-1, 1]) {
    h.beam('dark', [s * r * 0.32, r * 0.6, r * 0.6], [s * r * 0.32, r * 0.6, r * 2.6], r * 0.11, { seg: 8, color: PAINT.dark });
    h.at([s * r * 0.32, r * 0.6, r * 2.6], [Math.PI / 2, 0, 0], (q) => q.cyl('dark', r * 0.16, r * 0.3, { seg: 8, color: PAINT.graphite }));
  }
  h.at([0, r * 0.95 + lamp / 2, -r * 0.5], null, (q) => q.box('blink', [lamp, lamp * 0.75, lamp], { bevel: lamp * 0.1, color: LIGHT.red }));
}

// A sensor spire up +y: a tapering stack of drums, collars between them, antennas off its sides, a strobe on top.
export function spire(h, height, r, { paint = PAINT.white } = {}) {
  const steps = 5;
  let y = 0;
  for (let i = 0; i < steps; i++) {
    const [r0, r1, len] = [r * (1 - i / (steps + 1.5)), r * (1 - (i + 1) / (steps + 1.5)), height / steps];
    h.at([0, y + len / 2, 0], null, (q) => q.cyl('plating', r0, len, { seg: 20, r2: r1, color: i % 2 ? PAINT.bone : paint, bevel: 0.1 }));
    h.at([0, y + len, 0], null, (q) => q.ring('dark', r1 + 0.1, 0.3, 0.3, { seg: 20, color: PAINT.graphite }));
    h.fine((f) => {
      for (let k = 0; k < 3; k++) {
        const a = h.rand() * TAU;
        f.beam('dark', [Math.sin(a) * r1, y + len * 0.6, Math.cos(a) * r1], [Math.sin(a) * (r1 + 2 + h.rand() * 3), y + len * (0.6 + h.rand() * 0.5), Math.cos(a) * (r1 + 2 + h.rand() * 3)], 0.15 * metre(h), { seg: 5, color: PAINT.steel });
      }
    });
    y += len;
  }
  const lamp = PART.strobe.box[0] * metre(h);
  h.at([0, height + lamp / 2, 0], null, (q) => {
    q.box('blink', [lamp, lamp, lamp], { bevel: lamp * 0.15, color: LIGHT.white });
    glint(q, lamp, LIGHT.white, true);
  });
}

// A small pod: a capsule along y with one band of windows and a hatch ring at its foot.
export function pod(h, r, len, { paint = PAINT.white, light = LIGHT.cool } = {}) {
  tank(h, r, len, { color: paint });
  windowRing(h, r + 0.04, len * 0.12, { n: Math.max(8, Math.round((TAU * r) / 1.1)), hgt: 0.5, light, lit: 0.7 });
  h.at([0, -len / 2 - r * 0.6, 0], null, (q) => q.cyl('dark', r * 0.45, 0.6, { seg: 12, color: PAINT.graphite }));
}

// A hulk along x: a broken ship's hull, its bow at −x. A ribbed shell cut open along its top, its frames
// and two decks showing, plates gone from its skin in patches, engine bells at its stern, a bridge blister
// and a fin, scorched; a few lamps still lit in it.
export function hulk(h, len, r, { paint = PAINT.bone, lamps = 3 } = {}) {
  const [y0, y1] = [-len / 2 + r * 0.9, len / 2 - 0.4];
  h.at([0, 0, 0], [0, 0, Math.PI / 2], (q) => {
    // (three quarters of a shell: the rest was cut away), dark inside
    q.lathe(
      'worn',
      [
        [r * 0.3, -len / 2],
        [r * 0.72, -len / 2 + r * 0.4],
        [r, y0],
        [r, y1],
        [r * 0.9, len / 2],
      ],
      { seg: 22, arc: TAU * 0.74, start: 0.4, color: times(paint, 0.3) },
    );
    q.lathe(
      'dark',
      [
        [r * 0.86, len / 2],
        [r * 0.96, y1],
        [r * 0.96, y0],
        [r * 0.68, -len / 2 + r * 0.4],
      ],
      { seg: 22, arc: TAU * 0.74, start: 0.4, color: PAINT.dark },
    );
    // its skin: worn plates over the shell, torn away in patches and scorched round them, a few more gone singly
    // (long strakes, as a hull is plated: a plate about twice as long as it is wide)
    const cols = 11;
    const rows = Math.max(2, Math.round(len / (((TAU * 0.74 * r) / cols) * 2.2)));
    drumPlates(q, r + 0.02, y0, y1, { cols, rows, color: times(paint, 0.85), arc: TAU * 0.74, start: 0.4, skip: 0.04, holes: 3, tone: 0.07, gap: 0.1, slot: 'worn' });
    const n = Math.max(3, Math.round(len / 3.2));
    // (its frames: every other one is a fine part, left out of a light cut)
    for (let i = 0; i <= n; i++) {
      const frame = (m) => m.at([0, y0 + ((y1 - y0) * i) / n, 0], null, (k) => k.ring('dark', r * 0.93, 0.5, 0.3, { seg: 22, color: PAINT.graphite }));
      if (i % 2) q.fine(frame);
      else frame(q);
    }
    for (let i = 0; i < lamps; i++) {
      const a = 0.6 + h.rand() * TAU * 0.6;
      q.at([Math.cos(a) * (r + 0.34), y0 + h.rand() * (y1 - y0), Math.sin(a) * (r + 0.34)], [0, -a + Math.PI / 2, 0], (m) => m.box('glow', [0.5, 0.3, 0.05], { bevel: 0, color: times(LIGHT.window, 0.3 + h.rand() * 0.6) }));
    }
    // the engine bells at the stern
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.5;
      q.at([Math.cos(a) * r * 0.42, len / 2 + r * 0.3, Math.sin(a) * r * 0.42], null, (m) => m.cyl('dark', r * 0.2, r * 0.8, { seg: 14, r2: r * 0.34, color: PAINT.graphite, bevel: 0.05 }));
    }
  });
  // its decks, seen through the open top, and the longerons along it
  for (const y of [-r * 0.25, r * 0.3]) h.at([r * 0.3, y, 0], null, (q) => q.box('worn', [len - r * 2.2, 0.2, r * 1.5], { bevel: 0.04, color: times(paint, 0.6) }));
  for (const z of [-r * 0.5, r * 0.5]) h.beam('dark', [-len / 2 + r, r * 0.8, z], [len / 2, r * 0.8, z], 0.14, { seg: 6, color: PAINT.steel });
  // a bridge blister forward and a fin aft, on its keel side
  h.at([-len * 0.22, -r * 0.92, 0], null, (q) => q.box('plating', [r * 1.4, r * 0.5, r * 0.9], { bevel: r * 0.14, color: paint }));
  h.at([len * 0.3, -r * 1.3, 0], [0, 0, -0.3], (q) => q.box('worn', [r * 1.3, r * 1.1, 0.3], { bevel: 0.08, color: times(paint, 0.8) }));
}

// (the parts other hulls share, laid in units of their own: a station's hull, in metres, wears the true ones)
export const windows = (h, ...a) => (h.metric ? trueWindows(h, ...a) : units.windows(h, ...a));
export const habBlock = (h, ...a) => (h.metric ? trueHabBlock(h, ...a) : units.habBlock(h, ...a));
export const roofClutter = (h, ...a) => (h.metric ? trueRoofClutter(h, ...a) : units.roofClutter(h, ...a));
export const mast = (h, ...a) => (h.metric ? trueMast(h, ...a) : units.mast(h, ...a));
export const navLight = (h, ...a) => (h.metric ? trueNavLight(h, ...a) : units.navLight(h, ...a));
export const truss = (h, ...a) => (h.metric ? trueTruss(h, ...a) : units.truss(h, ...a));
export const drumPlates = (h, ...a) => (h.metric ? trueDrumPlates(h, ...a) : units.drumPlates(h, ...a));
export const drum = (h, ...a) => (h.metric ? trueDrum(h, ...a) : units.drum(h, ...a));
export const solarWing = (h, ...a) => (h.metric ? trueSolarWing(h, ...a) : units.solarWing(h, ...a));
export const turret = (h, ...a) => (h.metric ? trueTurret(h, ...a) : units.turret(h, ...a));
