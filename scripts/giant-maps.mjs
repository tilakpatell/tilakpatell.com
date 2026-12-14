// Saturn, Uranus and Neptune, and Saturn's rings: maps made at 8,192 from
// what has been measured, because nobody has published a global map of
// their cloud tops at that size (docs/assets/giant-planets.md says, part by
// part, what is measured and what is made). No outside service is called:
// the measurements are files fetched ahead of time, and the same inputs and
// the same seed give the same bytes.
//
//   node scripts/giant-maps.mjs fetch <folder>     the measurements, each held to its size and SHA-256
//   node scripts/giant-maps.mjs bake <folder> [saturn] [uranus] [neptune] [rings] [--width 8192]
//                                                  into public/textures/solar/
//
// Measured, and kept: each planet's colour by latitude (Hubble's OPAL maps,
// three filters, zonal medians); the disc's colour as a camera saw it (a
// Cassini or Voyager photograph sets the balance); the wind by latitude,
// which winds the turbulence into the streaks it has; Saturn's hexagon's
// latitude and six sides; the rings' opacity (Cassini UVIS, a star seen
// through them, a kilometre a sample), their brightness lit and unlit
// (Voyager's scans) and their colour (Cassini's natural-colour strip).
// Made here: everything finer than the measurements hold, the turbulence
// itself, the ovals and spots (placed where such things are seen, not
// where any one was), Uranus's unseen southern half (the north's, turned
// over) and the cloud tops' relief.

import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, readFileSync } from 'node:fs';
import { mkdir, rename, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { normals } from './real-maps.mjs';
import { fbm, seeded } from './lib/sphere-noise.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'textures', 'solar');

export const SOURCES = Object.freeze(JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'data', 'giant-sources.json'), 'utf8')));

const sha256 = (path) =>
  new Promise((done, fail) => {
    const hash = createHash('sha256');
    createReadStream(path).on('data', (d) => hash.update(d)).on('end', () => done(hash.digest('hex'))).on('error', fail);
  });

async function fetchAll(dir) {
  await mkdir(dir, { recursive: true });
  for (const s of SOURCES) {
    const path = join(dir, s.file);
    if (existsSync(path) && (await stat(path)).size === s.bytes && (await sha256(path)) === s.sha256) continue;
    console.log(`fetch ${s.url}`);
    // (Zenodo refuses a request that names no client)
    const res = await fetch(s.url, { headers: { 'user-agent': 'giant-maps fetch (node)' } });
    if (!res.ok) throw new Error(`${s.url}: ${res.status}`);
    await pipeline(Readable.fromWeb(res.body), createWriteStream(`${path}.part`));
    await rename(`${path}.part`, path);
    if ((await sha256(path)) !== s.sha256) throw new Error(`${s.file}: a different SHA-256`);
  }
}

// A FITS image of 32-bit floats, as OPAL's maps are: { w, h, data } with row 0 first (north).
function fits(path) {
  const b = readFileSync(path);
  const card = (key) => {
    for (let i = 0; i < 2880 * 8; i += 80) {
      const c = b.toString('latin1', i, i + 80);
      if (c.startsWith('END')) break;
      if (c.slice(0, 8).trim() === key) return Number(c.slice(10, 30));
    }
    return null;
  };
  if (card('BITPIX') !== -32) throw new Error(`${path}: not 32-bit floats`);
  const w = card('NAXIS1');
  const h = card('NAXIS2');
  let at = 0;
  while (!b.toString('latin1', at, at + 80).startsWith('END')) at += 80;
  at = Math.ceil((at + 80) / 2880) * 2880;
  const data = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) data[i] = b.readFloatBE(at + i * 4);
  return { w, h, data };
}

