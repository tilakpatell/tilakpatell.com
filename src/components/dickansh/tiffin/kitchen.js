// The Tiffin Room's kitchen, dressed as a working one is (./house.js builds
// the room; this fills it), in the HUD's cartoon style (./tiffin.css): teal
// cupboards under every worktop, their doors and drawers outlined in the
// HUD's chocolate, brass knobs, a rounded steel lip on each top; the steel
// hood over the burners, its red band, its lamps and its chimney; a warm
// ceiling; a steel rail of ladles, spatulas, a sieve and a
// tadka ladle hung over the back worktop; the spice shelf in the corner
// over it (jars of turmeric, chilli, dals and rice, steel dabbas); on the
// worktop between the burners the masala dabba open with its seven katoris,
// the dosa batter in its steel bucket with the ladle in it, the pressure
// cooker, a stack of plates and tumblers and the mixie for the chutneys; red
// rubber mats underfoot at the stations; on the wall by the pass the
// calendar and a framed picture under a marigold string; an exhaust fan high
// on the south wall; the blue water drum by the sink; and a saffron border
// along the top of the tiles, the HUD's colour (./tiffin.css). All of it on
// the house's kit: still, so one draw a material.
//
// dressKitchen(k, { steel, counter, brass, F, C, X1, Z0, Z1, MID, t, ktile, scan, low })
//   scan(mat, set, { scale }): lays a scanned set on one of its materials (./scans.js scanInto, the house's)

import * as THREE from 'three';
import { STATIONS, TIFFIN } from './plan';
import { tiledBox } from './scans';

const SPICES = [0xf2b51b, 0xd8301e, 0xf2c430, 0xfbf8ef, 0x8a6034, 0x3a2216, 0xe07f0a, 0x3e8a2a];

