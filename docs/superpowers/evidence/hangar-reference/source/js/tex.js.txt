// Procedural PBR texture factory: every surface map in the station is drawn here at load.
import * as THREE from 'three';

export const FONT_D = '"Chakra Petch", "Eurostile", "Segoe UI", sans-serif';
export const FONT_M = '"IBM Plex Mono", ui-monospace, Menlo, Consolas, monospace';

export function rng(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const gray = v => { const k = Math.max(0, Math.min(255, Math.round(v * 255))); return `rgb(${k},${k},${k})`; };

const _nf = new Map();
/** Tileable fractal value noise in [0,1]. */
export function noiseField(size, seed = 1, baseFreq = 4, octaves = 5, gain = 0.5) {
  const key = [size, seed, baseFreq, octaves, gain].join();
  if (_nf.has(key)) return _nf.get(key);
  const out = new Float32Array(size * size); let amp = 1, tot = 0;
  for (let o = 0; o < octaves; o++) {
    const f = baseFreq << o; if (f > size / 2) break;
    const r = rng(seed * 977 + o * 101), g = new Float32Array(f * f);
    for (let i = 0; i < f * f; i++) g[i] = r();
    const cell = size / f;
    for (let y = 0; y < size; y++) {
      const gy = y / cell, y0 = Math.floor(gy) % f, y1 = (y0 + 1) % f; let ty = gy - Math.floor(gy); ty = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < size; x++) {
        const gx = x / cell, x0 = Math.floor(gx) % f, x1 = (x0 + 1) % f; let tx = gx - Math.floor(gx); tx = tx * tx * (3 - 2 * tx);
        const a = g[y0 * f + x0], b = g[y0 * f + x1], c = g[y1 * f + x0], d = g[y1 * f + x1];
        out[y * size + x] += amp * ((a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty);
      }
    }
    tot += amp; amp *= gain;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  _nf.set(key, out); return out;
}

let ANISO = 8;
export function setAniso(n) { ANISO = n; }

/** Four aligned canvases (colour, height, roughness, metalness) drawn in lockstep. */
export class PBR {
  constructor(size) {
    this.s = size;
    const mk = () => { const c = document.createElement('canvas'); c.width = c.height = size; return c.getContext('2d', { willReadFrequently: true }); };
    this.C = mk(); this.H = mk(); this.R = mk(); this.M = mk();
  }
  base(c, h, r, m) { this.rect(0, 0, this.s, this.s, { c, h, r, m }); }
  _do(path, v, stroke, w) {
    for (const [k, val] of [['C', v.c], ['H', v.h], ['R', v.r], ['M', v.m]]) {
      if (val === undefined) continue;
      const ctx = this[k]; ctx.save(); ctx.globalAlpha = v.a ?? 1;
      const style = typeof val === 'number' ? gray(val) : val;
      ctx.beginPath(); path(ctx);
      if (stroke) { ctx.strokeStyle = style; ctx.lineWidth = w; ctx.lineCap = v.cap || 'butt'; ctx.stroke(); } else { ctx.fillStyle = style; ctx.fill(); }
      ctx.restore();
    }
  }
  fill(path, v) { this._do(path, v, false); }
  line(path, w, v) { this._do(path, v, true, w); }
  rect(x, y, w, h, v) { this.fill(c => c.rect(x, y, w, h), v); }
  circle(x, y, r, v) { this.fill(c => c.arc(x, y, r, 0, 7), v); }
  /** Soft radial blob on one channel, wrapped so the tile stays seamless. */
  blob(ch, x, y, rad, val, alpha) {
    const ctx = this[ch], S = this.s, col = typeof val === 'number' ? gray(val) : val;
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      const cx = x + ox, cy = y + oy; if (cx + rad < 0 || cx - rad > S || cy + rad < 0 || cy - rad > S) continue;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = g; ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2); ctx.restore();
    }
  }
  scratches(R, count, lmin, lmax, v, w = 1) {
    const S = this.s;
    for (let i = 0; i < count; i++) {
      const x = R() * S, y = R() * S, a = R() * 6.283, l = lmin + R() * (lmax - lmin), bend = (R() - .5) * l * .3;
      this.line(c => { c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a) * l * .5 + bend, y + Math.sin(a) * l * .5 - bend, x + Math.cos(a) * l, y + Math.sin(a) * l); }, w * (0.5 + R()), { ...v, a: (v.a ?? 1) * (0.3 + R() * 0.7) });
    }
  }
  noise(amt, field) {
    const S = this.s;
    for (const [k, a] of [['C', amt.c], ['H', amt.h], ['R', amt.r], ['M', amt.m]]) {
      if (!a) continue;
      const img = this[k].getImageData(0, 0, S, S), d = img.data;
      for (let i = 0, j = 0; i < d.length; i += 4, j++) { const n = (field[j] - 0.5) * 2 * a * 255; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
      this[k].putImageData(img, 0, 0);
    }
  }
  build({ normal = 2, alpha = null } = {}) {
    const S = this.s;
    const tmp = document.createElement('canvas'); tmp.width = tmp.height = S;
    const t = tmp.getContext('2d', { willReadFrequently: true }); t.filter = 'blur(1.1px)'; t.drawImage(this.H.canvas, 0, 0);
    const H = t.getImageData(0, 0, S, S).data, R = this.R.getImageData(0, 0, S, S).data, M = this.M.getImageData(0, 0, S, S).data;
    const nc = document.createElement('canvas'), oc = document.createElement('canvas'); nc.width = nc.height = oc.width = oc.height = S;
    const nx = nc.getContext('2d'), ox = oc.getContext('2d');
    const nrm = nx.createImageData(S, S), orm = ox.createImageData(S, S), N = nrm.data, O = orm.data;
    for (let y = 0; y < S; y++) {
      const yu = ((y - 1 + S) % S) * S, yd = ((y + 1) % S) * S, yc = y * S;
      for (let x = 0; x < S; x++) {
        const i = (yc + x) * 4, xl = (x - 1 + S) % S, xr = (x + 1) % S;
        const dx = (H[(yc + xr) * 4] - H[(yc + xl) * 4]) / 255 * normal, dy = (H[(yu + x) * 4] - H[(yd + x) * 4]) / 255 * normal;
        const il = 1 / Math.sqrt(dx * dx + dy * dy + 1);
        N[i] = (-dx * il * .5 + .5) * 255; N[i + 1] = (-dy * il * .5 + .5) * 255; N[i + 2] = (il * .5 + .5) * 255; N[i + 3] = 255;
        O[i] = Math.min(255, 115 + H[i] * 1.1); O[i + 1] = R[i]; O[i + 2] = M[i]; O[i + 3] = 255;
      }
    }
    nx.putImageData(nrm, 0, 0); ox.putImageData(orm, 0, 0);
    const mk = (canvas, srgb) => {
      const tx = new THREE.CanvasTexture(canvas); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.anisotropy = ANISO;
      if (srgb) tx.colorSpace = THREE.SRGBColorSpace; return tx;
    };
    const out = { map: mk(this.C.canvas, true), normalMap: mk(nc, false), orm: mk(oc, false) };
    if (alpha) out.alphaMap = mk(alpha, false);
    return out;
  }
}