// The median of each row's seen texels (over 0), times the filter's I/F
// scale: a planet's brightness by latitude in that filter. Rows too little
// seen (the rings' strip across Saturn, a pole turned away) are left NaN.
function zonal(path, scale) {
  const { w, h, data } = fits(path);
  const out = new Float64Array(h).fill(NaN);
  for (let y = 0; y < h; y++) {
    const row = [];
    for (let x = 0; x < w; x++) {
      const v = data[y * w + x];
      if (v > 0 && Number.isFinite(v)) row.push(v);
    }
    if (row.length < w * 0.9) continue;
    row.sort((a, b) => a - b);
    out[y] = row[row.length >> 1] * scale;
  }
  // the rows at the edge of what was seen are the limb, dim and smeared: not kept
  const trim = Math.round(h * 0.02);
  const seen = Array.from(out, (v) => !Number.isNaN(v));
  for (let y = 0; y < h; y++) {
    if (!seen[y]) continue;
    for (let k = 1; k <= trim; k++) if (!(seen[y - k] ?? false) || !(seen[y + k] ?? false)) out[y] = NaN;
  }
  // a strip far dimmer than the rows a few degrees either side is the rings across the disc, or their shadow
  const reach = Math.round(h * 0.045);
  const kept = Float64Array.from(out);
  for (let y = 0; y < h; y++) {
    if (Number.isNaN(kept[y])) continue;
    const near = [];
    for (let k = -reach; k <= reach; k++) if (!Number.isNaN(kept[y + k] ?? NaN)) near.push(kept[y + k]);
    near.sort((a, b) => a - b);
    if (kept[y] < 0.8 * near[Math.floor(near.length * 0.75)]) out[y] = NaN;
  }
  return out;
}

// NaN rows filled along the profile: between two seen rows, a straight line;
// past the last seen row, that row's value.
function filled(p) {
  const out = Float64Array.from(p);
  let last = -1;
  for (let i = 0; i < out.length; i++) {
    if (Number.isNaN(out[i])) continue;
    if (last < 0) out.fill(out[i], 0, i);
    else for (let k = last + 1; k < i; k++) out[k] = out[last] + ((out[i] - out[last]) * (k - last)) / (i - last);
    last = i;
  }
  if (last >= 0) out.fill(out[last], last + 1);
  return out;
}

const smooth = (p, r) => {
  const out = new Float64Array(p.length);
  for (let i = 0; i < p.length; i++) {
    let s = 0;
    let n = 0;
    for (let k = -r; k <= r; k++) {
      const j = Math.min(p.length - 1, Math.max(0, i + k));
      const wgt = r + 1 - Math.abs(k);
      s += p[j] * wgt;
      n += wgt;
    }
    out[i] = s / n;
  }
  return out;
};

// The mean colour, in linear light, of a box of a photograph: what the
// planet's disc looked like to a camera, away from its limb.
async function patch(path, [x0, y0, x1, y1]) {
  const { width, height } = await sharp(path, { limitInputPixels: false }).metadata();
  const box = { left: Math.round(x0 * width), top: Math.round(y0 * height), width: Math.round((x1 - x0) * width), height: Math.round((y1 - y0) * height) };
  const { data } = await sharp(path, { limitInputPixels: false }).extract(box).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const sum = [0, 0, 0];
  for (let i = 0; i < data.length; i += 3) for (let c = 0; c < 3; c++) sum[c] += toLinear(data[i + c] / 255);
  return sum.map((v) => v / (data.length / 3));
}
const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toDisplay = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

const table = (path, cols) =>
  readFileSync(path, 'utf8')
    .split('\n')
    .filter((l) => /^\s*-?\d/.test(l))
    .map((l) => l.trim().split(/[\s,]+/).map(Number))
    .filter((r) => r.length > Math.max(...cols))
    .map((r) => cols.map((c) => r[c]));

// A value by latitude from rows of [latitude, value], between its samples.
function byLatitude(rows) {
  const sorted = [...rows].sort((a, b) => a[0] - b[0]);
  return (lat) => {
    if (lat <= sorted[0][0]) return sorted[0][1];
    if (lat >= sorted[sorted.length - 1][0]) return sorted[sorted.length - 1][1];
    let lo = 0;
    let hi = sorted.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid][0] <= lat) lo = mid;
      else hi = mid;
    }
    const t = (lat - sorted[lo][0]) / (sorted[hi][0] - sorted[lo][0] || 1);
    return sorted[lo][1] + (sorted[hi][1] - sorted[lo][1]) * t;
  };
}

// Legendre polynomials P0…Pn at x.
function legendre(n, x) {
  const p = [1, x];
  for (let k = 2; k <= n; k++) p[k] = ((2 * k - 1) * x * p[k - 1] - (k - 1) * p[k - 2]) / k;
  return p;
}

