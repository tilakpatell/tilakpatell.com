// The winged RV's two pictures (scripts/build-rv.mjs): the body's atlas and
// the wings', each painted once as colour, height, roughness, metal and
// occlusion (./kit.mjs's painter). Where things are on the body (the
// windows, the door, the stripes) is ./plan.mjs's, shared with the geometry.

import { painter, region } from './kit.mjs';
import { ARCH, AXLE_Y, DOOR, STRIPES, WHEELS, WINDOWS, WING } from './plan.mjs';

export const BODY_PX = 4096;
export const WING_PX = 2048;
export const MAP_PX = 8192; // every map of both atlases, as written (the atlases are laid out at the sizes above and painted as vectors)

const CREAM = '#e6dec9';
const LOWER = '#d3c7ab';
const GLASS = '#0d1117';
const RUBBER = '#141416';

// ── the body's atlas ──
const R = (x, y, w, h) => ({ x, y, w, h });
export const A = {
  left: region(R(0, 0, 4096, 1130), -4.85, 4.85, 0.38, 3.06),
  right: region(R(0, 1130, 4096, 1130), -4.85, 4.85, 0.38, 3.06),
  roof: region(R(0, 2260, 4096, 1056), -4.85, 4.85, -1.25, 1.25),
  front: region(R(0, 3316, 760, 780), -1.25, 1.25, 0.38, 3.06),
  rear: region(R(760, 3316, 760, 780), -1.25, 1.25, 0.38, 3.06),
  tyre: region(R(1520, 3316, 520, 520), -0.45, 0.45, -0.45, 0.45),
  tread: region(R(2040, 3316, 1024, 150), 0, 1, 0, 1),
  ac: region(R(3070, 3316, 520, 380), -0.55, 0.55, -0.4, 0.4),
  awning: region(R(2040, 3470, 1024, 120), 0, 1, 0, 1),
};
const SW = {};
['chrome', 'rubber', 'black', 'alu', 'steel', 'red', 'amber', 'white', 'glass', 'under', 'shroud', 'plate', 'mirror', 'rust', 'seat', 'wood', 'inner', 'curtain', 'dash', 'floor'].forEach((k, i) => (SW[k] = R(1530 + (i % 10) * 104, 3850 + Math.floor(i / 10) * 104, 96, 96)));
export const SWATCH = SW;
const LOOKS = {
  chrome: { c: '#d9dce0', r: 0.16, m: 1 },
  rubber: { c: RUBBER, r: 0.9, m: 0 },
  black: { c: '#1b1c1f', r: 0.55, m: 0 },
  alu: { c: '#aeb2b6', r: 0.38, m: 1 },
  steel: { c: '#6f7175', r: 0.5, m: 1 },
  red: { c: '#b3121a', r: 0.18, m: 0 },
  amber: { c: '#e08a12', r: 0.18, m: 0 },
  white: { c: '#f2f0e8', r: 0.15, m: 0 },
  glass: { c: GLASS, r: 0.06, m: 0 },
  under: { c: '#1d1b19', r: 0.85, m: 0.2 },
  shroud: { c: '#dedacd', r: 0.55, m: 0 },
  plate: { c: '#8b8d90', r: 0.45, m: 1 },
  mirror: { c: '#9fb0c0', r: 0.04, m: 1 },
  rust: { c: '#6b3d22', r: 0.85, m: 0.3 },
  // the inside, seen through the glass
  seat: { c: '#6b4a2e', r: 0.8, m: 0 },
  wood: { c: '#7a5232', r: 0.5, m: 0 },
  inner: { c: '#b9a888', r: 0.8, m: 0 },
  curtain: { c: '#9a8a6c', r: 0.9, m: 0 },
  dash: { c: '#5a4632', r: 0.6, m: 0 },
  floor: { c: '#4a3d30', r: 0.9, m: 0 },
};