// ---------------------------------------------------------------- surfaces

/** Hangar deck: 2x2 steel plates per 4 m tile, with tread, hatches, drains, wear. */
export function texDeck(S, seed = 3) {
  const p = new PBR(S), R = rng(seed), n = S / 2, u = S / 1024;
  p.base('#4c5056', .6, .34, .7);
  for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
    const x = i * n, y = j * n, t = R(), tone = 70 + R() * 18;
    p.rect(x, y, n, n, { c: `rgb(${tone | 0},${tone * 1.03 | 0},${tone * 1.08 | 0})`, r: .26 + R() * .16, m: .6 + R() * .25 });
    if (t < .3) {
      const m = n * .1, st = 24 * u;
      for (let yy = y + m, row = 0; yy < y + n - m; yy += st, row++)
        for (let xx = x + m + (row % 2) * st * .5; xx < x + n - m; xx += st)
          p.fill(c => c.ellipse(xx, yy, 7 * u, 2.6 * u, (row % 2 ? 1 : -1) * .7, 0, 7), { h: .78, r: .24, m: .8 });
    } else if (t < .58) {
      const m = n * .17;
      p.rect(x + m, y + m, n - 2 * m, n - 2 * m, { h: .55, c: '#42464c', r: .4 });
      p.line(c => c.rect(x + m, y + m, n - 2 * m, n - 2 * m), 3 * u, { h: .25, c: '#1c1e21', r: .75, m: .3 });
      for (const [bx, by] of [[m + 14 * u, m + 14 * u], [n - m - 14 * u, m + 14 * u], [m + 14 * u, n - m - 14 * u], [n - m - 14 * u, n - m - 14 * u]]) {
        p.circle(x + bx, y + by, 5 * u, { h: .8, c: '#9ba0a6', r: .2, m: .95 }); p.circle(x + bx, y + by, 2 * u, { h: .45, c: '#2a2c30' });
      }
      p.rect(x + n * .44, y + n * .47, n * .12, n * .06, { h: .3, c: '#1a1c1f', r: .7 });
    } else if (t < .75) {
      for (let k = 0; k < 7; k++) p.rect(x + n * .28, y + n * (.27 + k * .068), n * .44, n * .026, { h: .08, c: '#0b0c0d', r: .85, m: .2 });
    }
    p.line(c => c.rect(x, y, n, n), 9 * u, { h: .1, c: '#141517', r: .8, m: .3 });
    p.line(c => c.rect(x + 9 * u, y + 9 * u, n - 18 * u, n - 18 * u), 2 * u, { h: .7, c: '#8c9197', r: .26, m: .85, a: .7 });
    for (const [bx, by] of [[.06, .06], [.94, .06], [.06, .94], [.94, .94], [.5, .06], [.5, .94], [.06, .5], [.94, .5]]) {
      p.circle(x + bx * n, y + by * n, 6 * u, { h: .85, c: '#a2a7ad', r: .2, m: .95 }); p.circle(x + bx * n, y + by * n, 2.4 * u, { h: .5, c: '#303236' });
    }
  }
  for (let k = 0; k < 26; k++) p.blob('R', R() * S, R() * S, (60 + R() * 170) * u, .1, .55);      // polished traffic wear
  for (let k = 0; k < 14; k++) p.blob('R', R() * S, R() * S, (40 + R() * 120) * u, .7, .35);       // scuffed
  for (let k = 0; k < 12; k++) { const x = R() * S, y = R() * S, r = (30 + R() * 90) * u; p.blob('C', x, y, r, '#101112', .5); p.blob('R', x, y, r, .12, .6); } // oil
  p.scratches(R, 190, 20 * u, 200 * u, { r: .72, a: .5 });
  p.scratches(R, 70, 30 * u, 260 * u, { c: '#b9bdc2', a: .22, m: .95 });
  p.noise({ c: .05, r: .1, h: .025, m: .08 }, noiseField(S, seed, 8, 6));
  p.noise({ r: .09, c: .03 }, noiseField(S, seed + 9, 2, 4));
  return p.build({ normal: 2.6 });
}