// Each planet: its measurements, and what is made on top of them.
// `wind(lat)`: metres a second eastward at planetographic latitude `lat`.
// `spots`: [latitude, longitude, radius in degrees, turn, shade, aspect]:
// ovals and spots of the kinds each planet shows, placed by hand.
const PLANETS = {
  saturn: {
    filters: [['saturn-2026a_f631n', 0.00378], ['saturn-2026a_f502n', 0.00278], ['saturn-2026a_f395n', 0.00225]],
    // (395 nm is violet: the blue a screen shows is nearer 450 nm, taken part of the way to the green)
    rgb: ([r, g, v]) => [r, g, v + 0.51 * (g - v)],
    photo: ['PIA06193.tif', [0.565, 0.4, 0.615, 0.6]],
    radius: 60268e3,
    wind: (dir) => byLatitude(table(join(dir, 'zenodo18362806_ds01_2018-2025_F631N_F763M_HST_1Dcorr_winds.dat'), [0, 1])),
    wound: 2.6e5,
    grain: 0.07,
    streak: 0.08,
    thin: 0.13,
    // (Saturn's cloud tops lie under haze and its eddies are small beside its jets: gently stirred, long drawn out)
    eddy: 0.45,
    shear: 0.11,
    wander: 0.55,
    // the hexagon: Cassini and Voyager put its jet at 78° north, six sides, about a degree of latitude from corner to flat
    hexagon: { lat: 77.6, depth: 1.25, width: 2.6 },
    spots: [[-41, 48, 2.4, 2.2, -0.06, 1.5], [36, 212, 3.2, -1.9, 0.08, 1.7], [-57, 301, 1.6, 2.4, -0.05, 1.3], [-33, 160, 1.3, 2.0, 0.05, 1.4], [62, 95, 1.2, -2.0, -0.04, 1.3]],
    relief: 0.9,
  },
  uranus: {
    filters: [['uranus-2026a_f657n', 0.00437], ['uranus-2026a_f547m', 0.0028], ['uranus-2026a_f467m', 0.00315]],
    rgb: (c) => c,
    photo: ['PIA18182.tif', [0.4, 0.4, 0.6, 0.6]],
    radius: 25559e3,
    // Sromovsky et al. 2015 (arXiv:1512.05009, table 5, fit 1): the drift in degrees an hour as ten even Legendre
    // terms of the sine of latitude, turned to metres a second on the planet's own figure
    wind: () => {
      const C = [-1.245225, -3.582487, -0.118185, 0.848593, 0.315199, -0.188857, -0.263077, -0.026728, 0.104192, 0.059944];
      return (lat) => {
        const t = (lat * Math.PI) / 180;
        const P = legendre(18, Math.sin(t));
        let drift = 0;
        for (let i = 0; i < C.length; i++) drift += C[i] * P[2 * i];
        const R = 25559e3 / Math.sqrt(1 + (24973 / 25559) ** 2 * Math.tan(Math.min(1.55, Math.abs(t))) ** 2);
        return (-drift * Math.PI * R) / (180 * 3600);
      };
    },
    wound: 3.2e5,
    grain: 0.018,
    streak: 0.024,
    thin: 0.022,
    eddy: 0.5,
    shear: 0.05,
    wander: 0.3,
    spots: [[38, 120, 1.5, 1.6, 0.05, 1.8], [-29, 250, 1.3, -1.6, -0.035, 1.5]],
    relief: 0.35,
  },
  neptune: {
    filters: [['neptune-2026a_f657n', 0.00413], ['neptune-2026a_f547m', 0.00257], ['neptune-2026a_f467m', 0.00495]],
    rgb: (c) => c,
    photo: ['PIA01492.tif', [0.42, 0.25, 0.58, 0.4]],
    radius: 24764e3,
    // Sromovsky et al. 1993, Voyager 2, as quoted by Fitzpatrick et al. 2014 (arXiv:1312.2676, table 1)
    wind: () => (lat) => -398 + 0.188 * lat * lat - 1.2e-5 * lat ** 4,
    wound: 1.1e5,
    grain: 0.075,
    streak: 0.065,
    thin: 0.085,
    eddy: 0.8,
    shear: 0.06,
    wander: 0.45,
    // a dark anticyclone with bright methane cloud on its poleward edge, as Voyager's and Hubble's were; a small one south
    spots: [[-21, 205, 6.2, 1.5, -0.2, 2.0], [-54, 80, 2.0, 1.7, -0.14, 1.5], [33, 310, 1.6, -1.5, 0.1, 2.4]],
    bright: [[-27.5, 207, 5.5, 0.9, 1.1], [-24.5, 190, 2.2, 0.5, 0.9], [28, 40, 9, 0.6, 0.5], [27, 120, 6, 0.45, 0.4], [-42, 300, 7, 0.5, 0.5], [-70, 150, 4, 0.5, 0.55], [-33, 20, 5, 0.4, 0.45]],
    relief: 0.6,
  },
};