export function dressKitchen(k, { steel, counter, brass, F, C, X1, Z0, Z1, MID, t, ktile, scan = () => {}, low = false }) {
  const back = X1 - t - 0.02; // (the back wall's tiled face)
  const top = F + 0.92; // the worktops'
  const mat = (name, color, extra = {}) => k.mat(`tf-k-${name}`, { color, roughness: 0.55, ...extra });
  const dark = mat('dark', 0x2a2a2c, { roughness: 0.4, metalness: 0.4 });
  const saffron = mat('saffron', 0xf2a51b);
  const red = mat('red', 0xc81e2c);
  const rubber = mat('mat', 0x8a1e22, { roughness: 0.9 });
  const white = mat('white', 0xf6f4ee, { roughness: 0.4 });
  const blue = mat('blue', 0x2a6fd0, { roughness: 0.5 });
  const batter = mat('batter', 0xf2ead0, { roughness: 0.3 });
  // (the cupboards' paint: teal over sheet steel, the scan's scratches and wear under it; the body
  // between the doors a deeper teal, in the doors' shadow)
  const teal = mat('teal', 0x2fb0aa, { roughness: 1, metalness: 0.15 });
  const side = mat('tealside', 0x1d6e6a, { roughness: 1, metalness: 0.15 });
  const gap = mat('gap', 0x0f2624, { roughness: 0.9 });
  scan(teal, 'enamel');
  scan(side, 'enamel');
  const box = (m, [x0, x1, z0, z1], y0, y1) => k.add('box', m, { p: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], s: [x1 - x0, y1 - y0, z1 - z0] });
  // a box of a scanned material, its UVs in metres (the scan 2.5 m a repeat), each started at its own patch
  let patch = 0;
  const scanned = (m, [x0, x1, z0, z1], y0, y1) => {
    // (the scan's two seams run at a quarter and three quarters across: each door's window of it falls between them)
    const u0 = 0.3 + ((patch * 0.137) % 0.22) + (patch % 2) * 0.5;
    const v0 = (patch * 0.311) % 1;
    patch++;
    k.addGeo(tiledBox(x1 - x0, y1 - y0, z1 - z0, 2.5, [u0, v0]), m, { p: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2] });
  };

  // (the knobs and pulls: brass, handled, not polished: polished, the bins' lamp burnt the drawer
  // pull beside them into a glowing bar)
  const pull = mat('pull', 0xc49a48, { metalness: 1, roughness: 0.5 });
  // a door or drawer front w × h, panelled as a painted steel cupboard's is: a frame `rail` wide
  // with its edges eased, round a field sunk 6 mm; its UVs in metres over the scan's 2.5 m, each
  // its own patch; centred on `p`, its back on the body, its face turned out by `turn`
  const roundRect = (W, H, r, path = new THREE.Shape()) => {
    const [x, y] = [W / 2, H / 2];
    path.moveTo(-x + r, -y);
    path.lineTo(x - r, -y);
    path.quadraticCurveTo(x, -y, x, -y + r);
    path.lineTo(x, y - r);
    path.quadraticCurveTo(x, y, x - r, y);
    path.lineTo(-x + r, y);
    path.quadraticCurveTo(-x, y, -x, y - r);
    path.lineTo(-x, -y + r);
    path.quadraticCurveTo(-x, -y, -x + r, -y);
    return path;
  };
  const ease = low ? 0 : 0.004;
  const panel = (W, H, rail, p, turn) => {
    const u0 = 0.3 + ((patch * 0.137) % 0.22) + (patch % 2) * 0.5;
    const v0 = (patch * 0.311) % 1;
    patch++;
    const outer = roundRect(W - 2 * ease, H - 2 * ease, 0.01);
    outer.holes.push(roundRect(W - 2 * rail, H - 2 * rail, 0.006, new THREE.Path()));
    // (one bevel step and one segment a corner: at two metres they read as eased; three and two were 48k triangles more at the tawa)
    const bev = (d) => ({ depth: d, bevelEnabled: ease > 0, bevelThickness: ease, bevelSize: ease, bevelSegments: 1, curveSegments: 1 });
    const parts = [new THREE.ExtrudeGeometry(outer, bev(0.012)), new THREE.ExtrudeGeometry(roundRect(W - 2 * rail - 2 * ease + 0.002, H - 2 * rail - 2 * ease + 0.002, 0.004), bev(0.006))];
    for (const g of parts) {
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) / 2.5, v0 + uv.getY(i) / 2.5);
      g.translate(0, 0, ease);
      k.addGeo(g, teal, { p, r: [0, turn, 0] });
      g.dispose();
    }
  };

  // ── the cupboards under the worktops: an outline-dark body, a plinth set back,
  // teal doors and drawers standing just proud of it, brass knobs; a rounded
  // steel lip along each top's front ──
  const cupboard = ([x0, x1, z0, z1], face) => {
    // (face: the side the cook stands at, −x, +z or −z; `along` the front's run, `out` its normal)
    const alongX = face !== '-x';
    const [a, b] = alongX ? [x0, x1] : [z0, z1];
    const front = face === '-x' ? x0 : face === '+z' ? z1 : z0;
    const out = face === '+z' ? 1 : -1;
    const slab = (u0, u1, n0, n1, y0, y1, m, how = box) => how(m, alongX ? [u0, u1, Math.min(n0, n1), Math.max(n0, n1)] : [Math.min(n0, n1), Math.max(n0, n1), u0, u1], y0, y1);
    scanned(side, [x0, x1, z0, z1], F + 0.1, F + 0.88);
    slab(a, b, front - out * 0.002, front + out * 0.004, F + 0.1, F + 0.88, gap); // (what shows between the doors, in their shadow)
    slab(a, b, front - out * 0.08, front - out * 0.5, F, F + 0.1, gap);
    const n = Math.max(1, Math.round((b - a) / 0.55));
    const w = (b - a) / n;
    // (each door and drawer front panelled, its face away from the body: `turn` the yaw that faces it out)
    const turn = alongX ? (out > 0 ? 0 : Math.PI) : -Math.PI / 2;
    const at = (u, y) => (alongX ? [u, y, front + out * 0.006] : [front + out * 0.006, y, u]);
    for (let i = 0; i < n; i++) {
      const u0 = a + i * w + 0.006;
      const u1 = a + (i + 1) * w - 0.006;
      const mu = (u0 + u1) / 2;
      panel(u1 - u0, 0.59, 0.06, at(mu, F + 0.415), turn);
      panel(u1 - u0, 0.138, 0.032, at(mu, F + 0.791), turn);
      // (a knob by the door's free edge, the doors handed in pairs; a round bar on the drawer)
      const ku = i % 2 ? u0 + 0.06 : u1 - 0.06;
      const kn = front + out * 0.042;
      k.add('sphere', pull, { p: alongX ? [ku, F + 0.6, kn] : [kn, F + 0.6, ku], s: 0.034 });
      k.add('cyl', pull, { p: alongX ? [mu, F + 0.79, front + out * 0.05] : [front + out * 0.05, F + 0.79, mu], r: alongX ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0], s: [0.014, 0.15, 0.014] });
    }
    // (the floor in the plinth's shadow)
    if (alongX) k.shade((a + b) / 2, front + out * 0.05, b - a + 0.2, 0.5, 0, F + 0.004);
    else k.shade(front + out * 0.05, (a + b) / 2, 0.5, b - a + 0.2, 0, F + 0.004);
    // the lip: a steel roll along the top's front edge
    const lipN = front + out * 0.03;
    const lipU = (a + b) / 2;
    k.add('cyl', counter, { p: alongX ? [lipU, F + 0.9, lipN] : [lipN, F + 0.9, lipU], r: alongX ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0], s: [0.05, b - a + 0.04, 0.05] });
  };
  cupboard([X1 - t - 1.1, X1 - t, Z0 + t, 83.0], '-x');
  cupboard(STATIONS.steamer.box, '+z');
  cupboard(STATIONS.coffee.box, '-z');
  cupboard(TIFFIN.sink, '-z');

  // ── the hood over the burners: a smooth steel canopy (its side's profile,
  // swept along the wall), a red band round its front, lamps under it, its
  // chimney up to the ceiling ──
  {
    const z0 = 72.2;
    const z1 = 82.6;
    const y = F + 2.2;
    const shape = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(1.25, 0), new THREE.Vector2(1.25, 0.16), new THREE.Vector2(0.5, 0.62), new THREE.Vector2(0, 0.62)]);
    const bevel = 0.03;
    const geo = new THREE.ExtrudeGeometry(shape, { depth: z1 - z0 - 2 * bevel, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 1 });
    geo.rotateY(Math.PI); // (the profile's u out from the wall, −x; its sweep along −z)
    k.addGeo(geo, steel, { p: [X1 - t, y, z1 - bevel] });
    geo.dispose();
    const fx = X1 - t - 1.25 - bevel;
    box(mat('hoodred', 0xe2412f, { roughness: 0.45, emissive: 0x2a0806 }), [fx - 0.015, fx + 0.004, z0 + 0.02, z1 - 0.02], y + 0.02, y + 0.14);
    box(dark, [fx - 0.018, fx + 0.004, z0 + 0.02, z1 - 0.02], y + 0.14, y + 0.155);
    for (const kind of ['tawa', 'stove', 'fryer']) {
      const [x0, x1, s0, s1] = STATIONS[kind].box;
      k.add('cyl', k.glow('tf-k-hoodlamp', 0xffe2a8, 1.6), { p: [(x0 + x1) / 2, y - bevel - 0.006, (s0 + s1) / 2], s: [0.2, 0.012, 0.2] });
    }
    k.add('cyl', steel, { p: [X1 - t - 0.35, (y + 0.6 + C) / 2, 77.4], s: [0.44, C - y - 0.6, 0.44] });
    k.add('cyl', steel, { p: [X1 - t - 0.35, C - 0.04, 77.4], s: [0.56, 0.06, 0.56] });
  }

  // ── the kitchen's ceiling: warm distemper, under the house's own ──
  const kceiling = mat('ceiling', 0xfff3da, { roughness: 0.95, emissive: 0x16130d });
  scan(kceiling, 'ceiling', { scale: 0.3 });
  scanned(kceiling, [MID + t, X1 - t, Z0 + t, Z1 - t], C - 0.012, C - 0.002);

  // ── on the wall by the pass, past it: a steel shelf of big pots and a brass lota ──
  {
    const x = MID + t + 0.02;
    const y = F + 1.62;
    const [s0, s1] = [TIFFIN.pass[1] + 0.6, TIFFIN.swing[0] - 0.5];
    box(steel, [x, x + 0.34, s0, s1], y - 0.025, y);
    // (its pots made here on `low` only: above it they're Poly Haven's scanned pots, ./props.js)
    if (low) {
      for (const [z, r, h] of [
        [s0 + 0.35, 0.3, 0.26],
        [s0 + 0.95, 0.36, 0.3],
        [s0 + 1.6, 0.26, 0.2],
      ]) {
        k.add('cyl', steel, { p: [x + 0.18, y + h / 2, z], s: [r, h, r] });
        k.add('cyl', steel, { p: [x + 0.18, y + h + 0.01, z], s: [r * 1.06, 0.02, r * 1.06] });
      }
      k.add('sphere', brass, { p: [x + 0.18, y + 0.09, s1 - 0.4], s: [0.18, 0.17, 0.18] });
      k.add('cyl', brass, { p: [x + 0.18, y + 0.2, s1 - 0.4], s: [0.09, 0.07, 0.09] });
    }
    for (const z of [s0 + 0.15, s1 - 0.15]) box(steel, [x, x + 0.3, z - 0.015, z + 0.015], y - 0.2, y - 0.025);
  }

  // ── the utensil rail, under the hood, ladles hung from it ──
  const rx = back - 0.06;
  const ry = F + 1.68;
  k.add('cyl', steel, { p: [rx, ry, 77.4], r: [Math.PI / 2, 0, 0], s: [0.022, 9.6, 0.022] });
  for (let i = 0, z = 72.9; z < 82.2; z += 0.38, i++) {
    const kind = i % 4;
    const len = kind === 2 ? 0.3 : 0.38;
    k.add('cyl', steel, { p: [rx, ry - 0.03 - len / 2, z], s: [0.014, len, 0.014] });
    const at = [rx, ry - 0.04 - len, z];
    if (kind === 0) k.add('sphere', steel, { p: at, s: [0.1, 0.06, 0.1] }); // a ladle
    else if (kind === 1) k.add('box', steel, { p: at, s: [0.012, 0.12, 0.09] }); // a spatula
    else if (kind === 2) {
      // a sieve, its ring and its mesh
      k.add('cyl', steel, { p: at, r: [0, 0, Math.PI / 2], s: [0.16, 0.02, 0.16] });
      k.add('cyl', dark, { p: [rx - 0.004, at[1], z], r: [0, 0, Math.PI / 2], s: [0.14, 0.012, 0.14] });
    } else k.add('sphere', brass, { p: at, s: [0.08, 0.05, 0.08] }); // the tadka ladle, brass
  }

  // ── the spice shelf in the corner over the worktop ──
  const sz0 = 70.0;
  const sz1 = 72.3;
  for (const [n, y] of [
    [0, F + 1.72],
    [1, F + 2.06],
  ]) {
    k.add('box', steel, { p: [back - 0.13, y, (sz0 + sz1) / 2], s: [0.26, 0.025, sz1 - sz0] });
    for (let i = 0, z = sz0 + 0.14; z < sz1 - 0.1; z += 0.2, i++) {
      if ((i + n) % 3 === 2) {
        // a steel dabba, its lid
        k.add('cyl', steel, { p: [back - 0.13, y + 0.085, z], s: [0.15, 0.15, 0.15] });
        k.add('cyl', steel, { p: [back - 0.13, y + 0.165, z], s: [0.16, 0.015, 0.16] });
      } else {
        // a jar of something, its colour, a red lid
        const c = SPICES[(i * 3 + n * 5) % SPICES.length];
        k.add('cyl', mat(`spice${c}`, c, { roughness: 0.7 }), { p: [back - 0.13, y + 0.07, z], s: [0.11, 0.12, 0.11] });
        k.add('cyl', red, { p: [back - 0.13, y + 0.14, z], s: [0.115, 0.025, 0.115] });
      }
    }
  }

  // ── on the worktop, between the burners ──
  const mid = back - 0.42;
  // the masala dabba, open: a steel tin, seven katoris of colour in it
  {
    const z = (STATIONS.tawa.box[3] + STATIONS.stove.box[2]) / 2;
    k.add('cyl', steel, { p: [mid, top + 0.03, z], s: [0.26, 0.06, 0.26] });
    k.add('cyl', steel, { p: [mid + 0.2, top + 0.005, z + 0.06], s: [0.27, 0.01, 0.27] }); // its lid, off
    const spots = [[0, 0], ...Array.from({ length: 6 }, (_, i) => [Math.cos((i / 6) * Math.PI * 2) * 0.075, Math.sin((i / 6) * Math.PI * 2) * 0.075])];
    spots.forEach(([dx, dz], i) => k.add('cyl', mat(`spice${SPICES[i]}`, SPICES[i], { roughness: 0.7 }), { p: [mid + dx, top + 0.062, z + dz], s: [0.06, 0.01, 0.06] }));
  }
  // the dosa batter in its steel bucket, the ladle in it; the pressure cooker beside it
  {
    const z = 71.9;
    k.add('cyl', steel, { p: [mid, top + 0.15, z], s: [0.32, 0.3, 0.32] });
    k.add('cyl', batter, { p: [mid, top + 0.285, z], s: [0.3, 0.01, 0.3] });
    k.add('cyl', steel, { p: [mid + 0.06, top + 0.38, z + 0.03], r: [0.3, 0, -0.35], s: [0.018, 0.34, 0.018] });
    k.add('cyl', steel, { p: [mid - 0.05, top + 0.12, 70.9], s: [0.3, 0.24, 0.3] });
    k.add('cyl', steel, { p: [mid - 0.05, top + 0.25, 70.9], s: [0.24, 0.03, 0.24] });
    k.add('box', dark, { p: [mid - 0.05, top + 0.27, 71.12], s: [0.04, 0.03, 0.26] }); // its handle
    k.add('cyl', dark, { p: [mid - 0.05, top + 0.3, 70.9], s: [0.03, 0.06, 0.03] }); // the whistle
  }
  // plates stacked and tumblers between the stove and the fryer
  {
    const z = (STATIONS.stove.box[3] + STATIONS.fryer.box[2]) / 2;
    for (let i = 0; i < 9; i++) k.add('cyl', steel, { p: [mid + 0.05, top + 0.006 + i * 0.011, z - 0.12], s: [0.26, 0.009, 0.26] });
    for (let i = 0; i < 3; i++) k.add('cyl', steel, { p: [mid - 0.08 + i * 0.09, top + 0.05, z + 0.2], s: [0.07, 0.1, 0.07] });
  }
  // the mixie, its jar on it, at the far end of the worktop
  {
    const z = 82.62;
    k.add('box', white, { p: [mid, top + 0.07, z], s: [0.2, 0.14, 0.18] });
    k.add('cyl', steel, { p: [mid, top + 0.22, z], s: [0.14, 0.16, 0.14] });
    k.add('cyl', dark, { p: [mid, top + 0.31, z], s: [0.15, 0.025, 0.15] });
  }

  // ── red rubber mats underfoot, where the cook stands at each station ──
  for (const kind of ['tawa', 'stove', 'fryer']) {
    const [x, z] = STATIONS[kind].stand;
    k.add('box', rubber, { p: [x + 0.15, F + 0.006, z], s: [0.7, 0.012, 1.4] });
  }

  // ── on the wall by the pass: the calendar, and a framed picture under marigolds ──
  {
    const x = MID + t + 0.03;
    const z = 71.3;
    k.add('box', white, { p: [x, F + 1.75, z], s: [0.012, 0.55, 0.38] });
    k.add('box', red, { p: [x + 0.002, F + 1.98, z], s: [0.012, 0.09, 0.38] });
    for (let i = 0; i < 4; i++) k.add('box', mat('ink', 0x9a8a7a), { p: [x + 0.003, F + 1.86 - i * 0.09, z], s: [0.01, 0.01, 0.3] });
    const fz = 73.0;
    k.add('box', brass, { p: [x, F + 1.95, fz], s: [0.02, 0.5, 0.4] });
    k.add('box', mat('picture', 0x2a6fd0, { emissive: 0x0a1a3a }), { p: [x + 0.008, F + 1.95, fz], s: [0.012, 0.4, 0.3] });
    k.add('sphere', mat('halo', 0xffc21a, { emissive: 0x6a4a00 }), { p: [x + 0.012, F + 2.05, fz], s: [0.01, 0.14, 0.14] });
    for (let i = 0; i <= 8; i++) {
      const u = i / 8;
      k.add('sphere', saffron, { p: [x + 0.03, F + 2.22 - Math.sin(u * Math.PI) * 0.08, fz - 0.22 + u * 0.44], s: 0.045 });
    }
  }

  // ── the exhaust fan, high on the south wall ──
  {
    const z = Z0 + t + 0.03;
    const x = 37.4;
    const y = F + 2.6;
    k.add('cyl', white, { p: [x, y, z], r: [Math.PI / 2, 0, 0], s: [0.5, 0.04, 0.5] });
    k.add('cyl', dark, { p: [x, y, z + 0.02], r: [Math.PI / 2, 0, 0], s: [0.42, 0.02, 0.42] });
    for (let i = 0; i < 4; i++) k.add('box', steel, { p: [x, y, z + 0.035], r: [0, 0, (i * Math.PI) / 4], s: [0.38, 0.05, 0.01] });
    k.add('cyl', steel, { p: [x, y, z + 0.045], r: [Math.PI / 2, 0, 0], s: [0.08, 0.02, 0.08] });
  }

  // ── the blue water drum by the sink, a steel tumbler on its lid ──
  k.add('cyl', blue, { p: [37.1, F + 0.32, Z1 - t - 0.35], s: [0.42, 0.64, 0.42] });
  k.add('cyl', blue, { p: [37.1, F + 0.65, Z1 - t - 0.35], s: [0.3, 0.03, 0.3] });
  k.add('cyl', steel, { p: [37.1, F + 0.71, Z1 - t - 0.35], s: [0.07, 0.1, 0.07] });

  // ── a saffron border along the top of the kitchen's tiles ──
  const by = F + ktile;
  const lining = t + 0.035; // (just proud of the walls' tile lining)
  k.add('box', saffron, { p: [X1 - lining, by, (Z0 + Z1) / 2], s: [0.01, 0.08, Z1 - Z0 - 2 * t] });
  k.add('box', saffron, { p: [(MID + X1) / 2, by, Z0 + lining], s: [X1 - MID - 2 * t, 0.08, 0.01] });
  k.add('box', saffron, { p: [(MID + X1) / 2, by, Z1 - lining], s: [X1 - MID - 2 * t, 0.08, 0.01] });
}
