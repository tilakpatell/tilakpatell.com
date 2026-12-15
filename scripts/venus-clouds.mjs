// Venus's cloud deck, the face it shows from space, made at 8,192 by the
// method the giants are made by (scripts/giant-maps.mjs, the page
// docs/assets/venus-clouds.md), because no global map of the cloud tops is
// published at size under open terms: Akatsuki's are JAXA's, whose terms
// ask permission for use like this, and Mariner 10's and Pioneer Venus's
// are frames and coarse maps. Offline, the same bytes from the same seed.
//
//   node scripts/venus-clouds.mjs bake [--width 8192]     into public/textures/solar/venus-clouds-*.webp
//
// Measured, and kept: the wind by latitude (the cloud tops' superrotation,
// about 100 m/s westward and near solid-body to 50°, a jet at the edge of
// the polar collar, falling to the pole); the colour and how faintly the
// markings show (Mariner 10's natural-colour portrait PIA23791, NASA/JPL-
// Caltech, public domain). Made: the ultraviolet pattern itself, as the
// spacecraft show its kind: the dark Y lying on its side across the
// equator, its arms opening west; the bright polar collars at 55 to 70°
// and the darker polar caps inside; the mottled cells under the Sun's
// path, the streaks spiralling poleward; and how all of it is carried and
// folded by the flow. In visible light the pattern is faint: what absorbs
// ultraviolet tints the cream toward peach by a few per cent.

import sharp from 'sharp';
import { mkdir, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { eddies, toDisplay } from './giant-maps.mjs';
import { fbm, seeded } from './lib/sphere-noise.mjs';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'textures', 'solar');
const D = Math.PI / 180;

export const VENUS = {
  radius: 6051.8e3,
  // westward, metres a second: near solid-body to the collar, a jet at its edge, still at the pole
  wind: (lat) => {
    const a = Math.abs(lat);
    const jet = 18 * Math.exp(-(((a - 52) / 9) ** 2));
    return -(98 * Math.cos(lat * D) + jet) * Math.min(1, Math.max(0, (86 - a) / 22));
  },
  shear: 0.05,
  eddy: 0.5,
  steps: 64,
  // the deck's colour, linear, from the bright cream of Mariner 10's lit disc; and the tint of what absorbs
  // ultraviolet, a share off each colour where it is darkest (blue most, so it goes peach)
  cream: [0.8, 0.79, 0.78],
  tint: [0.11, 0.31, 0.58],
  // the Y: its head on the equator at this longitude, arms opening west for `span` degrees to `reach` latitude
  y: { lon: 70, span: 150, reach: 42 },
};

const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// How dark the deck is in ultraviolet at (lon, lat), 0 to about 1: what is made.
export function absorber(lon, lat, tex) {
  const { y } = VENUS;
  const a = Math.abs(lat);
  // the zonal part: dark at low latitudes, the bright collars, the darker caps inside them
  let d = 0.46 * Math.exp(-((lat / 30) ** 2)) + 0.12 * Math.exp(-((lat / 48) ** 2));
  d -= 0.5 * Math.exp(-(((a - 62) / 8) ** 2));
  d += 0.16 * smoothstep(70, 82, a);
  // the Y: west of its head, two arms leaving the equator; east of it, the stem along the equator
  const dl = ((((lon - y.lon + 540) % 360) - 180));
  if (dl <= 0) {
    const f = Math.min(1, -dl / y.span);
    const armLat = 6 + (y.reach - 6) * f ** 0.8;
    const w = 5 + 7 * f;
    const env = smoothstep(0, 0.08, f) * (1 - smoothstep(0.7, 1, f));
    d += 0.5 * env * Math.exp(-(((a - armLat) / w) ** 2));
    // and between the arms, nearer the equator, paler
    d -= 0.22 * env * Math.exp(-((lat / (armLat * 0.6 + 2)) ** 2));
  }
  // (the stem fades fast west of the head, slowly east of it, and is the same either side of the head itself)
  d += 0.4 * Math.exp(-((lat / 9) ** 2)) * Math.exp(-((dl / (dl > 0 ? 75 : 22)) ** 2));
  // the texture: cells at low latitudes, streaks higher
  const cells = smoothstep(45, 15, a);
  d += tex.cell * 0.42 * cells + tex.streak * (0.3 + 0.2 * (1 - cells));
  return d;
}