// The eddies a planet's clouds are carried through. Where the measured wind
// shears most, on the flanks of its jets, waves and eddies grow (that is
// where the real ones are seen to); each flank gets a band of them a few
// degrees wide, riding at that flank's own wind, changing slowly, with a
// weak field of small eddies everywhere between. The flow is kinematic: it
// is laid down, not solved for, and it has no divergence (it is the curl of
// a stream function), so cloud is folded and drawn out but never piled up.
// The planet's whole wind is not used to carry the clouds, only a small
// share of how it differs from latitude to latitude (`P.shear`): carried by
// all of it for the days this takes, every cloud would be a hair-thin streak.
//
//   eddies(P, wind, name) → { G, GH, S, steps, u, v, drift(lat) }: u and v in degrees a step on a G × GH grid at S moments
function eddies(P, wind, name) {
  const G = 2048;
  const GH = G / 2;
  const S = 12;
  const steps = P.steps ?? 72;
  const noise = seeded(`${name}-flow`);
  const D = Math.PI / 180;
  // the flanks: latitudes where the wind changes fastest with latitude, at least 2.5° apart
  const shear = [];
  for (let lat = -84; lat <= 84; lat += 0.25) shear.push([lat, Math.abs(wind(lat + 0.5) - wind(lat - 0.5))]);
  const flanks = [];
  for (const [lat, sh] of [...shear].sort((a, b) => b[1] - a[1])) {
    if (sh < 4 || flanks.length >= 40) break;
    if (flanks.every((f) => Math.abs(f.lat - lat) > 2.5)) flanks.push({ lat, sh });
  }
  const top = Math.max(...flanks.map((f) => f.sh), 1);
  // the share of the wind's difference that carries: degrees a step, eastward
  const day = 86400;
  const drift = (lat) => ((P.shear ?? 0.03) * wind(lat) * (day / steps) * 6) / (P.radius * D * Math.max(0.15, Math.cos(lat * D)));
  const u = new Float32Array(S * G * GH);
  const v = new Float32Array(S * G * GH);
  const psi = new Float32Array(G * GH);
  const strength = P.eddy ?? 1;
  for (let s = 0; s < S; s++) {
    const t = s / (S - 1);
    psi.fill(0);
    for (let y = 0; y < GH; y++) {
      const lat = 90 - ((y + 0.5) / GH) * 180;
      const cl = Math.max(0.2, Math.cos(lat * D));
      // which flanks reach this latitude
      const near = flanks.filter((f) => Math.abs(f.lat - lat) < 7);
      for (let x = 0; x < G; x++) {
        const lon = ((x + 0.5) / G) * 360;
        let p = 0;
        for (let j = 0; j < near.length; j++) {
          const f = near[j];
          const wdt = 2.2;
          const env = Math.exp(-(((lat - f.lat) / wdt) ** 2));
          if (env < 0.01) continue;
          // eddies about as long as the band is wide, moving with the flank, changing as time goes
          const l = (lon - drift(f.lat) * t * steps) * D;
          const m = (360 * cl) / (2.6 * wdt);
          const ring = m / (2 * Math.PI);
          p += (f.sh / top) ** 0.6 * env * (noise.at(ring * Math.cos(l) + f.lat, ring * Math.sin(l), lat * 0.28 + t * 0.9) + 0.5 * noise.at(2 * ring * Math.cos(l) + 9, 2 * ring * Math.sin(l) + f.lat, lat * 0.6 + t * 1.6));
        }
        // the small eddies everywhere
        const l = lon * D;
        p += 0.22 * noise.at(40 * cl * Math.cos(l), 40 * cl * Math.sin(l), lat * 0.9 + t * 1.3) + 0.1 * noise.at(90 * cl * Math.cos(l) + 3, 90 * cl * Math.sin(l), lat * 2 + t * 2);
        psi[y * G + x] = p;
      }
    }
    // the flow round the stream function: east is its fall northward, north its rise eastward (degrees a step)
    const scale = (strength * 5.5) / steps;
    const dy = 180 / GH;
    const dx = 360 / G;
    for (let y = 0; y < GH; y++) {
      const lat = 90 - ((y + 0.5) / GH) * 180;
      const cl = Math.max(0.2, Math.cos(lat * D));
      const yn = Math.max(0, y - 1);
      const ys = Math.min(GH - 1, y + 1);
      for (let x = 0; x < G; x++) {
        const xe = (x + 1) % G;
        const xw = (x + G - 1) % G;
        const i = s * G * GH + y * G + x;
        // (stilled toward a pole, where a degree of longitude is no distance and the grid's rows meet)
        const still = Math.min(1, Math.max(0, (86 - Math.abs(lat)) / 8));
        u[i] = ((-scale * (psi[yn * G + x] - psi[ys * G + x])) / ((ys - yn) * dy) / cl) * still;
        v[i] = ((scale * (psi[y * G + xe] - psi[y * G + xw])) / (2 * dx * cl)) * still;
      }
    }
  }
  return { G, GH, S, steps, u, v, drift };
}