/** Hangar wall cladding: painted steel panels, vents, rivet rows; 4 m tile. */
export function texWall(S, seed = 7) {
  const p = new PBR(S), R = rng(seed), u = S / 1024;
  p.base('#7d8187', .6, .56, .25);
  const rows = [[0, .26], [.26, .2], [.46, .34], [.8, .2]];
  for (const [ry, rh] of rows) {
    let x = 0;
    while (x < S - 1) {
      let w = [S / 4, S / 2, S / 4, S / 2][Math.floor(R() * 4)]; if (x + w > S) w = S - x;
      const y = ry * S, h = rh * S, tone = 118 + R() * 22, kind = R();
      p.rect(x, y, w, h, { c: `rgb(${tone | 0},${tone * 1.025 | 0},${tone * 1.07 | 0})`, r: .48 + R() * .14, m: .18 + R() * .15 });
      if (kind < .2 && w > S / 3) {
        const m = 34 * u; p.rect(x + m, y + m, w - 2 * m, h - 2 * m, { h: .42, c: '#2b2e33', r: .62, m: .5 });
        for (let yy = y + m + 8 * u; yy < y + h - m - 8 * u; yy += 15 * u) { p.rect(x + m + 8 * u, yy, w - 2 * m - 16 * u, 7 * u, { h: .7, c: '#565a61', r: .4, m: .7 }); p.rect(x + m + 8 * u, yy + 7 * u, w - 2 * m - 16 * u, 5 * u, { h: .2, c: '#0c0d0f' }); }
      } else if (kind < .45) {
        const m = 26 * u; p.rect(x + m, y + m, w - 2 * m, h - 2 * m, { h: .66, r: .42 });
        p.line(c => c.rect(x + m, y + m, w - 2 * m, h - 2 * m), 2.5 * u, { h: .4, c: '#3a3d42', r: .7 });
      } else if (kind < .55) {
        p.rect(x + w * .1, y + h * .35, w * .8, h * .12, { c: '#b9772a', r: .5, m: .05 });
      }
      p.line(c => c.rect(x, y, w, h), 6 * u, { h: .14, c: '#1b1d20', r: .8, m: .4 });
      p.line(c => c.rect(x + 6 * u, y + 6 * u, w - 12 * u, h - 12 * u), 1.6 * u, { h: .72, c: '#a0a5ab', r: .3, m: .8, a: .6 });
      for (let bx = x + 20 * u; bx < x + w - 10 * u; bx += 44 * u) for (const by of [y + 15 * u, y + h - 15 * u]) { p.circle(bx, by, 3.6 * u, { h: .82, c: '#9a9fa5', r: .25, m: .9 }); }
      x += w;
    }
  }
  for (let k = 0; k < 38; k++) { const x = R() * S, y = R() * S, r = (2 + R() * 7) * u, n = 5 + Math.floor(R() * 4), a0 = R() * 6.283; p.fill(c => { for (let q = 0; q < n; q++) { const a = a0 + q / n * 6.283, rr = r * (.45 + R() * .75); c[q ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr * 1.6, y + Math.sin(a) * rr); } c.closePath(); }, { c: '#9a9ea4', m: .9, r: .34, h: .56, a: .8 }); }  // paint chips
  for (let k = 0; k < 16; k++) { const x = R() * S, y = R() * S; p.fill(c => c.rect(x, y, (4 + R() * 8) * u, (60 + R() * 180) * u), { c: '#3a3530', a: .16 }); } // streak stains
  p.scratches(R, 80, 20 * u, 120 * u, { r: .75, a: .4 });
  p.noise({ c: .045, r: .09, h: .02 }, noiseField(S, seed, 8, 6));
  p.noise({ c: .04, r: .06 }, noiseField(S, seed + 3, 2, 3));
  return p.build({ normal: 2.4 });
}

