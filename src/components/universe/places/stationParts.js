// What a generated station is put together from: its parts, each built
// hard-surfaced from lib/three/hull's shapes, in a station's own units (a
// station is about a hundred of them across; stationPlans.js fits it to the
// map). Pure, as the hull's builder is.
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

const lin = (hex) => {
  const c = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((v) => v / 255);
  return c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
};
const times = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

export const PAINT = Object.freeze({
  white: lin(0xf0f1ec),
  bone: lin(0xcfcabb),
  graphite: lin(0x3a3e45),
  steel: lin(0x8a9098),
  dark: lin(0x24262b),
  teal: lin(0x1f8f88),
  amber: lin(0xd98a1e),
  red: lin(0xa8281e),
  hazard: lin(0xe0b020),
  rust: lin(0x8a5a3c),
  olive: lin(0x6f7460),
  navy: lin(0x2c3a52),
  violet: lin(0x5e4494), // (the Curve's: its stations painted like toys)
  orange: lin(0xe0702a),
  cream: lin(0xe8dec4),
});
// what gives light, in the scene's own units: over the bloom's threshold where it should flare
export const LIGHT = Object.freeze({
  window: times(lin(0xffe2b0), 3.2),
  cool: times(lin(0xcfe8ff), 3.6),
  strip: times(lin(0xdff0ff), 7),
  flood: times(lin(0xfff1d6), 9),
  red: times(lin(0xff3020), 8),
  green: times(lin(0x30ff60), 6),
  white: times(lin(0xffffff), 9),
  amber: times(lin(0xffa030), 7),
  forge: times(lin(0xff6a1a), 6),
  grow: times(lin(0x7dff8a), 2.4),
  lime: times(lin(0xb6ff6a), 5), // (the Curve's own light)
});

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

// A rack of cargo boxes nx by ny by nz, in a frame: each ribbed, banded in its own colour, one in a few with a lamp.
export function cargoRack(h, [nx, ny, nz], { box = [3.2, 3, 4.4], gap = 0.5, colors = [PAINT.bone, PAINT.steel, PAINT.teal, PAINT.amber] } = {}) {
  const [bx, by, bz] = box;
  const [W, H, D] = [nx * (bx + gap) + gap, ny * (by + gap) + gap, nz * (bz + gap) + gap];
  // the frame: posts at the corners, rails round each tier
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) h.beam('worn', [(sx * W) / 2, -H / 2, (sz * D) / 2], [(sx * W) / 2, H / 2, (sz * D) / 2], 0.22, { square: true, color: PAINT.steel });
  for (let j = 0; j <= ny; j++) {
    const y = -H / 2 + j * (by + gap) + gap / 2 - 0.1;
    for (const s of [-1, 1]) {
      h.beam('worn', [-W / 2, y, (s * D) / 2], [W / 2, y, (s * D) / 2], 0.16, { square: true, color: PAINT.steel });
      h.beam('worn', [(s * W) / 2, y, -D / 2], [(s * W) / 2, y, D / 2], 0.16, { square: true, color: PAINT.steel });
    }
  }
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++)
      for (let k = 0; k < nz; k++) {
        if (h.rand() < 0.1) continue; // (a slot stands empty now and then)
        const c = colors[Math.floor(h.rand() * colors.length)];
        const at = [-W / 2 + gap + bx / 2 + i * (bx + gap), -H / 2 + gap + by / 2 + j * (by + gap), -D / 2 + gap + bz / 2 + k * (bz + gap)];
        h.at(at, null, (q) => {
          q.box('worn', [bx, by, bz], { bevel: 0.12, color: c });
          q.fine((f) => {
            // ribs down its long sides, a dark band at each end, its latch plate
            for (const s of [-1, 1]) {
              for (let r = 0; r < 5; r++) f.at([s * (bx / 2 + 0.03), 0, -bz / 2 + (bz * (r + 0.5)) / 5], null, (m) => m.box('worn', [0.08, by * 0.84, 0.22], { bevel: 0.03, color: [c[0] * 0.8, c[1] * 0.8, c[2] * 0.8] }));
              f.at([0, 0, s * (bz / 2 - 0.3)], null, (m) => m.box('dark', [bx + 0.06, by + 0.06, 0.36], { bevel: 0.05, color: PAINT.graphite }));
            }
            f.at([0, -by * 0.1, bz / 2 + 0.02], null, (m) => m.box('worn', [bx * 0.22, by * 0.3, 0.06], { bevel: 0.02, color: PAINT.steel }));
          });
          if (q.rand() < 0.3) q.at([bx * 0.3, by * 0.3, bz / 2 + 0.06], null, (m) => m.box('glow', [0.22, 0.22, 0.05], { bevel: 0, color: LIGHT.amber }));
        });
      }
  return [W, H, D];
}

