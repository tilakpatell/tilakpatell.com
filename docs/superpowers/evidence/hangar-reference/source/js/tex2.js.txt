// Room-specific surfaces: every room gets its own floor and wall so no two read alike.
import * as THREE from 'three';
import { PBR, rng, noiseField, FONT_M } from './tex.js';

const rgb = (r, g, b) => `rgb(${r | 0},${g | 0},${b | 0})`;
const tone = (hex, k) => { const c = new THREE.Color(hex); return rgb(c.r * 255 * k, c.g * 255 * k, c.b * 255 * k); };

/** Fine grain shared by every material: RG = normal, B = roughness/albedo variation. */
export function texDetail(S = 512, seed = 71) {
  const R = rng(seed), a = noiseField(S, seed, 32, 4, .62), b = noiseField(S, seed + 5, 8, 5, .55);
  const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#808080'; x.fillRect(0, 0, S, S); x.lineCap = 'round';
  for (let i = 0; i < 900; i++) { const px = R() * S, py = R() * S, an = R() * 6.283, l = 6 + R() * 60; x.strokeStyle = R() < .5 ? 'rgba(40,40,40,.35)' : 'rgba(215,215,215,.22)'; x.lineWidth = .6 + R() * .8; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(an) * l, py + Math.sin(an) * l); x.stroke(); }
  for (let i = 0; i < 500; i++) { x.fillStyle = 'rgba(30,30,30,.4)'; x.beginPath(); x.arc(R() * S, R() * S, .5 + R() * 1.3, 0, 7); x.fill(); }
  const d = x.getImageData(0, 0, S, S), D = d.data, H = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) H[i] = D[i * 4] / 255 * .5 + a[i] * .9;
  for (let y = 0; y < S; y++) for (let xx = 0; xx < S; xx++) {
    const i = y * S + xx, dx = (H[y * S + (xx + 1) % S] - H[y * S + (xx - 1 + S) % S]) * 2.2, dy = (H[((y - 1 + S) % S) * S + xx] - H[((y + 1) % S) * S + xx]) * 2.2;
    D[i * 4] = Math.max(0, Math.min(255, (-dx * .5 + .5) * 255)); D[i * 4 + 1] = Math.max(0, Math.min(255, (-dy * .5 + .5) * 255)); D[i * 4 + 2] = Math.max(0, Math.min(255, (b[i] * .6 + a[i] * .4) * 255)); D[i * 4 + 3] = 255;
  }
  x.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}

function ribs(p, x0, y0, w, h, n, col, r) {
  const pt = w / n;
  for (let k = 0; k < n; k++) {
    const x = x0 + k * pt;
    p.rect(x, y0, pt, h, { c: col, h: .5, r });
    p.rect(x + pt * .1, y0, pt * .8, h, { h: .64 }); p.rect(x + pt * .24, y0, pt * .52, h, { h: .76 }); p.rect(x + pt * .38, y0, pt * .24, h, { h: .82 });
    p.rect(x, y0, pt * .1, h, { c: '#000', a: .55, h: .2, r: .8 }); p.rect(x + pt * .9, y0, pt * .1, h, { c: '#000', a: .3 });
    p.rect(x + pt * .38, y0, pt * .16, h, { c: '#fff', a: .06 });
  }
}