/** Dark structural steel: ribs, frames, housings. */
export function texHull(S, seed = 11) {
  const p = new PBR(S), R = rng(seed), u = S / 512;
  p.base('#3b3e43', .6, .5, .7);
  for (let k = 0; k < 4; k++) { const y = (k + .5) * S / 4; p.line(c => { c.moveTo(0, y); c.lineTo(S, y); }, 3 * u, { h: .2, c: '#141517', r: .8 }); }
  for (let k = 0; k < 2; k++) { const x = (k + .5) * S / 2; p.line(c => { c.moveTo(x, 0); c.lineTo(x, S); }, 3 * u, { h: .2, c: '#141517', r: .8 }); }
  for (let y = S / 8; y < S; y += S / 4) for (let x = S / 16; x < S; x += S / 8) p.circle(x, y, 3.2 * u, { h: .85, c: '#6c7077', r: .25, m: .95 });
  for (let k = 0; k < 40; k++) p.blob('R', R() * S, R() * S, (20 + R() * 70) * u, R() < .5 ? .2 : .75, .4);
  p.scratches(R, 120, 10 * u, 90 * u, { c: '#8a8f96', a: .25, r: .3, m: 1 });
  p.noise({ c: .04, r: .12, h: .03 }, noiseField(S, seed, 8, 5));
  return p.build({ normal: 2 });
}