function glass(p, x, y, w, h, rx) {
  p.rect(x - 14, y - 10, w + 28, h + 34, { a: 0.55, c: '#3a3226', o: 0.35, blur: 12 }, rx); // the frame's shade and the grime it holds
  p.rect(x, y, w, h, { c: p.gradient([[0, '#27323d'], [0.45, GLASS], [1, '#06080b']]), h: 0.4, r: 0.06, m: 0, a: 1 }, rx);
  p.rect(x + w * 0.04, y + h * 0.06, w * 0.5, h * 0.3, { c: p.gradient([[0, '#8fa6bd', 0.3], [1, '#8fa6bd', 0]], 0, 0, 1, 1), blur: 6 }, rx); // the sky in it
}
// curtains half drawn behind a window
function curtains(p, x, y, w, h) {
  for (const [fx, fw] of [[0, 0.2], [0.82, 0.18]]) {
    p.rect(x + w * fx, y + 3, w * fw, h - 6, { c: '#8b7a5e', o: 0.55 });
    for (let i = 1; i < 5; i++) p.line(x + w * (fx + (fw * i) / 5), y + 4, x + w * (fx + (fw * i) / 5), y + h - 4, 2, { c: '#3d3323', o: 0.45 });
  }
}

function side(p, G, right) {
  const { X, Y, k, R: r } = G;
  p.clip(r);
  const W = (m) => m * k;
  p.rect(r.x, r.y, r.w, r.h, { c: CREAM, h: 0.5, r: 0.3, m: 0, a: 1 }); // (gelcoat: glossier than house paint)
  // the lower panels: ribbed aluminium, a shade darker, with the lockers in them
  p.rect(r.x, Y(1.1), r.w, Y(0.38) - Y(1.1), { c: LOWER, r: 0.4 });
  for (let y = 0.44; y < 1.09; y += 0.036) p.line(r.x, Y(y), r.x + r.w, Y(y), 3.2, { h: 0.36, c: '#6b5f48', o: 0.22 });
  for (const [x0, x1] of right ? [[-1.9, -0.9], [-0.7, 0.6], [0.8, 1.6], [3.1, 4.1]] : [[-2.6, -1.5], [-1.3, -0.1], [0.1, 1.3], [3.1, 3.8], [3.95, 4.5]]) {
    p.rect(X(x0), Y(1.03), W(x1 - x0), Y(0.5) - Y(1.03), { h: 0.22, c: '#2a241b', o: 0.55, stroke: 3 }, 6);
    p.rect(X(x0) + 3, Y(1.03) + 3, W(x1 - x0) - 6, Y(0.5) - Y(1.03) - 6, { h: 0.56, stroke: 3 }, 6);
    p.rect(X((x0 + x1) / 2) - 16, Y(0.97), 32, 11, { c: '#c9ccd0', r: 0.2, m: 1, h: 0.75 }, 3); // the latch
    p.circle(X((x0 + x1) / 2), Y(0.97) + 5.5, 3, { c: '#1a1a1a', h: 0.4 });
  }
  // the stripes
  for (const [y0, y1, c] of STRIPES) p.rect(r.x, Y(y1), r.w, Y(y0) - Y(y1), { c, r: 0.32 });
  // the skin's seams, riveted
  for (let x = -4.2; x < 4.8; x += 1.22) {
    p.seam(X(x), Y(3.0), X(x), Y(1.13));
    p.rivets(X(x) + 7, Y(2.98), X(x) + 7, Y(1.15), 30, 2);
  }
  p.seam(r.x, Y(2.74), r.x + r.w, Y(2.74), 2);
  p.rivets(r.x + 10, Y(2.74) - 7, r.x + r.w - 10, Y(2.74) - 7, 34, 1.8);
  // the wheel arches' shade
  for (const xw of WHEELS) p.circle(X(xw), Y(AXLE_Y), W(ARCH + 0.06), { a: 0.5, c: '#2b241a', o: 0.5, blur: 14, stroke: 26 });
  // the windows
  for (const [x, y, w, h] of WINDOWS[right ? 'right' : 'left']) {
    glass(p, X(x - w / 2), Y(y + h / 2), W(w), W(h), 16);
    if (w > 0.6 && x > -3.5) curtains(p, X(x - w / 2), Y(y + h / 2), W(w), W(h));
    for (let i = 0; i < 7; i++) {
      const sx = X(x - w / 2 + w * (0.06 + 0.145 * i));
      p.rect(sx, Y(y - h / 2) + 14, 7 + 5 * (i % 3), W(0.3 + 0.16 * ((i * 7) % 4)), { c: p.gradient([[0, '#43382a', 0.5], [1, '#43382a', 0]]), blur: 3 }); // the rain's streaks under it
    }
  }
  if (right) {
    // the door: its seam, its window, the bullet holes and the tape over them
    const [x0, x1, y0, y1] = DOOR;
    p.rect(X(x0), Y(y1), W(x1 - x0), Y(y0) - Y(y1), { c: '#e2d9c2', o: 0.6 }, 10);
    p.rect(X(x0), Y(y1), W(x1 - x0), Y(y0) - Y(y1), { h: 0.16, c: '#241e16', o: 0.7, stroke: 4, a: 0.7 }, 10);
    for (const [y0s, y1s, c] of STRIPES) if (y0s > y0) p.rect(X(x0) + 4, Y(y1s), W(x1 - x0) - 8, Y(y0s) - Y(y1s), { c });
    const holes = [[0.2, 1.98], [0.48, 1.9], [0.34, 1.72], [0.56, 1.63], [0.16, 1.6]];
    holes.forEach(([fx, y], i) => {
      const hx = X(x0 + (x1 - x0) * fx);
      p.circle(hx, Y(y), 12, { h: 0.38, c: '#5c5140', o: 0.5, blur: 2 });
      p.circle(hx, Y(y), 6, { c: '#0a0a0a', h: 0.1, r: 0.9 });
      if (i % 2 === 0) p.put('rect', `x="${hx - 34}" y="${Y(y) - 17}" width="68" height="34" transform="rotate(${-14 + i * 9} ${hx} ${Y(y)})"`, { c: '#8e9296', r: 0.5, h: 0.58, m: 0 });
    });
  }
  // years in the desert: the sun's fade down from the roof and in patches on the stripes, chalk on the gelcoat,
  // scuffs and chips, and the dust a dry road leaves on everything below the belt
  p.rect(r.x, Y(3.06), r.w, Y(1.9) - Y(3.06), { c: p.gradient([[0, '#fff6e2', 0.2], [1, '#fff6e2', 0]]) });
  for (let i = 0; i < 26; i++) {
    const [y0, y1] = STRIPES[i % 3];
    p.put('ellipse', `cx="${r.x + ((i * 0.618034) % 1) * r.w}" cy="${Y((y0 + y1) / 2)}" rx="${90 + (i % 5) * 60}" ry="${26 + (i % 3) * 8}"`, { c: '#e2d6bd', o: 0.13 + 0.1 * ((i * 0.37) % 1), r: 0.55, blur: 6 });
  }
  for (let i = 0; i < 70; i++) {
    const x = r.x + ((i * 0.754877) % 1) * r.w;
    const y = Y(0.6 + ((i * 0.569840) % 1) * 2.3);
    const l = 14 + ((i * 0.31) % 1) * 70;
    const a = ((i * 0.43) % 1) * 0.5 - 0.25;
    p.line(x, y, x + l * Math.cos(a), y + l * Math.sin(a), 1.2 + (i % 3) * 0.5, { c: i % 4 ? '#8e8068' : '#f1ead9', o: 0.45, h: 0.44, r: 0.7 });
  }
  for (let i = 0; i < 40; i++) p.circle(r.x + ((i * 0.3247) % 1) * r.w, Y(0.5 + ((i * 0.8191) % 1) * 2.4), 2 + (i % 4), { c: '#b9b2a2', o: 0.6, h: 0.38, r: 0.8 }); // chips, down to the primer
  for (let i = 0; i < 30; i++) p.circle(r.x + ((i * 0.4142) % 1) * r.w, Y(0.45 + ((i * 0.7321) % 1) * 0.75), 40 + (i % 6) * 26, { c: '#a98f66', o: 0.16, r: 0.9, blur: 18 }); // dust, caked low
  p.rect(r.x, Y(1.95), r.w, Y(0.38) - Y(1.95), { c: p.gradient([[0, '#b39a72', 0], [0.55, '#b39a72', 0.1], [1, '#a08458', 0.34]]), r: 0.75 });
  // the dirt: thrown up from the road, and the roof's run-off
  p.rect(r.x, Y(1.25), r.w, Y(0.38) - Y(1.25), { c: p.gradient([[0, '#5d4b33', 0], [0.6, '#5d4b33', 0.22], [1, '#4a3a26', 0.6]]) });
  p.rect(r.x, Y(3.06), r.w, 60, { c: p.gradient([[0, '#57493a', 0.4], [1, '#57493a', 0]]) });
  for (let i = 0; i < 46; i++) {
    const x = r.x + ((i * 0.6180339) % 1) * r.w;
    p.rect(x, Y(3.02), 5 + (i % 4) * 3, W(0.25 + 0.5 * ((i * 0.37) % 1)), { c: p.gradient([[0, '#4f4332', 0.3], [1, '#4f4332', 0]]), blur: 2.5 });
  }
  for (let i = 0; i < 16; i++) p.circle(X(-4.5 + ((i * 0.713) % 1) * 9), Y(0.45 + ((i * 0.29) % 1) * 0.6), 9 + (i % 5) * 5, { c: '#7a4322', o: 0.3, r: 0.85, blur: 5 }); // rust
  // where the wing's plate is bolted on
  p.rect(X(WING.x0 - 0.15), Y(WING.y + 0.32), W(WING.chord + 0.3), W(0.6), { a: 0.6, c: '#2b241a', o: 0.3, blur: 16 });
}