// ------------------------------------------------------------------ promenade
/** Concourse wall: fluted composite above a dark rail band and a scuffed kick plate. */
export function texFluted(S, seed = 81) {
  const p = new PBR(S), R = rng(seed), u = S / 1024;
  p.base('#b3ada1', .5, .6, .02);
  ribs(p, 0, 0, S, S, 32, '#b9b3a6', .58);
  p.rect(0, 0, S, 9 * u, { c: '#b89455', h: .84, r: .24, m: 1 }); p.rect(0, 9 * u, S, 3 * u, { c: '#101012', h: .2, r: .7, m: .2 });
  p.scratches(R, 70, 10 * u, 90 * u, { c: '#d8d2c6', r: .7, a: .22 }, .8);
  p.noise({ c: .03, r: .07, h: .012 }, noiseField(S, seed, 8, 6));
  return p.build({ normal: 2.6 });
}
/** Dark terrazzo with brass divider strips; polished enough to mirror the ceiling lines. */
export function texTerrazzo(S, seed = 83) {
  const p = new PBR(S), R = rng(seed), u = S / 1024;
  p.base('#1f2126', .6, .13, .0);
  const cols = ['#a9a59b', '#807e78', '#5d5f66', '#a88a5c', '#b9b6ae', '#3b3d44', '#6f5f4e', '#4a4c53'];
  for (let k = 0; k < 5200; k++) {
    const x = R() * S, y = R() * S, r = (1.2 + R() * R() * 9) * u, n = 3 + Math.floor(R() * 4), a0 = R() * 6.283, col = cols[Math.floor(R() * cols.length)];
    for (const ox of [x < r * 2 ? S : 0, x > S - r * 2 ? -S : 0]) p.fill(c => { for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.283, rr = r * (.6 + R() * .5); c[i ? 'lineTo' : 'moveTo'](x + ox + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); }, { c: col, r: .09 + R() * .06, a: .9 });
  }
  for (const v of [0, S / 2]) { p.rect(v - 4 * u, 0, 8 * u, S, { c: '#b08f52', h: .64, r: .22, m: 1 }); p.rect(0, v - 4 * u, S, 8 * u, { c: '#b08f52', h: .64, r: .22, m: 1 }); }
  p.rect(S - 4 * u, 0, 4 * u, S, { c: '#b08f52', h: .64, r: .22, m: 1 }); p.rect(0, S - 4 * u, S, 4 * u, { c: '#b08f52', h: .64, r: .22, m: 1 });
  for (let k = 0; k < 26; k++) p.blob('R', R() * S, R() * S, (60 + R() * 200) * u, R() < .6 ? .06 : .3, .45);
  p.scratches(R, 90, 20 * u, 140 * u, { r: .34, a: .3 }, .7);
  p.noise({ c: .015, r: .03 }, noiseField(S, seed, 8, 5));
  return p.build({ normal: 1.0 });
}