async function bakePlanet(dir, name, W) {
  const P = PLANETS[name];
  const H = W / 2;
  console.log(name);
  // the measured colour by latitude, linear light, north first
  const raw = P.filters.map(([file, scale]) => zonal(join(dir, `hlsp_opal_hst_wfc3-uvis_${file}_v1_globalmap.fits`), scale));
  const rows = raw[0].length;
  // (a row is kept only where every filter kept it, so no colour is made of two rows' halves)
  const seen = Float64Array.from({ length: rows }, (_, i) => (raw.some((b) => Number.isNaN(b[i])) ? NaN : 1));
  const bands = raw.map((b) => smooth(filled(b.map((v, i) => (Number.isNaN(seen[i]) ? NaN : v))), 1));
  let profile = Array.from({ length: rows }, (_, i) => P.rgb(bands.map((b) => b[i])));
  // a polar cap the telescope never saw takes the rows as far the other side of the equator, where those were seen
  // (Uranus's whole southern half; a few degrees at one pole of the others); rows unseen between seen ones were
  // filled along the profile above
  const first = seen.findIndex((v) => !Number.isNaN(v));
  const last = rows - 1 - [...seen].reverse().findIndex((v) => !Number.isNaN(v));
  profile = profile.map((c, i) => ((i < first || i > last) && rows - 1 - i >= first && rows - 1 - i <= last ? profile[rows - 1 - i] : c));
  // (and the join between what was seen and what was turned over is eased across a few degrees, so no line shows)
  if (first > 0 || last < rows - 1) {
    const r = Math.round(rows * 0.02);
    const eased = profile.map((c) => [...c]);
    for (const edge of [first, last]) {
      for (let i = Math.max(0, edge - 3 * r); i <= Math.min(rows - 1, edge + 3 * r); i++) {
        const sum = [0, 0, 0];
        let n = 0;
        for (let k = -r; k <= r; k++) {
          const row = profile[Math.min(rows - 1, Math.max(0, i + k))];
          for (let ch = 0; ch < 3; ch++) sum[ch] += row[ch];
          n++;
        }
        eased[i] = sum.map((v) => v / n);
      }
    }
    profile = eased;
  }
  // the balance: the profile's mean over the disc brought to the photograph's
  const mean = [0, 0, 0];
  let area = 0;
  for (let i = 0; i < rows; i++) {
    const wgt = Math.cos(((0.5 - (i + 0.5) / rows) * Math.PI) * 0.98);
    for (let c = 0; c < 3; c++) mean[c] += profile[i][c] * wgt;
    area += wgt;
  }
  const want = await patch(join(dir, P.photo[0]), P.photo[1]);
  const gain = want.map((v, c) => v / (mean[c] / area));
  profile = profile.map((c) => c.map((v, k) => v * gain[k]));
  const colourAt = (lat, out) => {
    const f = Math.min(rows - 1.001, Math.max(0, (0.5 - lat / 180) * rows - 0.5));
    const i = Math.floor(f);
    const t = f - i;
    for (let c = 0; c < 3; c++) out[c] = profile[i][c] * (1 - t) + profile[i + 1][c] * t;
  };

  const wind = P.wind(dir);
  const noise = seeded(name);
  const rgb = Buffer.alloc(W * H * 3);
  const height = new Float32Array(W * H);
  const c = [0, 0, 0];
  const dither = seeded(`${name}-dither`).random;
  const D = Math.PI / 180;
  const flow = eddies(P, wind, name);
  const { G, GH, S, steps, u: FU, v: FV, drift } = flow;
  for (let y = 0; y < H; y++) {
    const lat0 = 90 - ((y + 0.5) / H) * 180;
    for (let x = 0; x < W; x++) {
      let lon = ((x + 0.5) / W) * 360;
      let lat = lat0;
      let tone = 0;
      // the ovals: the ground of the lookup turned about each one's middle, more the nearer it
      for (const [sLat, sLon, r, turn, shade, aspect] of P.spots) {
        const dx = ((((lon - sLon + 540) % 360) - 180) * Math.cos(sLat * D)) / aspect;
        const dy = lat - sLat;
        const q = (dx * dx + dy * dy) / (r * r);
        if (q > 9) continue;
        const a = turn * Math.exp(-q * 1.4);
        const rx = dx * Math.cos(a) - dy * Math.sin(a);
        const ry = dx * Math.sin(a) + dy * Math.cos(a);
        lon = sLon + (rx * aspect) / Math.cos(sLat * D);
        lat = sLat + ry;
        // a core of its own shade inside a thin collar of the other
        tone += shade * (Math.exp(-q * 2.2) - 0.35 * Math.exp(-((Math.sqrt(q) - 1.15) ** 2) * 9));
      }
      // Where this cloud came from: the texel carried back through the eddies, step by step, to the start.
      // (the flow is known on a grid at S moments; between them and between its points it is taken in proportion)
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
        const i00 = y0 * G + xa;
        const i10 = y0 * G + xb;
        const i01 = (y0 + 1) * G + xa;
        const i11 = (y0 + 1) * G + xb;
        const w00 = (1 - fx) * (1 - fy);
        const w10 = fx * (1 - fy);
        const w01 = (1 - fx) * fy;
        const w11 = fx * fy;
        const a = s0 * G * GH;
        const b = a + G * GH;
        const uu = (FU[a + i00] * w00 + FU[a + i10] * w10 + FU[a + i01] * w01 + FU[a + i11] * w11) * (1 - ft) + (FU[b + i00] * w00 + FU[b + i10] * w10 + FU[b + i01] * w01 + FU[b + i11] * w11) * ft;
        const vv = (FV[a + i00] * w00 + FV[a + i10] * w10 + FV[a + i01] * w01 + FV[a + i11] * w11) * (1 - ft) + (FV[b + i00] * w00 + FV[b + i10] * w10 + FV[b + i01] * w01 + FV[b + i11] * w11) * ft;
        lo -= uu + drift(la);
        la -= vv;
        if (la > 89.5) la = 89.5;
        else if (la < -89.5) la = -89.5;
      }
      const cl = Math.cos(la * D);
      const px = cl * Math.cos(lo * D);
      const py = cl * Math.sin(lo * D);
      const pz = Math.sin(la * D);
      // the colour is the band's the cloud started in: so a band's edge is folded and drawn out as its clouds were
      let look = la;
      if (P.hexagon && lat > 60) look += P.hexagon.depth * Math.cos(6 * lon * D) * Math.exp(-(((lat - P.hexagon.lat) / P.hexagon.width) ** 2));
      colourAt(look, c);
      // the clouds' own texture, laid down round at the start and carried: broad, fine, and the thin bands
      const calm = Math.min(1, Math.cos(lat * D) * 2.2 + 0.25);
      const broad = fbm(noise, px * 26 + 11, py * 26, pz * 26, 5);
      const fine = fbm(noise, px * 120 - 7, py * 120, pz * 120, 5);
      const thin = fbm(noise, px * 1.3 + 40, py * 1.3, look * 2.3, 6);
      let k = 1 + calm * (P.grain * (1.1 * broad + 0.7 * fine) + P.thin * thin) + tone;
      for (const [bLat, bLon, bw, bh, lift] of P.bright ?? []) {
        // bright cloud: long along the wind, thin across it, broken by the carried texture
        const dx = (((lon - bLon + 540) % 360) - 180) * Math.cos(bLat * D);
        const dy = lat - bLat;
        const q = (dx / bw) ** 2 + (dy / bh) ** 2;
        if (q < 6) k += lift * Math.exp(-q) * Math.max(0, 0.55 + 1.6 * broad + 0.8 * fine);
      }
      const i = (y * W + x) * 3;
      const d = (dither() - 0.5) / 255;
      for (let ch = 0; ch < 3; ch++) rgb[i + ch] = Math.min(255, Math.max(0, Math.round((toDisplay(Math.max(0, c[ch] * k)) + d) * 255)));
      // the cloud tops' height: bright cloud stands higher, and the texture is its relief
      height[y * W + x] = (0.6 * (c[1] * k) + 0.35 * broad + 0.12 * fine + 0.1 * thin + 0.5 * tone) * calm;
    }
    if (y % 256 === 0) process.stdout.write(`  row ${y} of ${H}\r`);
  }
  await mkdir(OUT, { recursive: true });
  const full = sharp(rgb, { raw: { width: W, height: H, channels: 3 }, limitInputPixels: false });
  for (const w of LEVELS.filter((v) => v <= W)) {
    const file = `${name}-${LABEL[w]}.webp`;
    await (w === W ? full.clone() : full.clone().resize(w, w / 2, { kernel: 'lanczos3' })).webp({ quality: 92, effort: 6 }).toFile(join(OUT, file));
    console.log(`  solar/${file}  ${w} × ${w / 2}  ${((await stat(join(OUT, file))).size / 1048576).toFixed(2)} MB`);
    // the relief at this size: the height averaged down, then its slopes (a unit of height is 40 km of cloud top)
    const k = W / w;
    const h = new Float32Array(w * (w / 2));
    for (let yy = 0; yy < w / 2; yy++) {
      for (let xx = 0; xx < w; xx++) {
        let sum = 0;
        for (let dy = 0; dy < k; dy++) for (let dx = 0; dx < k; dx++) sum += height[(yy * k + dy) * W + xx * k + dx];
        h[yy * w + xx] = (sum / (k * k)) * 40e3;
      }
    }
    const n = normals(h, w, { radius: P.radius, steep: P.relief * 1.6 });
    const nfile = `${name}-normal-${LABEL[w]}.webp`;
    await sharp(n, { raw: { width: w, height: w / 2, channels: 3 }, limitInputPixels: false }).webp({ quality: 92, effort: 6 }).toFile(join(OUT, nfile));
    console.log(`  solar/${nfile}  ${((await stat(join(OUT, nfile))).size / 1048576).toFixed(2)} MB`);
  }
}
const LEVELS = [16384, 8192, 4096, 2048, 1024];
const LABEL = { 16384: '16k', 8192: '8k', 4096: '4k', 2048: '2k', 1024: '1k' };