function roof(p, G) {
  const { X, Y, R: r } = G;
  p.clip(r);
  p.rect(r.x, r.y, r.w, r.h, { c: '#d9d2bf', h: 0.5, r: 0.72, m: 0, a: 1 });
  for (let x = -3.6; x < 4.8; x += 1.22) {
    p.seam(X(x), r.y, X(x), r.y + r.h, 4);
    p.line(X(x) + 9, r.y, X(x) + 9, r.y + r.h, 5, { h: 0.6, c: '#efe9da', o: 0.35 }); // the sealant's bead
  }
  for (let i = 0; i < 110; i++) p.circle(r.x + ((i * 0.6180339) % 1) * r.w, r.y + ((i * 0.3819) % 1) * r.h, 30 + (i % 7) * 22, { c: i % 3 ? '#6e6250' : '#8d806a', o: 0.17, blur: 22 });
  for (let i = 0; i < 50; i++) p.rect(r.x + ((i * 0.7548) % 1) * r.w, r.y + ((i * 0.5698) % 1) * r.h, 6 + (i % 4) * 4, 60 + (i % 5) * 50, { c: '#5a4d3a', o: 0.22, blur: 4 }); // where the rain pools and runs to the gutters
  for (const [x, z, w, d] of [[0.6, 0, 1.2, 0.85], [-2.2, 0, 0.5, 0.5], [2.6, 0.3, 0.5, 0.5]]) p.rect(X(x - w / 2), Y(z + d / 2), (w * r.w) / 9.7, (d * r.w) / 9.7, { a: 0.4, c: '#3b3327', o: 0.5, blur: 18 }, 10);
  p.rect(r.x, r.y, r.w, 40, { c: p.gradient([[0, '#4f4332', 0.45], [1, '#4f4332', 0]]) });
  p.rect(r.x, r.y + r.h - 40, r.w, 40, { c: p.gradient([[0, '#4f4332', 0], [1, '#4f4332', 0.45]]) });
}