// ------------------------------------------------------------------ bay A: Game Boy
/** A circuit board you walk on: solder mask, routed traces, vias, pads, silkscreen. */
export function texPCB(S, seed = 85) {
  const p = new PBR(S), R = rng(seed), u = S / 1024, g = 32 * u;
  p.base('#0b3523', .5, .17, .05);
  for (let k = 0; k < 9; k++) { const x = Math.floor(R() * 28) * g, y = Math.floor(R() * 28) * g, w = (3 + Math.floor(R() * 6)) * g, h = (2 + Math.floor(R() * 5)) * g; p.rect(x, y, w, h, { c: '#124a31', h: .56, r: .2 }); for (let yy = y + 6 * u; yy < y + h; yy += 12 * u) p.rect(x, yy, w, 2 * u, { c: '#0b3523', h: .5 }); }
  const trace = (x, y, len, w) => {
    const pts = [[x, y]]; let dir = Math.floor(R() * 4) * 2;
    for (let i = 0; i < len; i++) { const d = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]][dir], l = (1 + Math.floor(R() * 5)) * g; x += d[0] * l; y += d[1] * l; pts.push([x, y]); dir = (dir + (R() < .5 ? 1 : 7)) % 8; }
    for (const [ox, oy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) {
      p.line(c => { pts.forEach(([a, b], i) => c[i ? 'lineTo' : 'moveTo'](a + ox, b + oy)); }, w, { c: '#1f7a4e', h: .62, r: .15, cap: 'round' });
      for (const e of [pts[0], pts[pts.length - 1]]) { p.circle(e[0] + ox, e[1] + oy, w * 1.3, { c: '#d1ab55', h: .7, r: .22, m: 1 }); p.circle(e[0] + ox, e[1] + oy, w * .5, { c: '#050806', h: .2, r: .6, m: 0 }); }
    }
  };
  for (let k = 0; k < 46; k++) trace(Math.floor(R() * 32) * g, Math.floor(R() * 32) * g, 3 + Math.floor(R() * 5), (k % 5 === 0 ? 9 : 5) * u);
  for (let k = 0; k < 7; k++) {            // chip footprints
    const x = (2 + Math.floor(R() * 24)) * g, y = (2 + Math.floor(R() * 24)) * g, n = 4 + Math.floor(R() * 5), w = n * 14 * u + 8 * u;
    for (let i = 0; i < n; i++) for (const s of [0, 1]) { p.rect(x + i * 14 * u, y + s * (w * .6 + 18 * u), 8 * u, 18 * u, { c: '#c7cbd0', h: .66, r: .25, m: 1 }); }
    p.line(c => c.rect(x - 4 * u, y + 22 * u, w, w * .6 - 8 * u), 2 * u, { c: '#e8ecdf', h: .56, r: .5 });
    p.C.fillStyle = '#e8ecdf'; p.C.font = `600 ${15 * u}px ${FONT_M}`; p.C.fillText(['U3', 'U7', 'IC2', 'U12', 'Q4'][k % 5], x, y - 6 * u);
  }
  p.C.fillStyle = '#dfe6d4'; p.C.font = `600 ${15 * u}px ${FONT_M}`;
  for (let k = 0; k < 40; k++) {            // passives with silkscreen labels
    const x = R() * (S - 60 * u), y = 20 * u + R() * (S - 40 * u), v = R() < .5;
    p.rect(x, y, v ? 10 * u : 9 * u, v ? 9 * u : 10 * u, { c: '#c7cbd0', h: .66, r: .25, m: 1 }); p.rect(x + (v ? 20 : 0) * u, y + (v ? 0 : 20) * u, v ? 10 * u : 9 * u, v ? 9 * u : 10 * u, { c: '#c7cbd0', h: .66, r: .25, m: 1 });
    p.C.fillText((R() < .5 ? 'R' : 'C') + Math.floor(1 + R() * 98), x + 34 * u, y + 11 * u);
  }
  for (let x = 16 * u; x < S; x += 64 * u) for (const y of [14 * u, S - 14 * u]) { p.circle(x, y, 6 * u, { c: '#d1ab55', h: .7, r: .22, m: 1 }); p.circle(x, y, 2.4 * u, { c: '#050806', h: .2, m: 0 }); }
  p.line(c => c.rect(0, 0, S, S), 10 * u, { c: '#caa552', h: .68, r: .2, m: 1 }); p.line(c => c.rect(0, 0, S, S), 2 * u, { c: '#050806', h: .15, m: 0 });
  for (let k = 0; k < 24; k++) p.blob('R', R() * S, R() * S, (60 + R() * 180) * u, R() < .6 ? .08 : .32, .4);
  p.scratches(R, 70, 20 * u, 120 * u, { r: .4, a: .3 }, .7);
  p.noise({ c: .02, r: .04, h: .008 }, noiseField(S, seed, 8, 5));
  return p.build({ normal: 1.5 });
}
/** Injection-moulded handheld plastic: recess lines, slanted speaker slots, an accent band. */
export function texMolded(S, seed = 87) {
  const p = new PBR(S), R = rng(seed), u = S / 1024;
  p.base('#aaa69b', .6, .56, 0);
  for (let i = 0; i < 2; i++) { const x = i * S / 2; p.line(c => { c.moveTo(x + 3 * u, 0); c.lineTo(x + 3 * u, S); }, 6 * u, { c: '#55524b', h: .2, r: .7 }); p.line(c => { c.moveTo(x + 9 * u, 0); c.lineTo(x + 9 * u, S); }, 2 * u, { c: '#d6d2c6', h: .72, a: .6 }); }
  for (const y of [.3, .34, .62, .66]) { p.rect(0, S * y, S, 7 * u, { c: '#6b685f', h: .28, r: .7 }); p.rect(0, S * y + 7 * u, S, 2 * u, { c: '#d6d2c6', h: .7, a: .5 }); }
  for (let k = 0; k < 6; k++) { const x = S * .62 + k * 44 * u, y = S * .74; p.fill(c => { c.moveTo(x, y + 150 * u); c.lineTo(x + 18 * u, y + 150 * u); c.lineTo(x + 78 * u, y); c.lineTo(x + 60 * u, y); c.closePath(); }, { c: '#34322d', h: .18, r: .8 }); p.line(c => { c.moveTo(x + 18 * u, y + 150 * u); c.lineTo(x + 78 * u, y); }, 2 * u, { c: '#d6d2c6', h: .75, a: .5 }); }
  for (const [x, y] of [[.07, .44], [.43, .44], [.57, .44], [.93, .44], [.07, .94], [.43, .94]]) { p.circle(S * x, S * y, 9 * u, { c: '#6b685f', h: .35, r: .6 }); p.circle(S * x, S * y, 6 * u, { c: '#8b8f95', h: .5, r: .3, m: 1 }); p.rect(S * x - 5 * u, S * y - 1 * u, 10 * u, 2 * u, { c: '#2a2a2a', h: .3 }); }
  p.scratches(R, 90, 8 * u, 70 * u, { c: '#cfcbbf', r: .72, a: .25 }, .7);
  for (let k = 0; k < 20; k++) p.blob('R', R() * S, R() * S, (40 + R() * 120) * u, R() < .5 ? .4 : .68, .2);
  p.noise({ c: .03, r: .08, h: .03 }, noiseField(S, seed, 32, 4));
  return p.build({ normal: 2.4 });
}