/** Brushed steel with directional grain. */
export function texBrushed(S, seed = 13) {
  const p = new PBR(S), R = rng(seed);
  p.base('#b4b8be', .5, .3, 1);
  for (let k = 0; k < S * 3; k++) {
    const y = R() * S, x = R() * S, l = S * (.2 + R() * .8), v = R();
    for (const ox of [-S, 0]) { p.rect(x + ox, y, l, 1, { r: .16 + v * .34, a: .35 }); p.rect(x + ox, y, l, 1, { h: .4 + v * .2, a: .3 }); p.rect(x + ox, y, l, 1, { c: v > .5 ? '#d0d3d8' : '#8f9399', a: .12 }); }
  }
  p.noise({ r: .05 }, noiseField(S, seed, 4, 4));
  return p.build({ normal: 0.9 });
}

/** Neutral painted metal with chips; tint it through material.color. */
export function texPaint(S, seed = 17) {
  const p = new PBR(S), R = rng(seed), u = S / 512;
  p.base('#e9e9e9', .6, .42, .05);
  for (let k = 0; k < 110; k++) {
    const x = R() * S, y = R() * S, r = (2 + R() * R() * 16) * u;
    p.fill(c => { c.ellipse(x, y, r, r * (.4 + R() * .6), R() * 3, 0, 7); }, { c: '#6f7378', m: .95, r: .34, h: .52 });
  }
  for (let k = 0; k < 20; k++) p.blob('C', R() * S, R() * S, (30 + R() * 80) * u, '#77706a', .16);
  for (let k = 0; k < 20; k++) p.blob('R', R() * S, R() * S, (30 + R() * 90) * u, R() < .5 ? .22 : .7, .4);
  p.scratches(R, 90, 10 * u, 110 * u, { c: '#8d9196', a: .35, m: .9, r: .35 });
  p.noise({ c: .035, r: .08, h: .03 }, noiseField(S, seed, 8, 5));
  return p.build({ normal: 1.6 });
}

/** Polished dark composite tile for the promenade and bays; 2 m tile, 2x2. */
export function texGloss(S, seed = 19) {
  const p = new PBR(S), R = rng(seed), n = S / 2, u = S / 1024;
  p.base('#2c2f35', .6, .14, .35);
  for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
    const t = 40 + R() * 9;
    p.rect(i * n, j * n, n, n, { c: `rgb(${t | 0},${t * 1.05 | 0},${t * 1.16 | 0})`, r: .1 + R() * .07 });
    p.line(c => c.rect(i * n, j * n, n, n), 4 * u, { h: .25, c: '#08090a', r: .6, m: .2 });
  }
  for (let k = 0; k < 30; k++) p.blob('R', R() * S, R() * S, (50 + R() * 200) * u, R() < .6 ? .05 : .34, .5);
  p.scratches(R, 120, 20 * u, 160 * u, { r: .4, a: .35 }, .8);
  p.noise({ c: .02, r: .05, h: .012 }, noiseField(S, seed, 4, 6));
  return p.build({ normal: 1.4 });
}

/** Clean interior wall panel for bays and promenade; 2 m tile. */
export function texPanel(S, seed = 23) {
  const p = new PBR(S), R = rng(seed), u = S / 1024;
  p.base('#8d9198', .6, .5, .15);
  const cols = [0, .5], rows = [0, .62];
  for (const cx of cols) for (const ry of rows) {
    const x = cx * S, y = ry * S, w = S / 2, h = (ry === 0 ? .62 : .38) * S, t = 132 + R() * 14;
    p.rect(x, y, w, h, { c: `rgb(${t | 0},${t * 1.025 | 0},${t * 1.07 | 0})`, r: .44 + R() * .1 });
    p.line(c => c.rect(x, y, w, h), 5 * u, { h: .15, c: '#1d1f23', r: .7, m: .5 });
    p.line(c => c.rect(x + 5 * u, y + 5 * u, w - 10 * u, h - 10 * u), 1.5 * u, { h: .72, c: '#b5b9bf', r: .3, a: .5 });
  }
  for (let k = 0; k < 24; k++) p.blob('R', R() * S, R() * S, (40 + R() * 140) * u, R() < .5 ? .34 : .62, .2);
  p.scratches(R, 50, 10 * u, 80 * u, { r: .7, a: .3 }, .7);
  p.noise({ c: .025, r: .06, h: .015 }, noiseField(S, seed, 8, 5));
  return p.build({ normal: 1.8 });
}