function ends(p, G, front) {
  const { X, Y, k, R: r } = G;
  const KY = r.h / 2.68;
  p.clip(r);
  p.rect(r.x, r.y, r.w, r.h, { c: CREAM, h: 0.5, r: 0.3, m: 0, a: 1 });
  p.rect(r.x, Y(1.1), r.w, Y(0.38) - Y(1.1), { c: LOWER, r: 0.4 });
  for (const [y0, y1, c] of STRIPES) if (front || y1 < 1.7) p.rect(r.x, Y(y1), r.w, Y(y0) - Y(y1), { c, r: 0.32 });
  if (front) {
    // the windscreen, two panes in a rubber gasket, tinted along the top
    for (const s of [-1, 1]) {
      const x = s < 0 ? X(-1.1) : X(0.03);
      const w = 1.07 * k;
      p.rect(x - 7, Y(2.8) - 7, w + 14, Y(1.6) - Y(2.8) + 14, { c: RUBBER, r: 0.8, h: 0.62, a: 0.7 }, 20);
      p.rect(x, Y(2.8), w, Y(1.6) - Y(2.8), { c: p.gradient([[0, '#080a0d'], [0.22, '#1c2630'], [0.6, '#10161d'], [1, '#07090c']]), h: 0.42, r: 0.05, m: 0, a: 1 }, 14);
      p.rect(x + w * 0.1, Y(2.7), w * 0.55, (Y(1.6) - Y(2.8)) * 0.35, { c: p.gradient([[0, '#9db4cb', 0.32], [1, '#9db4cb', 0]], 0, 0, 1, 1), blur: 7 }, 10);
      p.rect(x + w * 0.2, Y(1.72), w * 0.55, 0.1 * KY, { c: '#3b3327', o: 0.5, blur: 3 }); // the dash behind it
    }
    // the grille and the lamps' panels
    p.rect(X(-0.56), Y(1.15), 1.12 * k, 0.33 * KY, { c: '#101114', h: 0.3, r: 0.6, a: 0.5 }, 6);
    for (const s of [-1, 1]) p.rect(X(s * 0.84) - 0.29 * k, Y(1.12), 0.58 * k, 0.34 * KY, { c: '#2a2b2f', h: 0.36, r: 0.5, a: 0.6 }, 8);
    p.rect(r.x, Y(0.78), r.w, 0.4 * KY, { a: 0.55, c: '#2b241a', o: 0.4, blur: 12 }); // the bumper's shade
    for (let i = 0; i < 90; i++) p.circle(r.x + ((i * 0.618) % 1) * r.w, Y(0.5 + ((i * 0.381) % 1) * 1.1), 1.5 + (i % 3), { c: '#2b2118', o: 0.5 }); // bugs and grit
  } else {
    p.rect(X(-0.66) - 7, Y(2.47) - 7, 1.32 * k + 14, 0.62 * KY + 14, { a: 0.6, c: '#3a3226', o: 0.35, blur: 9 }, 14);
    p.rect(X(-0.66), Y(2.47), 1.32 * k, 0.62 * KY, { c: p.gradient([[0, '#27323d'], [0.5, GLASS], [1, '#06080b']]), h: 0.4, r: 0.06, a: 1 }, 12);
    p.rect(X(-0.75), Y(1.08), 1.5 * k, 0.5 * KY, { h: 0.2, c: '#2a241b', o: 0.55, stroke: 3 }, 6); // the engine's hatch
    for (let y = 0.62; y < 1.04; y += 0.05) p.line(X(-0.6), Y(y), X(0.6), Y(y), 3, { h: 0.3, c: '#1a1612', o: 0.7 });
    p.rect(r.x, Y(1.6), r.w, 0.9 * KY, { c: p.gradient([[0, '#3d3226', 0], [1, '#2a221a', 0.5]]) }); // the exhaust's soot and the road's dust
  }
  for (let y = 0.44; y < 0.8; y += 0.036) p.line(r.x, Y(y), r.x + r.w, Y(y), 2.4, { h: 0.38, c: '#6b5f48', o: 0.2 });
  p.rect(r.x, Y(1.95), r.w, Y(0.38) - Y(1.95), { c: p.gradient([[0, '#b39a72', 0], [0.55, '#b39a72', 0.1], [1, '#a08458', 0.34]]), r: 0.75 });
  for (let i = 0; i < 24; i++) p.circle(r.x + ((i * 0.3247) % 1) * r.w, Y(0.5 + ((i * 0.8191) % 1) * 2.4), 1.5 + (i % 3), { c: '#b9b2a2', o: 0.6, h: 0.38 });
  p.rect(r.x, Y(3.06), r.w, 40, { c: p.gradient([[0, '#57493a', 0.4], [1, '#57493a', 0]]) });
}