// ------------------------------------------------------------------ bay B: open source
function grain(p, R, x, y, w, h, base, u, vertical) {
  const t = .86 + R() * .26; p.rect(x, y, w, h, { c: tone(base, t), h: .6, r: .3 + R() * .1, m: 0 });
  const n = Math.floor((vertical ? w : h) / (2.2 * u));
  for (let i = 0; i < n; i++) {
    const o = (i + R() * .8) * 2.2 * u, a = .05 + R() * .16, dark = R() < .7, wob = (R() - .5) * 10 * u, lw = (.6 + R() * 1.4) * u;
    p.line(c => { if (vertical) { c.moveTo(x + o, y); c.quadraticCurveTo(x + o + wob, y + h / 2, x + o, y + h); } else { c.moveTo(x, y + o); c.quadraticCurveTo(x + w / 2, y + o + wob, x + w, y + o); } }, lw, { c: dark ? '#1c0f06' : '#e0b98a', a, h: dark ? .52 : .62 });
  }
  if (R() < .3) { const kx = x + w * (.3 + R() * .4), ky = y + h * (.15 + R() * .7), kr = Math.min(w, h) * (.12 + R() * .1); for (let r = kr; r > 1; r -= 2.4 * u) p.line(c => c.ellipse(kx, ky, vertical ? r * .6 : r * 1.6, vertical ? r * 1.6 : r * .6, 0, 0, 7), 1 * u, { c: '#1c0f06', a: .28 }); }
}
/** Walnut slats over black felt. */
export function texSlats(S, seed = 89) {
  const p = new PBR(S), R = rng(seed), u = S / 1024, n = 16, pt = S / n;
  p.base('#0c0c0d', .15, .95, 0);
  for (let k = 0; k < n; k++) {
    const x = k * pt + pt * .09, w = pt * .82;
    grain(p, R, x, 0, w, S, '#a56c3e', u, true);
    p.rect(x, 0, w * .1, S, { h: .45, c: '#000', a: .35 }); p.rect(x + w * .9, 0, w * .1, S, { h: .42, c: '#000', a: .45 }); p.rect(x + w * .12, 0, w * .1, S, { c: '#fff', a: .07, h: .66 });
  }
  p.rect(0, S * .5 - 5 * u, S, 10 * u, { c: '#b89455', h: .7, r: .24, m: 1 });
  p.noise({ c: .02, r: .05, h: .01 }, noiseField(S, seed, 16, 5));
  return p.build({ normal: 2.8 });
}
/** Lacquered oak boards in a staggered bond. */
export function texPlanks(S, seed = 91) {
  const p = new PBR(S), R = rng(seed), u = S / 1024, rows = 8, rh = S / rows;
  p.base('#6b4a2e', .6, .2, 0);
  for (let j = 0; j < rows; j++) {
    const cut = R() * S, y = j * rh;
    for (const [x, w] of [[cut - S, S * .52], [cut - S * .48, S * .48], [cut, S * .52], [cut + S * .52, S * .48]]) grain(p, R, x, y, w, rh, R() < .5 ? '#b08052' : '#9c6e44', u, false);
    for (const x of [cut - S, cut - S * .48, cut, cut + S * .52]) p.rect(x - 1.5 * u, y, 3 * u, rh, { c: '#120a05', h: .3, r: .5 });
    p.rect(0, y - 1.5 * u, S, 3 * u, { c: '#120a05', h: .3, r: .5 });
  }
  const img = p.R.getImageData(0, 0, S, S), d = img.data; for (let i = 0; i < d.length; i += 4) { const v = Math.min(d[i], 44); d[i] = d[i + 1] = d[i + 2] = v; } p.R.putImageData(img, 0, 0);
  for (let k = 0; k < 26; k++) p.blob('R', R() * S, R() * S, (60 + R() * 200) * u, R() < .6 ? .08 : .3, .4);
  p.scratches(R, 80, 20 * u, 140 * u, { r: .36, a: .3 }, .7);
  p.noise({ c: .02, r: .03, h: .006 }, noiseField(S, seed, 8, 5));
  return p.build({ normal: 1.3 });
}