/** Catwalk grating with real holes (alpha) so lights cast slotted shadows. */
export function texGrate(S, seed = 29) {
  const p = new PBR(S), u = S / 512;
  p.base('#585c62', .7, .42, .9);
  const a = document.createElement('canvas'); a.width = a.height = S; const ax = a.getContext('2d');
  ax.fillStyle = '#fff'; ax.fillRect(0, 0, S, S); ax.fillStyle = '#000';
  const st = S / 8;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) {
    const px = x * st * 2 + (y % 2) * st + st * .18, py = y * st + st * .22, w = st * 1.64, h = st * .56;
    ax.beginPath(); ax.roundRect(px, py, w, h, h / 2); ax.fill(); ax.beginPath(); ax.roundRect(px - S, py, w, h, h / 2); ax.fill();
    p.line(c => c.roundRect(px, py, w, h, h / 2), 3 * u, { h: .9, c: '#888d93', r: .25 });
  }
  p.noise({ c: .04, r: .1 }, noiseField(S, seed, 8, 4));
  return p.build({ normal: 2, alpha: a });
}

/** Yellow/black hazard chevrons with chipped paint; 1 m tile. */
export function texHazard(S, seed = 31) {
  const p = new PBR(S), R = rng(seed), u = S / 512;
  p.base('#d8a316', .6, .5, .05);
  for (let k = -4; k < 8; k++) p.fill(c => { const x = k * S / 4; c.moveTo(x, 0); c.lineTo(x + S / 8, 0); c.lineTo(x + S / 8 + S, S); c.lineTo(x + S, S); c.closePath(); }, { c: '#15161a', r: .58 });
  for (let k = 0; k < 150; k++) { const x = R() * S, y = R() * S, r = (2 + R() * R() * 14) * u; p.fill(c => c.ellipse(x, y, r, r * .6, R() * 3, 0, 7), { c: '#74787d', m: .95, r: .36, h: .52 }); }
  p.scratches(R, 90, 10 * u, 90 * u, { c: '#3a3a3a', a: .4, r: .7 });
  p.noise({ c: .05, r: .1, h: .03 }, noiseField(S, seed, 8, 5));
  return p.build({ normal: 1.5 });
}