function tyre(p, G) {
  const { X, Y, k, R: r } = G;
  const cx = X(0);
  const cy = Y(0);
  p.clip(r);
  p.rect(r.x, r.y, r.w, r.h, { c: RUBBER, h: 0.5, r: 0.88, m: 0, a: 1 });
  for (const rr of [0.4, 0.385, 0.29]) p.circle(cx, cy, rr * k, { h: 0.4, c: '#060606', o: 0.6, stroke: 2.5 });
  p.put('circle', `cx="${cx}" cy="${cy}" r="${0.345 * k}" stroke-dasharray="26 9 7 9 40 14"`, { h: 0.66, c: '#2c2c30', stroke: 15 }); // the sidewall's lettering
  p.circle(cx, cy, 0.262 * k, { c: '#c4c7cb', r: 0.3, m: 1, h: 0.56 });
  p.circle(cx, cy, 0.25 * k, { a: 0.6, c: '#55585c', o: 0.5, stroke: 10, blur: 4 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    p.put('ellipse', `cx="${cx + Math.cos(a) * 0.175 * k}" cy="${cy + Math.sin(a) * 0.175 * k}" rx="${0.034 * k}" ry="${0.05 * k}" transform="rotate(${(a * 180) / Math.PI + 90} ${cx + Math.cos(a) * 0.175 * k} ${cy + Math.sin(a) * 0.175 * k})"`, { c: '#0c0c0d', h: 0.25, r: 0.8, m: 0, a: 0.5 });
  }
  p.circle(cx, cy, 0.1 * k, { c: '#9a9da1', r: 0.4, m: 1, h: 0.6 });
  p.circle(cx, cy, 0.25 * k, { c: '#5a3a22', o: 0.22, blur: 9, stroke: 22 }); // brake dust and rust on the rim
}

export async function paintBody(traced = null, px = MAP_PX) {
  const p = painter(BODY_PX);
  side(p, A.left, false);
  side(p, A.right, true);
  roof(p, A.roof);
  ends(p, A.front, true);
  ends(p, A.rear, false);
  tyre(p, A.tyre);
  // the tread: blocks cut by grooves round it and sipes across
  const t = A.tread.R;
  p.clip(t);
  p.rect(t.x, t.y, t.w, t.h, { c: '#171718', h: 0.55, r: 0.92, m: 0, a: 1 });
  for (let i = 0; i < 64; i++) p.line(t.x + (i + 0.5) * 16, t.y, t.x + (i + 0.5) * 16 + (i % 2 ? 6 : -6), t.y + t.h, 4, { h: 0.2, c: '#050505', o: 0.8 });
  for (const v of [0.24, 0.5, 0.76]) p.line(t.x, t.y + t.h * v, t.x + t.w, t.y + t.h * v, 9, { h: 0.12, c: '#030303', o: 0.9 });
  p.rect(t.x, t.y, t.w, t.h, { c: '#6a5a44', o: 0.25 }); // dust
  // the air conditioner's shroud, from above
  const ac = A.ac;
  p.clip(ac.R);
  p.rect(ac.R.x, ac.R.y, ac.R.w, ac.R.h, { ...LOOKS.shroud, h: 0.5, a: 1 });
  for (let i = 0; i < 9; i++) p.rect(ac.X(-0.42), ac.Y(0.3) + i * 30, 0.3 * ac.k, 14, { c: '#1a1a1c', h: 0.2, r: 0.7 }, 5);
  for (let i = 0; i < 9; i++) p.rect(ac.X(0.12), ac.Y(0.3) + i * 30, 0.3 * ac.k, 14, { c: '#1a1a1c', h: 0.2, r: 0.7 }, 5);
  p.rect(ac.R.x, ac.R.y, ac.R.w, ac.R.h, { c: '#5b4e3b', o: 0.18, blur: 30, stroke: 70 });
  // the awning, rolled: striped canvas
  const aw = A.awning.R;
  p.clip(aw);
  p.rect(aw.x, aw.y, aw.w, aw.h, { c: '#cfc5aa', h: 0.5, r: 0.85, m: 0, a: 1 });
  for (let i = 0; i < 6; i++) p.rect(aw.x, aw.y + i * 20 + 4, aw.w, 8, { c: i % 2 ? '#8a5a34' : '#c9742b', o: 0.85 });
  for (let i = 0; i < 40; i++) p.line(aw.x + i * 26, aw.y, aw.x + i * 26 + 8, aw.y + aw.h, 2, { h: 0.42, c: '#40382a', o: 0.2 });
  p.clip();
  for (const [name, s] of Object.entries(SW)) p.rect(s.x - 4, s.y - 4, s.w + 8, s.h + 8, { ...LOOKS[name], h: 0.5, a: 1 });
  return p.render(px / BODY_PX, traced);
}

// ── the wings' atlas ──
export const WA = {
  top: region(R(0, 0, 2048, 640), 0, WING.span, 0, 1),
  bottom: region(R(0, 640, 2048, 640), 0, WING.span, 0, 1),
  nacelle: region(R(0, 1280, 1400, 500), 0, 1, 0, 1),
  pylon: region(R(1400, 1280, 640, 300), 0, 1, 0, 1),
};
const WS = {};
['chrome', 'steel', 'dark', 'red', 'green', 'paint', 'hot', 'blade', 'black'].forEach((k, i) => (WS[k] = R(1410 + (i % 6) * 104, 1600 + Math.floor(i / 6) * 104, 96, 96)));
export const WSWATCH = WS;
const WLOOKS = {
  chrome: { c: '#d5d8dc', r: 0.18, m: 1 },
  steel: { c: '#777a7e', r: 0.48, m: 1 },
  dark: { c: '#17181a', r: 0.7, m: 0.4 },
  red: { c: '#c81a1a', r: 0.15, m: 0 },
  green: { c: '#1fae4a', r: 0.15, m: 0 },
  paint: { c: CREAM, r: 0.45, m: 0 },
  hot: { c: '#4b3d35', r: 0.42, m: 1 },
  blade: { c: '#8d9197', r: 0.3, m: 1 },
  black: { c: '#151517', r: 0.6, m: 0 },
};

function wingFace(p, G, top) {
  const { X, R: r } = G;
  p.clip(r);
  const V = (f) => r.y + f * r.h; // f: 0 the leading edge … 1 the trailing
  p.rect(r.x, r.y, r.w, r.h, { c: top ? CREAM : '#d6cfbc', h: 0.5, r: 0.32, m: 0, a: 1 });
  // sheets of different batches
  for (const [s0, s1, f0, f1, c] of [[0.65, 1.3, 0.1, 0.62, '#d8cfb6'], [2.6, 3.25, 0.25, 0.72, '#ece6d6'], [3.9, 4.55, 0.02, 0.25, '#cfc6ae']]) p.rect(X(s0), V(f0), X(s1) - X(s0), V(f1) - V(f0), { c, o: 0.7 });
  // the bare leading edge
  p.rect(r.x, V(0), r.w, r.h * 0.045, { c: '#b4b8bc', r: 0.3, m: 1 });
  p.rivets(r.x + 12, V(0.055), r.x + r.w - 12, V(0.055), 22, 1.8);
  // the stripes, across the chord
  p.rect(X(1.75), r.y, X(2.02) - X(1.75), r.h, { c: '#6e4526', r: 0.46 });
  p.rect(X(2.08), r.y, X(2.2) - X(2.08), r.h, { c: '#c9742b', r: 0.46 });
  // the ribs and the spars, riveted
  for (let s = 0.65; s < WING.span - 0.2; s += 0.65) {
    p.seam(X(s), V(0.05), X(s), V(0.72), 2.4);
    p.rivets(X(s) + 6, V(0.07), X(s) + 6, V(0.7), 20, 1.8);
    p.rivets(X(s) - 6, V(0.07), X(s) - 6, V(0.7), 20, 1.8);
  }
  for (const f of [0.27, 0.6]) {
    p.seam(r.x, V(f), r.x + r.w, V(f), 2);
    p.rivets(r.x + 10, V(f) + 6, r.x + r.w - 10, V(f) + 6, 18, 1.8);
    p.rivets(r.x + 10, V(f) - 6, r.x + r.w - 10, V(f) - 6, 18, 1.8);
  }
  // the flap and the aileron: a gap along them, and between them
  p.line(X(0.12), V(0.73), X(WING.span - 0.35), V(0.73), 6, { h: 0.08, c: '#0b0b0b', o: 0.9, r: 0.9, a: 0.4 });
  for (const s of [0.12, 2.85, WING.span - 0.35]) p.line(X(s), V(0.73), X(s), V(1), 5, { h: 0.1, c: '#0b0b0b', o: 0.9, a: 0.5 });
  for (let s = 0.5; s < WING.span - 0.4; s += 0.5) p.rect(X(s) - 5, V(0.715), 10, 26, { c: '#8b8d90', r: 0.4, m: 1, h: 0.7 }, 2); // hinges
  if (top) {
    p.rect(X(0.02), V(0.3), X(0.62) - X(0.02), V(0.7) - V(0.3), { c: '#232325', r: 0.95, h: 0.56 }, 4); // the tread by the door
    for (let i = 0; i < 40; i++) p.circle(X(0.05 + ((i * 0.618) % 1) * 0.55), V(0.32 + ((i * 0.381) % 1) * 0.36), 2, { h: 0.7 });
  } else {
    // the jet's soot, the hydraulics' weep
    p.rect(X(WING.pod - 0.3), V(0.45), X(WING.pod + 0.3) - X(WING.pod - 0.3), r.h * 0.55, { c: p.gradient([[0, '#1b1612', 0], [1, '#1b1612', 0.7]]), blur: 14 });
    for (let i = 0; i < 9; i++) p.rect(X(0.4 + i * 0.55), V(0.6), 6, r.h * (0.15 + 0.2 * ((i * 0.37) % 1)), { c: p.gradient([[0, '#3b2a18', 0.5], [1, '#3b2a18', 0]]), blur: 3 });
  }
  // streaks back from the rivet lines, and a patch or two
  for (let i = 0; i < 64; i++) p.rect(r.x + ((i * 0.618) % 1) * r.w, V(0.06 + 0.5 * ((i * 0.27) % 1)), 4 + (i % 3) * 2, r.h * (0.1 + 0.25 * ((i * 0.41) % 1)), { c: p.gradient([[0, '#4f4332', 0.4], [1, '#4f4332', 0]]), blur: 2.5 });
  for (let i = 0; i < 36; i++) p.circle(r.x + ((i * 0.3247) % 1) * r.w, V(((i * 0.8191) % 1)), 3 + (i % 4), { c: '#aeb2b6', o: 0.7, h: 0.4, r: 0.35, m: 1 }); // paint chipped to the metal
  for (let i = 0; i < 18; i++) p.circle(r.x + ((i * 0.4142) % 1) * r.w, V(((i * 0.7321) % 1)), 40 + (i % 5) * 30, { c: '#a98f66', o: 0.14, r: 0.85, blur: 16 });
  const [ps, pf] = top ? [3.45, 0.34] : [1.2, 0.36];
  p.rect(X(ps), V(pf), 120, 84, { c: '#a9adb1', r: 0.36, m: 1, h: 0.6 }, 4);
  for (const [dx, dy] of [[8, 8], [112, 8], [8, 76], [112, 76], [60, 8], [60, 76]]) p.circle(X(ps) + dx, V(pf) + dy, 3.2, { h: 0.8, c: '#55585c' });
  p.rect(r.x, V(0.82), r.w, r.h * 0.18, { c: p.gradient([[0, '#55493a', 0], [1, '#55493a', 0.3]]) });
}

export async function paintWing(traced = null, px = MAP_PX) {
  const p = painter(WING_PX);
  wingFace(p, WA.top, true);
  wingFace(p, WA.bottom, false);
  // the jet's pod, unrolled: its length across, round it down
  const n = WA.nacelle.R;
  p.clip(n);
  p.rect(n.x, n.y, n.w, n.h, { c: '#cfcfc8', h: 0.5, r: 0.4, m: 0, a: 1 });
  p.rect(n.x, n.y, n.w * 0.07, n.h, { c: '#c9ccd0', r: 0.14, m: 1 }); // the polished lip
  p.rect(n.x + n.w * 0.8, n.y, n.w * 0.2, n.h, { c: p.gradient([[0, '#7b6a58'], [0.5, '#4a3f3a'], [1, '#2c2a2c']], 0, 0, 1, 0), r: 0.42, m: 1 }); // the hot end, blued
  for (const f of [0.07, 0.34, 0.62, 0.8]) {
    p.seam(n.x + n.w * f, n.y, n.x + n.w * f, n.y + n.h, 2.4);
    p.rivets(n.x + n.w * f + 7, n.y + 6, n.x + n.w * f + 7, n.y + n.h - 6, 17, 1.8);
  }
  p.rect(n.x + n.w * 0.2, n.y, n.w * 0.022, n.h, { c: '#b3121a' }); // where the fan turns
  for (const v of [0.12, 0.62]) {
    p.rect(n.x + n.w * 0.38, n.y + n.h * v, n.w * 0.2, n.h * 0.2, { h: 0.22, c: '#2a241b', o: 0.6, stroke: 2.5 }, 8); // a cowl door
    for (const u of [0.4, 0.48, 0.56]) p.circle(n.x + n.w * u, n.y + n.h * (v + 0.2) - 9, 4, { c: '#55585c', h: 0.75, m: 1 });
  }
  for (let i = 0; i < 26; i++) p.rect(n.x + n.w * (0.1 + 0.6 * ((i * 0.618) % 1)), n.y + ((i * 0.381) % 1) * n.h, n.w * (0.1 + 0.2 * ((i * 0.3) % 1)), 4 + (i % 3) * 2, { c: p.gradient([[0, '#3b2a18', 0.4], [1, '#3b2a18', 0]], 0, 0, 1, 0), blur: 2.5 }); // oil, blown back
  const y = WA.pylon.R;
  p.clip(y);
  p.rect(y.x, y.y, y.w, y.h, { c: '#c9c6ba', h: 0.5, r: 0.45, m: 0, a: 1 });
  p.rect(y.x + 14, y.y + 14, y.w - 28, y.h - 28, { h: 0.25, c: '#2a241b', o: 0.5, stroke: 2.5 }, 6);
  p.rivets(y.x + 26, y.y + 26, y.x + y.w - 26, y.y + 26, 20, 2);
  p.rivets(y.x + 26, y.y + y.h - 26, y.x + y.w - 26, y.y + y.h - 26, 20, 2);
  p.clip();
  for (const [name, s] of Object.entries(WS)) p.rect(s.x - 4, s.y - 4, s.w + 8, s.h + 8, { ...WLOOKS[name], h: 0.5, a: 1 });
  return p.render(px / WING_PX, traced);
}