// Saturn's rings, by radius: a strip RING.inner to RING.outer kilometres
// from the planet's middle, left to right. Two files a size:
//   saturn-rings: the colour (Cassini's strip, its hue; Voyager's lit scan, its brightness), and in alpha how much
//     of a ray straight through is stopped (1 − e^−τ, Cassini UVIS, averaged over the texel)
//   saturn-rings-light: red, the lit side's brightness (Voyager 2); green, the unlit side's (Voyager 1: what comes
//     through); blue, the optical depth itself over 5, for a renderer that slants its rays
export const RING = Object.freeze({ inner: 74000, outer: 141000 });
async function bakeRings(dir, W) {
  console.log('rings');
  const u = (r) => (r - RING.inner) / (RING.outer - RING.inner);
  const bin = (rows, value) => {
    const sum = new Float64Array(W);
    const n = new Uint32Array(W);
    for (const [r, v] of rows) {
      const i = Math.floor(u(r) * W);
      if (i < 0 || i >= W || !Number.isFinite(v)) continue;
      sum[i] += value(v);
      n[i]++;
    }
    const out = new Float64Array(W).fill(NaN);
    for (let i = 0; i < W; i++) if (n[i]) out[i] = sum[i] / n[i];
    return out;
  };
  // (UVIS: column 1 the radius, column 5 the normal optical depth, −1 where the star was lost)
  const tau = table(join(dir, 'UVIS_HSP_2008_231_BETCEN_I_TAU01KM.TAB'), [0, 4]).filter(([, t]) => t >= 0);
  const stopped = bin(tau, (t) => 1 - Math.exp(-t));
  const depth = bin(tau, (t) => Math.min(5, t));
  const lit = bin(table(join(dir, 'IS2_P0001_V01_KM002.TAB'), [0, 1]), (v) => Math.max(0, v));
  const unlit = bin(table(join(dir, 'IS1_P0001_V01_KM002.TAB'), [0, 1]), (v) => Math.max(0, v));
  const zero = (p) => p.map((v) => (Number.isNaN(v) ? 0 : v));
  const litMax = Math.max(...zero(lit));
  const unlitMax = Math.max(...zero(unlit));
  // the hue by radius: Cassini's strip, 74,565 to 136,780 km left to right, each column's median
  const strip = join(dir, 'PIA06175.tif');
  const { width: sw, height: sh } = await sharp(strip).metadata();
  const { data: sdata } = await sharp(strip).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  // (a column too dark to have a hue, the gaps and past the A ring's edge, or burnt out to white, the brightest of
  // the B ring, takes the hue of the nearest column that has one)
  const hues = [];
  for (let x = 0; x < sw; x++) {
    const col = [[], [], []];
    for (let y = Math.round(sh * 0.3); y < sh * 0.7; y += 8) for (let c = 0; c < 3; c++) col[c].push(sdata[(y * sw + x) * 3 + c]);
    const raw = col.map((v) => v.sort((a, b) => a - b)[v.length >> 1]);
    const med = raw.map((v) => toLinear(v / 255));
    const top = Math.max(...med);
    hues.push(top < 0.02 || Math.max(...raw) >= 235 ? null : med.map((v) => v / top));
  }
  for (let x = 0, last = null; x < sw; x++) {
    if (hues[x]) last = hues[x];
    else if (last) hues[x] = last;
  }
  for (let x = sw - 1, last = null; x >= 0; x--) {
    if (hues[x]) last = hues[x];
    else hues[x] = last ?? [1, 0.93, 0.85];
  }
  // the hue taken broadly (about 600 km of radius), since the strip's three colours are not registered to a texel at
  // a sharp edge; and never bluer than grey: the rings' ice reflects less toward the blue at every radius measured
  const broad = hues.map((_, x) => {
    const sum = [0, 0, 0];
    let n = 0;
    for (let k = -30; k <= 30; k++) {
      const hgt = hues[Math.min(sw - 1, Math.max(0, x + k * 2))];
      for (let c = 0; c < 3; c++) sum[c] += hgt[c];
      n++;
    }
    const m = sum.map((v) => v / n);
    return [1, Math.min(1, m[1] / m[0]), Math.min(m[1] / m[0], m[2] / m[0])];
  });
  const hue = (r) => broad[Math.min(sw - 1, Math.max(0, Math.round(((r - 74565) / (136780 - 74565)) * (sw - 1))))];
  const rgba = Buffer.alloc(W * 4);
  const light = Buffer.alloc(W * 3);
  const L = zero(lit);
  const U = zero(unlit);
  const S = zero(stopped);
  const T = zero(depth);
  for (let i = 0; i < W; i++) {
    const r = RING.inner + ((i + 0.5) / W) * (RING.outer - RING.inner);
    const h = hue(r);
    // where Voyager's scan stops short (past 138,700 km) the brightness follows what is stopped
    const bright = Number.isNaN(lit[i]) ? S[i] * 0.6 : Math.min(1, L[i] / litMax);
    for (let c = 0; c < 3; c++) rgba[i * 4 + c] = Math.round(toDisplay(Math.min(1, h[c] * (0.25 + 0.75 * bright))) * 255);
    rgba[i * 4 + 3] = Math.round(S[i] * 255);
    light[i * 3] = Math.round(Math.min(1, L[i] / litMax) * 255);
    light[i * 3 + 1] = Math.round(Math.min(1, U[i] / unlitMax) * 255);
    light[i * 3 + 2] = Math.round((T[i] / 5) * 255);
  }
  await mkdir(OUT, { recursive: true });
  for (const w of LEVELS.filter((v) => v <= W)) {
    for (const [file, buf, channels] of [[`saturn-rings-${LABEL[w]}.webp`, rgba, 4], [`saturn-rings-light-${LABEL[w]}.webp`, light, 3]]) {
      // (eight rows of the one line: a strip, kept lossless so the gaps stay sharp)
      const rowsOf = Buffer.concat(new Array(8).fill(buf));
      let img = sharp(rowsOf, { raw: { width: W, height: 8, channels } });
      if (w !== W) img = img.resize(w, 8, { kernel: 'lanczos3', fit: 'fill' });
      await img.webp({ lossless: true, effort: 6 }).toFile(join(OUT, file));
      console.log(`  solar/${file}  ${w} × 8  ${((await stat(join(OUT, file))).size / 1024).toFixed(0)} kB`);
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [cmd, dir, ...rest] = process.argv.slice(2);
  if (!dir || !['fetch', 'bake'].includes(cmd)) {
    console.error('usage: node scripts/giant-maps.mjs fetch|bake <folder> [saturn] [uranus] [neptune] [rings] [--width 8192]');
    process.exit(1);
  }
  if (cmd === 'fetch') await fetchAll(dir);
  else {
    const at = rest.indexOf('--width');
    const W = at >= 0 ? Number(rest[at + 1]) : 8192;
    const only = rest.filter((a, i) => !a.startsWith('--') && i !== at + 1);
    for (const name of Object.keys(PLANETS)) if (!only.length || only.includes(name)) await bakePlanet(dir, name, W);
    if (!only.length || only.includes('rings')) await bakeRings(dir, W);
  }
}