// ------------------------------------------------------------------ bay C: GPU hall
/** Raised access floor: 50 cm laminate tiles, some perforated for cold air. */
export function texRaised(S, seed = 93) {
  const p = new PBR(S), R = rng(seed), u = S / 1024, n = 4, ts = S / n;
  p.base('#5f646b', .6, .26, .1);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i * ts, y = j * ts, t = .9 + R() * .2, vent = (i + j * 3) % 7 === 2;
    p.rect(x, y, ts, ts, { c: tone('#666b72', t), h: .6, r: .2 + R() * .1, m: .1 });
    if (vent) { for (let a = 0; a < 12; a++) for (let b = 0; b < 12; b++) p.circle(x + ts * (.1 + a * .0727), y + ts * (.1 + b * .0727), ts * .022, { c: '#050607', h: .12, r: .8, m: 0 }); }
    else for (let k = 0; k < 260; k++) p.circle(x + R() * ts, y + R() * ts, (.6 + R() * 1.4) * u, { c: R() < .5 ? '#8a9098' : '#3f444b', a: .6 });
    p.line(c => c.rect(x, y, ts, ts), 4 * u, { c: '#0b0c0e', h: .18, r: .7, m: .3 }); p.line(c => c.rect(x + 4 * u, y + 4 * u, ts - 8 * u, ts - 8 * u), 2 * u, { c: '#a3a8ae', h: .72, r: .25, m: .9, a: .7 });
    for (const [cx, cy] of [[10, 10], [ts / u - 10, 10], [10, ts / u - 10], [ts / u - 10, ts / u - 10]]) p.circle(x + cx * u, y + cy * u, 3.2 * u, { c: '#b9bdc2', h: .8, r: .22, m: 1 });
  }
  for (let k = 0; k < 26; k++) p.blob('R', R() * S, R() * S, (60 + R() * 200) * u, R() < .6 ? .1 : .36, .4);
  p.scratches(R, 110, 20 * u, 150 * u, { r: .42, a: .3 }, .8);
  p.noise({ c: .02, r: .04, h: .008 }, noiseField(S, seed, 8, 5));
  return p.build({ normal: 1.8 });
}
/** Black perforated steel cladding in framed bays, with a cable bar and rack labels. */
export function texMesh(S, seed = 95) {
  const p = new PBR(S), R = rng(seed), u = S / 1024;
  p.base('#3b4047', .5, .46, .8);
  for (let i = 0; i < 2; i++) {
    const x = i * S / 2, w = S / 2, m = 30 * u;
    p.rect(x + m, m, w - 2 * m, S - 2 * m, { c: '#2a2e34', h: .42, r: .52, m: .7 });
    const pt = 17 * u; let row = 0;
    for (let y = m + 14 * u; y < S - m - 8 * u; y += pt * .866, row++) for (let xx = x + m + 12 * u + (row % 2) * pt / 2; xx < x + w - m - 8 * u; xx += pt) p.circle(xx, y, 4.6 * u, { c: '#020203', h: .08, r: .9, m: 0 });
    p.line(c => c.rect(x, 0, w, S), 6 * u, { c: '#050506', h: .15, r: .8 }); p.line(c => c.rect(x + m, m, w - 2 * m, S - 2 * m), 2 * u, { c: '#6c7077', h: .74, r: .3, a: .7 });
    for (const [bx, by] of [[14, 14], [w / u - 14, 14], [14, S / u - 14], [w / u - 14, S / u - 14], [14, S / u / 2], [w / u - 14, S / u / 2]]) p.circle(x + bx * u, by * u, 4.5 * u, { c: '#8d9197', h: .8, r: .25, m: 1 });
  }
  p.rect(0, S * .5 - 22 * u, S, 44 * u, { c: '#565b63', h: .8, r: .36, m: .9 }); p.rect(0, S * .5 + 22 * u, S, 5 * u, { c: '#000', h: .15, a: .7 });
  for (let x = 40 * u; x < S; x += 128 * u) p.rect(x, S * .5 - 10 * u, 60 * u, 20 * u, { c: '#0a0b0c', h: .4, r: .7 });
  p.scratches(R, 60, 10 * u, 80 * u, { c: '#5a5e65', r: .6, a: .3 }, .7);
  p.noise({ c: .02, r: .07, h: .012 }, noiseField(S, seed, 8, 5));
  return p.build({ normal: 2.6 });
}