/** One cargo-crate face per tile (neutral, tinted via material.color). */
export function texCrate(S, seed = 37) {
  const p = new PBR(S), R = rng(seed), u = S / 512;
  p.base('#d9d9d9', .5, .5, .1);
  const b = 44 * u;
  for (let x = b + 12 * u; x < S - b - 20 * u; x += 34 * u) { p.rect(x, b, 17 * u, S - 2 * b, { h: .66, c: '#e6e6e6', r: .42 }); p.rect(x + 17 * u, b, 4 * u, S - 2 * b, { h: .34, c: '#9a9a9a' }); }
  p.line(c => c.rect(b / 2, b / 2, S - b, S - b), b, { h: .82, c: '#bdbdbd', r: .38, m: .5 });
  p.line(c => c.rect(b, b, S - 2 * b, S - 2 * b), 4 * u, { h: .25, c: '#3a3a3a', r: .8 });
  p.line(c => c.rect(1, 1, S - 2, S - 2), 5 * u, { h: .3, c: '#555' });
  for (const [cx, cy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const x = cx * (S - 86 * u), y = cy * (S - 86 * u);
    p.rect(x, y, 86 * u, 86 * u, { h: .95, c: '#8f9399', m: .95, r: .3 });
    p.circle(x + 43 * u, y + 43 * u, 12 * u, { h: .7, c: '#5d6166', r: .4 });
  }
  p.rect(S * .3, S * .4, S * .4, S * .2, { c: '#f3f3f3', h: .6, r: .6, m: 0 });
  for (let k = 0; k < 5; k++) p.rect(S * .33, S * (.43 + k * .03), S * (.12 + R() * .2), S * .012, { c: '#333' });
  for (let k = 0; k < 90; k++) { const x = R() * S, y = R() * S, r = (2 + R() * R() * 12) * u; p.fill(c => c.ellipse(x, y, r, r * .5, R() * 3, 0, 7), { c: '#74787d', m: .95, r: .34 }); }
  for (let k = 0; k < 14; k++) p.blob('C', R() * S, R() * S, (30 + R() * 80) * u, '#5b544c', .2);
  p.scratches(R, 80, 10 * u, 120 * u, { c: '#777', a: .35, r: .7 });
  p.noise({ c: .04, r: .1, h: .03 }, noiseField(S, seed, 8, 5));
  return p.build({ normal: 2.4 });
}

/** Fine smudge/micro-roughness map shared by glossy props. */
export function texMicro(S, seed = 41) {
  const p = new PBR(S), R = rng(seed), u = S / 512;
  p.base('#ffffff', .5, .5, 1);
  for (let k = 0; k < 60; k++) p.blob('R', R() * S, R() * S, (20 + R() * 90) * u, R() < .5 ? .2 : .8, .35);
  p.scratches(R, 200, 10 * u, 120 * u, { r: .85, a: .25 }, .6);
  p.noise({ r: .12, h: .02 }, noiseField(S, seed, 8, 6));
  return p.build({ normal: .6 });
}

/** Woven speaker cloth / acoustic fabric. */
export function texFabric(S, seed = 43) {
  const p = new PBR(S); p.base('#1b1c1f', .5, .9, 0);
  const st = S / 96;
  for (let y = 0; y < 96; y++) for (let x = 0; x < 96; x++) if ((x + y) % 2 === 0) p.rect(x * st, y * st, st * .9, st * .9, { h: .75, c: '#26282c' });
  p.noise({ c: .02, h: .05 }, noiseField(S, seed, 16, 4));
  return p.build({ normal: 2.2 });
}

// ---------------------------------------------------------------- signage helpers

/** Canvas texture drawn once: fn(ctx, w, h). */
export function canvasTex(w, h, fn, { mips = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d'); fn(ctx, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO;
  if (!mips) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
  return t;
}

/** Wrap text into lines; returns the y after the last line. */
export function wrapText(ctx, text, x, y, maxW, lh) {
  const words = text.split(' '); let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && line) { ctx.fillText(line, x, y); line = w; y += lh; } else line = test;
  }
  if (line) { ctx.fillText(line, x, y); y += lh; }
  return y;
}

/** Stencilled paint decal with worn edges (alpha noise). */
export function paintDecal(w, h, fn, wear = 0.55, seed = 5) {
  return canvasTex(w, h, (ctx) => {
    fn(ctx, w, h);
    const img = ctx.getImageData(0, 0, w, h), d = img.data, nf = noiseField(512, seed, 8, 6), nf2 = noiseField(512, seed + 1, 64, 3);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4; if (!d[i + 3]) continue;
      const n = nf[((y & 511) * 512) + (x & 511)] * .65 + nf2[(((y * 2) & 511) * 512) + ((x * 2) & 511)] * .35;
      const k = Math.max(0, Math.min(1, (n - (wear - .28)) / .22));
      d[i + 3] *= .25 + .75 * k;
    }
    ctx.putImageData(img, 0, 0);
  });
}