// A floodlight on a post up +y, its head turned to look along `aim` (a unit way, in the frame).
export function flood(h, height, aim = [0, -0.6, 0.8], { light = LIGHT.flood } = {}) {
  h.beam('dark', [0, 0, 0], [0, height, 0], 0.14, { seg: 8, color: PAINT.steel });
  const yaw = Math.atan2(aim[0], aim[2]);
  const pitch = -Math.asin(Math.max(-1, Math.min(1, aim[1])));
  h.at([0, height, 0], [pitch, yaw, 0], (q) => {
    q.box('dark', [1.5, 0.9, 0.5], { bevel: 0.08, color: PAINT.graphite });
    q.at([0, 0, 0.26], null, (g) => g.box('glow', [1.3, 0.7, 0.04], { bevel: 0, color: light }));
  });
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

// A pipe through the points given, with a collar at each join.
export function pipe(h, points, r = 0.4, { color = PAINT.bone } = {}) {
  for (let i = 0; i + 1 < points.length; i++) {
    h.beam('worn', points[i], points[i + 1], r, { seg: 12, color });
    h.at(points[i + 1], null, (q) => q.box('dark', [r * 2.6, r * 2.6, r * 2.6], { bevel: r * 0.5, color: PAINT.graphite }));
  }
}

// A bay in its own shell: four thick slabs round the room and one behind it, plated on the
// outside, the mouth at the frame's origin opening down +z. → its mouth, as bay's
export function bayHousing(h, { w = 20, hgt = 9, depth = 24, wall = 3, paint = PAINT.white, accent = PAINT.teal, strip = LIGHT.strip } = {}) {
  const [W, H] = [w + wall * 2, hgt + wall * 2];
  const zc = -depth / 2 - wall / 2;
  const D = depth + wall;
  const body = times(paint, 0.4);
  h.at([0, hgt / 2 + wall / 2, zc], null, (q) => q.box('plating', [W, wall, D], { bevel: 0.35, color: body }));
  h.at([0, -hgt / 2 - wall / 2, zc], null, (q) => q.box('plating', [W, wall, D], { bevel: 0.35, color: body }));
  for (const s of [-1, 1]) h.at([s * (w / 2 + wall / 2), 0, zc], null, (q) => q.box('plating', [wall, hgt, D], { bevel: 0.35, color: body }));
  h.at([0, 0, -depth - wall / 2], null, (q) => q.box('plating', [w, hgt, wall], { bevel: 0.2, color: body }));
  // its plates: the roof, the two sides and the floor's underside, and an accent stripe down each side
  h.at([0, H / 2, zc], [-Math.PI / 2, 0, 0], (p) => p.plates('plating', W - 1, D - 1, { min: 3.4, color: paint, lift: 0.3, thick: 0.14, gap: 0.2 }));
  h.at([0, -H / 2, zc], [Math.PI / 2, 0, 0], (p) => p.plates('plating', W - 1, D - 1, { min: 4.5, color: times(paint, 0.8), lift: 0.3, thick: 0.14, gap: 0.2 }));
  for (const s of [-1, 1])
    h.at([(s * W) / 2, 0, zc], [0, (s * Math.PI) / 2, 0], (p) => {
      p.plates('plating', D - 1, H - 1, { min: 3.4, color: paint, lift: 0.3, thick: 0.14, gap: 0.2 });
      p.at([0, H * 0.22, 0.34], null, (q) => q.box('plating', [D - 1.4, 0.5, 0.12], { bevel: 0.03, color: accent }));
      p.at([0, -H * 0.1, 0.36], null, (q) => windows(q, D * 0.7, 1.3, { cols: Math.round(D / 1), rows: 2, lit: 0.55 }));
    });
  // (the room a hair inside its shell, so its walls and the slabs behind them are never drawn at one depth)
  return bay(h, { w: w - 0.16, hgt: hgt - 0.16, depth: depth - 0.08, strip });
}

// A radiator on a boom out along +x: a frame of two rails, thin panels hung between them with a gap
// between each, its feed pipe along one rail.
export function radiator(h, len, hgt, { panels = Math.max(2, Math.round(len / 3.4)), color = PAINT.graphite } = {}) {
  for (const s of [-1, 1]) h.beam('worn', [0, (s * hgt) / 2, 0], [len, (s * hgt) / 2, 0], 0.16, { square: true, color: PAINT.steel });
  h.beam('worn', [0, hgt / 2 + 0.3, 0.1], [len, hgt / 2 + 0.3, 0.1], 0.1, { seg: 8, color: PAINT.bone });
  const w = len / panels;
  for (let i = 0; i < panels; i++)
    h.at([w * (i + 0.5), 0, 0], null, (q) => {
      q.box('dark', [w - 0.3, hgt - 0.3, 0.1], { bevel: 0.03, color });
      // (its fins: thin bars across each face, to catch the star)
      q.fine((f) => {
        for (let k = 0; k < 6; k++) for (const s of [-1, 1]) f.at([0, -hgt / 2 + 0.4 + ((hgt - 0.8) * k) / 5, s * 0.07], null, (m) => m.box('worn', [w - 0.5, 0.06, 0.04], { bevel: 0, color: PAINT.steel }));
      });
    });
  h.at([len, 0, 0], null, (q) => q.box('dark', [0.3, hgt + 0.5, 0.3], { bevel: 0.05, color: PAINT.graphite }));
}

// The way in to a bay: two booms out along +z from under its mouth (half `w` apart), a lamp every
// few units along each, which blink, and a steady amber one at each boom's end.
export function approach(h, w, len, { light = LIGHT.white } = {}) {
  for (const s of [-1, 1]) {
    const x = (s * w) / 2;
    h.beam('dark', [x, 0, 0], [x, 0, len], 0.2, { square: true, color: PAINT.graphite });
    h.fine((f) => f.beam('dark', [x, 0, len * 0.5], [x * 0.9, -1.6, 0], 0.1, { seg: 5, color: PAINT.steel }));
    const n = Math.max(3, Math.round(len / 3));
    for (let i = 1; i <= n; i++) h.at([x, 0.3, (len * i) / n], null, (q) => q.box('blink', [0.3, 0.2, 0.3], { bevel: 0.04, color: light }));
    h.at([x, 0.3, len + 0.4], null, (q) => q.box('glow', [0.4, 0.3, 0.4], { bevel: 0.05, color: LIGHT.amber }));
  }
}

const TAU = Math.PI * 2;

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

// A wheel about y: a band w wide (out from the axis) and hgt deep at radius R, plated outside and
// in, windows round its rim, `spokes` to a hub of radius `hub`.
export function ringHab(h, R, w, hgt, { paint = PAINT.white, accent = PAINT.teal, spokes = 4, hub = 0, light = LIGHT.window, lit = 0.6 } = {}) {
  h.ring('plating', R, w, hgt, { seg: 64, color: times(paint, 0.4), bevel: Math.min(w, hgt) * 0.12 });
  const [ro, ri] = [R + w / 2, R - w / 2];
  const cols = Math.max(12, Math.round((TAU * ro) / 5));
  // the rim's plates over and under a window belt, the inner face's, the two flat faces'
  drumPlates(h, ro, -hgt / 2 + 0.3, -hgt * 0.14, { cols, rows: 1, color: paint });
  drumPlates(h, ro, hgt * 0.14, hgt / 2 - 0.3, { cols, rows: 1, color: paint });
  h.cyl('dark', ro + 0.03, hgt * 0.28 - 0.2, { seg: 64, color: PAINT.graphite, open: true, bevel: 0 });
  windowRing(h, ro + 0.05, 0, { n: Math.round((TAU * ro) / 1.05), hgt: Math.min(0.7, hgt * 0.16), light, lit });
  h.at([0, hgt * 0.14 + 0.3, 0], null, (q) => q.ring('plating', ro + 0.3, 0.2, 0.3, { seg: 64, color: accent }));
  for (const s of [-1, 1]) {
    // (a flat face: a course of plates laid as rings of arcs)
    const n = Math.max(12, Math.round((TAU * R) / 6));
    for (let i = 0; i < n; i++) {
      const t = 0.1 + h.rand() * 0.2;
      const k = 0.92 + h.rand() * 0.16;
      const a = (i / n) * TAU;
      const y0 = (s * hgt) / 2;
      const prof = s > 0
        ? [
            [ro - 0.5, y0 + t],
            [ri + 0.5, y0 + t],
          ]
        : [
            [ri + 0.5, y0 - t],
            [ro - 0.5, y0 - t],
          ];
      h.lathe('plating', prof, { seg: 3, arc: TAU / n - 0.16 / R, start: a, color: [paint[0] * k, paint[1] * k, paint[2] * k] });
    }
  }
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * TAU + TAU / (spokes * 2);
    const [sx, sz] = [Math.sin(a), Math.cos(a)];
    h.beam('worn', [sx * hub, 0, sz * hub], [sx * ri, 0, sz * ri], Math.min(1.6, hgt * 0.22), { square: true, color: PAINT.steel });
    h.fine((f) => {
      for (const y of [-1, 1]) f.beam('dark', [sx * hub, y * hgt * 0.3, sz * hub], [sx * ri, y * hgt * 0.12, sz * ri], 0.16, { seg: 6, color: PAINT.graphite });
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
        f.beam('dark', [Math.sin(a) * r1, y + len * 0.6, Math.cos(a) * r1], [Math.sin(a) * (r1 + 2 + h.rand() * 3), y + len * (0.6 + h.rand() * 0.5), Math.cos(a) * (r1 + 2 + h.rand() * 3)], 0.05, { seg: 5, color: PAINT.steel });
      }
    });
    y += len;
  }
  h.at([0, height + 0.3, 0], null, (q) => q.box('blink', [0.4, 0.5, 0.4], { bevel: 0.08, color: LIGHT.white }));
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