// ------------------------------------------------------------------ bay D: Devspace
/** Blue studded rubber flooring. */
export function texStud(S, seed = 97) {
  const p = new PBR(S), R = rng(seed), u = S / 1024, n = 16, pt = S / n;
  p.base('#1a3760', .45, .34, 0);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i + .5) * pt, y = (j + .5) * pt;
    p.circle(x, y + 2 * u, pt * .34, { c: '#0b1a30', a: .55, h: .4 });
    p.circle(x, y, pt * .31, { c: '#21457a', h: .7, r: .28 }); p.circle(x, y, pt * .25, { c: '#244b84', h: .8, r: .24 }); p.circle(x - pt * .06, y - pt * .07, pt * .12, { c: '#fff', a: .07 });
  }
  for (const v of [0, S / 2]) { p.rect(v - 2 * u, 0, 4 * u, S, { c: '#0a1628', h: .2, r: .6 }); p.rect(0, v - 2 * u, S, 4 * u, { c: '#0a1628', h: .2, r: .6 }); }
  for (let k = 0; k < 30; k++) p.blob('R', R() * S, R() * S, (50 + R() * 160) * u, R() < .5 ? .2 : .5, .35);
  p.scratches(R, 120, 20 * u, 160 * u, { c: '#6f8fbd', r: .5, a: .22 }, .8);
  p.noise({ c: .02, r: .05, h: .01 }, noiseField(S, seed, 16, 4));
  return p.build({ normal: 2.4 });
}
/** Hexagonal felt acoustic tiles in greys with a few blue ones. */
export function texHexFelt(S, seed = 99) {
  const p = new PBR(S), R = rng(seed), u = S / 1024, cols = 8, w = S / cols, rows = 5, vh = S / rows;
  p.base('#15171a', .15, .9, 0);
  const cs = ['#b4b7bc', '#a3a6ac', '#c3c5c9', '#8e9299', '#b4b7bc', '#a3a6ac', '#3f6ea8', '#5b88bf'];
  const rc = w * .577 * .94, sy = (vh / 2) / (w * .866);
  const hex = (cx, cy, col) => { for (const k of [1, .86, .7]) p.fill(c => { for (let i = 0; i < 6; i++) { const a = Math.PI / 2 + i * Math.PI / 3; c[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rc * k, cy + Math.sin(a) * rc * k * sy); } c.closePath(); }, k === 1 ? { c: col, h: .55, r: .95 } : { h: k === .86 ? .68 : .74 }); };
  for (let j = -1; j <= rows * 2; j++) for (let i = -1; i <= cols; i++) {
    const cx = (i + (j & 1 ? .5 : 0) + .5) * w, cy = j * vh / 2, key = ((i + cols) % cols) + ((j + rows * 2) % (rows * 2)) * 31;
    hex(cx, cy, cs[(key * 7 + Math.floor(key / 3)) % cs.length]);
  }
  p.noise({ c: .06, r: .04, h: .06 }, noiseField(S, seed, 64, 3));
  p.noise({ c: .03, h: .02 }, noiseField(S, seed + 1, 8, 4));
  return p.build({ normal: 2.6 });
}