async function bake(W) {
  const H = W / 2;
  const P = VENUS;
  const noise = seeded('venus');
  const dither = seeded('venus-dither').random;
  const { G, GH, S, steps, u: FU, v: FV, drift } = eddies(P, P.wind, 'venus');
  const rgb = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y++) {
    const lat = 90 - ((y + 0.5) / H) * 180;
    for (let x = 0; x < W; x++) {
      const lon = ((x + 0.5) / W) * 360;
      // where this cloud came from, back through the flow (as giant-maps.mjs does)
      let lo = lon;
      let la = lat;
      for (let n = steps; n > 0; n--) {
        const ts = (n / steps) * (S - 1);
        const s0 = Math.min(S - 2, Math.floor(ts));
        const ft = ts - s0;
        const gx = (((lo % 360) + 360) % 360) * (G / 360) - 0.5;
        const gy = Math.min(GH - 1.001, Math.max(0, (90 - la) * (GH / 180) - 0.5));
        const x0 = Math.floor(gx);
        const y0 = Math.floor(gy);
        const fx = gx - x0;
        const fy = gy - y0;
        const xa = (x0 + G) % G;
        const xb = (x0 + 1 + G) % G;
        const k = [y0 * G + xa, y0 * G + xb, (y0 + 1) * G + xa, (y0 + 1) * G + xb];
        const w = [(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy];
        const a0 = s0 * G * GH;
        const b0 = a0 + G * GH;
        let uu = 0;
        let vv = 0;
        for (let j = 0; j < 4; j++) {
          uu += w[j] * (FU[a0 + k[j]] * (1 - ft) + FU[b0 + k[j]] * ft);
          vv += w[j] * (FV[a0 + k[j]] * (1 - ft) + FV[b0 + k[j]] * ft);
        }
        lo -= uu + drift(la);
        la = Math.min(89.5, Math.max(-89.5, la - vv));
      }
      // the streaks spiral: a band's latitude swings once round the planet, more toward the pole
      const swing = 9 * smoothstep(15, 60, Math.abs(la)) * Math.sign(la);
      const ls = la + swing * Math.sin((lo - 40) * D);
      const cl = Math.cos(ls * D);
      const px = cl * Math.cos(lo * D);
      const py = cl * Math.sin(lo * D);
      const pz = Math.sin(ls * D);
      // cells: round; streaks: long along the wind (latitude counts some times more than longitude)
      const cell = fbm(noise, px * 12, py * 12, pz * 12, 6) + 0.5 * fbm(noise, px * 45 + 5, py * 45, pz * 45, 4);
      const streak = fbm(noise, px * 2.5 + 17, py * 2.5, pz * 22, 6);
      const fine = fbm(noise, px * 14 - 9, py * 14, pz * 110, 5);
      const dark = Math.max(0, absorber(lo, la, { cell, streak: streak + 0.35 * fine }));
      // bright streaks: white, where the streak noise is high, at mid and high latitudes
      // bright streaks, soft-edged bands some degrees wide, and the greyer lanes between them, at mid and high latitudes
      const band = fbm(noise, px * 4 + 3, py * 4, pz * 38, 5) + 0.12 * fine;
      const high = smoothstep(8, 35, Math.abs(la));
      const white = 0.28 * smoothstep(0.02, 0.5, band) * high;
      const lane = 1 - 0.09 * smoothstep(-0.05, -0.45, band) * high;
      const i = (y * W + x) * 3;
      const d = (dither() - 0.5) / 255;
      for (let ch = 0; ch < 3; ch++) {
        const v = (P.cream[ch] * (1 - P.tint[ch] * dark) * (1 - 0.09 * dark) + white) * lane;
        rgb[i + ch] = Math.min(255, Math.max(0, Math.round((toDisplay(Math.max(0, v)) + d) * 255)));
      }
    }
    if (y % 256 === 0) process.stdout.write(`  row ${y} of ${H}\r`);
  }
  await mkdir(OUT, { recursive: true });
  const full = sharp(rgb, { raw: { width: W, height: H, channels: 3 }, limitInputPixels: false });
  for (const [w, label] of [[8192, '8k'], [4096, '4k'], [2048, '2k'], [1024, '1k']]) {
    if (w > W) continue;
    const file = `venus-clouds-${label}.webp`;
    await (w === W ? full.clone() : full.clone().resize(w, w / 2, { kernel: 'lanczos3' })).webp({ quality: 92, effort: 6 }).toFile(join(OUT, file));
    console.log(`  solar/${file}  ${w} × ${w / 2}  ${((await stat(join(OUT, file))).size / 1048576).toFixed(2)} MB`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd !== 'bake') {
    console.error('usage: node scripts/venus-clouds.mjs bake [--width 8192]');
    process.exit(1);
  }
  const at = rest.indexOf('--width');
  await bake(at >= 0 ? Number(rest[at + 1]) : 8192);
}