/** Exterior hull plating: pale ceramic panels, access hatches, scorch streaks; 6 m tile. */
export function texPlating(S, seed = 51) {
  const p = new PBR(S), R = rng(seed), u = S / 1024;
  p.base('#b9bcc0', .6, .5, .3);
  const cut = (x, y, w, h, d) => {
    if (d > 3 || (d > 0 && R() < .22) || w < S / 9 || h < S / 9) {
      const t = 176 + R() * 30, dark = R() < .05;
      p.rect(x, y, w, h, { c: dark ? `rgb(${t * .74 | 0},${t * .75 | 0},${t * .78 | 0})` : `rgb(${t | 0},${t * 1.01 | 0},${t * 1.03 | 0})`, r: .52 + R() * .2, m: dark ? .7 : .15 + R() * .25, h: .56 + R() * .1 });
      p.line(c => c.rect(x, y, w, h), 5 * u, { h: .12, c: '#1a1b1e', r: .8, m: .5 });
      p.line(c => c.rect(x + 5 * u, y + 5 * u, w - 10 * u, h - 10 * u), 1.4 * u, { h: .78, c: '#e2e4e6', r: .3, a: .5 });
      if (R() < .3 && w > 90 * u && h > 60 * u) { const m = 16 * u; p.rect(x + m, y + m, Math.min(w - 2 * m, 70 * u), Math.min(h - 2 * m, 40 * u), { h: .4, c: '#3b3e43', r: .6, m: .7 }); }
      if (R() < .5) for (const [bx, by] of [[10, 10], [w / u - 10, 10], [10, h / u - 10], [w / u - 10, h / u - 10]]) p.circle(x + bx * u, y + by * u, 2.6 * u, { h: .85, c: '#8d9197', m: .95, r: .25 });
      return;
    }
    if (w > h ? R() < .8 : R() < .2) { const k = .3 + R() * .4; cut(x, y, w * k, h, d + 1); cut(x + w * k, y, w * (1 - k), h, d + 1); }
    else { const k = .3 + R() * .4; cut(x, y, w, h * k, d + 1); cut(x, y + h * k, w, h * (1 - k), d + 1); }
  };
  cut(0, 0, S / 2, S / 2, 0); cut(S / 2, 0, S / 2, S / 2, 0); cut(0, S / 2, S / 2, S / 2, 0); cut(S / 2, S / 2, S / 2, S / 2, 0);
  for (let k = 0; k < 14; k++) { const x = R() * S, y = R() * S; p.fill(c => c.rect(x, y, (5 + R() * 12) * u, (80 + R() * 240) * u), { c: '#3d3a36', a: .14 }); }
  for (let k = 0; k < 30; k++) p.blob('R', R() * S, R() * S, (40 + R() * 120) * u, R() < .5 ? .3 : .7, .3);
  p.noise({ c: .04, r: .08, h: .02 }, noiseField(S, seed, 8, 6));
  return p.build({ normal: 2.6 });
}

/** Photovoltaic cells: deep blue wafers with silver bus bars; 2 m tile. */
export function texSolar(S, seed = 53) {
  const p = new PBR(S), R = rng(seed), n = 8, cs = S / n, u = S / 512;
  p.base('#b8bcc2', .5, .3, .9);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const t = R();
    p.fill(c => c.roundRect(i * cs + 2 * u, j * cs + 2 * u, cs - 4 * u, cs - 4 * u, 5 * u), { c: `rgb(${8 + t * 8 | 0},${16 + t * 14 | 0},${52 + t * 30 | 0})`, h: .4, r: .14 + t * .08, m: .55 });
    for (const k of [.33, .66]) p.rect(i * cs + 2 * u, j * cs + cs * k, cs - 4 * u, 1.2 * u, { c: '#9aa3ad', r: .3, m: .9 });
  }
  p.noise({ c: .012, r: .03 }, noiseField(S, seed, 8, 4));
  return p.build({ normal: 1.2 });
}

/** Crinkled gold thermal foil. */
export function texFoil(S, seed = 57) {
  const p = new PBR(S), R = rng(seed);
  p.base('#e0a94a', .5, .3, 1);
  for (let k = 0; k < 420; k++) { const x = R() * S, y = R() * S, r = 6 + R() * 30, v = R(); p.fill(c => { c.moveTo(x, y); c.lineTo(x + r, y + (R() - .5) * r); c.lineTo(x + (R() - .5) * r, y + r); c.closePath(); }, { h: .25 + v * .55, r: .18 + v * .25, a: .7 }); }
  p.noise({ h: .1, r: .06 }, noiseField(S, seed, 16, 4));
  return p.build({ normal: 3.4 });
}