// ------------------------------------------------------------------ observation deck
/** Polished black stone with mineral flecks and thin brass inlay. */
export function texStone(S, seed = 101) {
  const p = new PBR(S), R = rng(seed), u = S / 1024;
  p.base('#0c0d11', .6, .07, 0);
  const f = noiseField(S, seed, 4, 6), img = p.C.getImageData(0, 0, S, S), d = img.data;
  for (let i = 0, j = 0; i < d.length; i += 4, j++) { const v = Math.pow(Math.abs(f[j] - .5) * 2, .5), k = (1 - v) * 26; d[i] += k * .8; d[i + 1] += k * .9; d[i + 2] += k * 1.2; }
  p.C.putImageData(img, 0, 0);
  for (let k = 0; k < 4200; k++) { const x = R() * S, y = R() * S, t = R(); p.circle(x, y, (.5 + R() * R() * 2.6) * u, { c: t < .25 ? '#d6b36a' : t < .6 ? '#c9d2de' : '#565c68', a: .5 + R() * .5, r: .1, m: t < .25 ? 1 : 0 }); }
  for (let k = 0; k < 9; k++) { const x0 = R() * S, y0 = R() * S, a = R() * 6.283, l = S * (.3 + R() * .5); p.line(c => { c.moveTo(x0, y0); c.bezierCurveTo(x0 + Math.cos(a) * l * .3 + 60 * u, y0 + Math.sin(a) * l * .3, x0 + Math.cos(a) * l * .6 - 60 * u, y0 + Math.sin(a) * l * .6, x0 + Math.cos(a) * l, y0 + Math.sin(a) * l); }, (1 + R() * 2) * u, { c: '#aab6c8', a: .1 + R() * .12 }); }
  p.line(c => c.rect(0, 0, S, S), 5 * u, { c: '#b08f52', h: .63, r: .2, m: 1 });
  for (let k = 0; k < 24; k++) p.blob('R', R() * S, R() * S, (60 + R() * 220) * u, R() < .6 ? .04 : .22, .4);
  p.scratches(R, 60, 30 * u, 160 * u, { r: .26, a: .25 }, .6);
  return p.build({ normal: .8 });
}
/** Carbon-fibre twill panels with copper pinstripes. */
export function texCarbon(S, seed = 103) {
  const p = new PBR(S), R = rng(seed), u = S / 1024, cs = 16 * u, n = Math.round(S / cs);
  p.base('#262a30', .5, .32, .3);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const hz = ((i + j) & 3) < 2, x = i * cs, y = j * cs;
    p.rect(x, y, cs, cs, { c: hz ? '#3d424b' : '#1b1e23', h: hz ? .62 : .5, r: hz ? .26 : .4 });
    if (hz) { p.rect(x, y, cs, cs * .16, { c: '#000', a: .5, h: .45 }); p.rect(x, y + cs * .4, cs, cs * .14, { c: '#fff', a: .06 }); } else { p.rect(x, y, cs * .16, cs, { c: '#000', a: .5, h: .42 }); p.rect(x + cs * .4, y, cs * .14, cs, { c: '#fff', a: .05 }); }
  }
  for (let i = 0; i < 2; i++) { const x = i * S / 2; p.line(c => c.rect(x, 0, S / 2, S), 6 * u, { c: '#050506', h: .15, r: .7, m: .3 }); p.line(c => c.rect(x + 7 * u, 7 * u, S / 2 - 14 * u, S - 14 * u), 2 * u, { c: '#7b8088', h: .74, r: .25, m: 1, a: .7 }); }
  for (const y of [.22, .25, .8]) p.rect(0, S * y, S, 5 * u, { c: '#c47f4f', h: .7, r: .22, m: 1 });
  for (let k = 0; k < 20; k++) p.blob('R', R() * S, R() * S, (50 + R() * 160) * u, R() < .5 ? .12 : .4, .3);
  p.noise({ c: .012, r: .04 }, noiseField(S, seed, 8, 4));
  return p.build({ normal: 2.2 });
}
/** Ceiling: coffered acoustic cassettes with a perforated field. */
export function texCeil(S, seed = 105) {
  const p = new PBR(S), R = rng(seed), u = S / 1024, n = 2, ts = S / n;
  p.base('#3a3d43', .5, .6, .3);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i * ts, y = j * ts, m = 46 * u;
    p.rect(x + m, y + m, ts - 2 * m, ts - 2 * m, { c: '#2b2e33', h: .36, r: .75, m: .1 });
    for (let a = x + m + 14 * u; a < x + ts - m - 8 * u; a += 15 * u) for (let b = y + m + 14 * u; b < y + ts - m - 8 * u; b += 15 * u) p.circle(a, b, 2.6 * u, { c: '#08090a', h: .1 });
    p.line(c => c.rect(x, y, ts, ts), 6 * u, { c: '#0c0d0f', h: .16, r: .8 }); p.line(c => c.rect(x + m, y + m, ts - 2 * m, ts - 2 * m), 3 * u, { c: '#5d6168', h: .7, r: .35, m: .8 });
    for (const [cx, cy] of [[20, 20], [ts / u - 20, 20], [20, ts / u - 20], [ts / u - 20, ts / u - 20]]) p.circle(x + cx * u, y + cy * u, 4 * u, { c: '#8d9197', h: .8, r: .25, m: 1 });
  }
  p.noise({ c: .02, r: .06, h: .012 }, noiseField(S, seed, 8, 5));
  return p.build({ normal: 2.4 });
}
