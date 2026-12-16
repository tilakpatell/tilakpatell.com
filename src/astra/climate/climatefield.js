// A world's long-term climate, made once from its own geography and held on a
// coarse cube-sphere grid: what the land is like year round, not this hour's
// weather (weather.js, precip.js). Temperature from latitude, altitude and
// season; prevailing winds by circulation cell (trades, westerlies, polar
// easterlies); precipitation as moisture carried from the sea along those
// winds and rained out by lift, so the land behind a range lies in its shadow.
//
// One world for every player: only + − × ÷ and sqrt decide a number here
// (each correctly rounded in IEEE doubles, so every engine agrees), never
// Math.sin, exp, pow or log, and every field is stored quantised. The same
// seed and the same heights give the same bytes on every machine
// (climatefield.test.js pins a world's hash and reads this file for the rule).
//
//   climateField(world, heightAt, {face}) → field
//     world: {seed, radiusKm, kelvin (mean surface, K), tilt (deg), gravity (m/s²)}
//     heightAt(x, y, z) → metres above sea level on the unit direction (≤ 0 is sea)
//   field.at(x, y, z, out = {}, h) → out: tMean, tWarm, tCold (°C; at h metres when
//     given, else at the cell's own height), precip (mm a year), dry (months a year
//     drier than twice their °C, Köppen's rule), windE, windN (m/s), cont (0 at sea,
//     1 deep inland), h (the cell's metres), lapse (°C a km)
//   field.hash() → a 32-bit FNV hash of every stored field
//   field.face, field.cells, field.fields
//
// Calibrated on the Earth's zonal means: sea level 27 °C at the equator to
// −20 °C at the poles; 5.5 °C a km at the ground; rainforest 2,000 mm and more under the ITCZ,
// deserts under 250 mm at the subtropical highs and in the lee of ranges.
// https://www.ncei.noaa.gov/access/monitoring/global-temperature-anomalies/mean
// https://www.britannica.com/science/Koppen-climate-classification

const { abs, floor, max, min, sqrt } = Math;
const sat = (x) => min(1, max(0, x));
export const smooth = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const bump = (x, c, w) => { const d = (x - c) / w, t = sat(1 - d * d); return t * t; };

// 2^x without Math.pow: an integer power by doubling and a cubic on the
// fraction (error under 0.1 %, enough for the air's water capacity).
export function pow2(x) {
  const i = floor(x), f = x - i;
  let p = 1 + f * (0.6951786 + f * (0.2261322 + f * 0.0780439));
  if (i > 0) for (let k = 0; k < i && k < 64; k++) p *= 2;
  else for (let k = 0; k > i && k > -64; k--) p *= 0.5;
  return p;
}
// The air's water at saturation, 1 at 25 °C, doubling every 10.5 °C (Clausius–Clapeyron).
export const holds = (t) => pow2((t - 25) / 10.5);

// The month's place in the year, as cos(2πm/12): literals, not Math.cos.
const SEASON = [1, 0.8660254037844387, 0.5, 0, -0.5, -0.8660254037844387, -1, -0.8660254037844387, -0.5, 0, 0.5, 0.8660254037844387];

// The cube's six faces: a direction from (u, v) ∈ [−1, 1]² and back.
export function dirOf(face, u, v, out = [0, 0, 0]) {
  let x, y, z;
  switch (face) {
    case 0: x = 1; y = v; z = -u; break;
    case 1: x = -1; y = v; z = u; break;
    case 2: x = u; y = 1; z = -v; break;
    case 3: x = u; y = -1; z = v; break;
    case 4: x = u; y = v; z = 1; break;
    default: x = -u; y = v; z = -1;
  }
  const l = sqrt(x * x + y * y + z * z);
  out[0] = x / l; out[1] = y / l; out[2] = z / l;
  return out;
}
export function faceOf(x, y, z, out = [0, 0, 0]) {
  const ax = abs(x), ay = abs(y), az = abs(z);
  if (ax >= ay && ax >= az) { out[0] = x > 0 ? 0 : 1; out[1] = (x > 0 ? -z : z) / ax; out[2] = y / ax; }
  else if (ay >= az) { out[0] = y > 0 ? 2 : 3; out[1] = x / ay; out[2] = (y > 0 ? -z : z) / ay; }
  else { out[0] = z > 0 ? 4 : 5; out[1] = (z > 0 ? x : -x) / az; out[2] = y / az; }
  return out;
}

// The prevailing wind at a direction, east and north in m/s, for a world
// turning prograde: easterly trades to 30°, westerlies to 60°, polar easterlies,
// the trades and polar winds bending toward the equator, the westerlies poleward.
// Latitude is read as y = sin(latitude): 30° is 0.5, 60° is 0.866.
export function windAt(y, jet = 1) {
  const s = abs(y), side = y < 0 ? -1 : 1;
  const trades = 1 - smooth(0.4, 0.56, s), west = smooth(0.42, 0.6, s) * (1 - smooth(0.8, 0.92, s)), polar = smooth(0.82, 0.95, s);
  const east = jet * (-7 * trades + 9 * west - 4 * polar);
  const north = jet * side * (-2.6 * trades * smooth(0, 0.12, s) + 1.6 * west - 1.6 * polar);
  return [east, north];
}

// Large-scale lift a month brings, 0 to about 1.2: the ITCZ under the sun,
// the storm tracks at 40–65°, sinking air at the subtropical highs.
function lift(y, itcz) {
  const s = abs(y);
  return 0.22 + 1.0 * bump(y - itcz, 0, 0.3) + 0.85 * bump(s - 0.4 * abs(itcz), 0.78, 0.24) - 0.14 * bump(s, 0.47, 0.14);
}

function hash32(i, j, k, seed) {
  let h = Math.imul(i, 0x27d4eb2d) ^ Math.imul(j, 0x165667b1) ^ Math.imul(k, 0x9e3779b1) ^ Math.imul(seed | 0, 0x85ebca77);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
// Value noise in 3D from an integer hash, −1 … 1: deterministic on every engine.
export function valueNoise(x, y, z, seed) {
  const ix = floor(x), iy = floor(y), iz = floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), sz = fz * fz * (3 - 2 * fz);
  const c = (a, b, d) => hash32(ix + a, iy + b, iz + d, seed);
  const l = (a, b, t) => a + (b - a) * t;
  const v = l(l(l(c(0, 0, 0), c(1, 0, 0), sx), l(c(0, 1, 0), c(1, 1, 0), sx), sy),
    l(l(c(0, 0, 1), c(1, 0, 1), sx), l(c(0, 1, 1), c(1, 1, 1), sx), sy), sz);
  return 2 * v - 1;
}

// Stored fields, in this order, as Int16: tenths of °C, mm, months, tenths of m/s, thousandths, metres.
export const FIELDS = ['tMean', 'tWarm', 'tCold', 'precip', 'dry', 'windE', 'windN', 'cont', 'h'];
const SCALE = [10, 10, 10, 1, 1, 10, 10, 1000, 1];
const q16 = (x) => max(-32768, min(32767, Math.round(x)));

export function climateField(world, heightAt, { face = 64 } = {}) {
  const F = face, cells = 6 * F * F, R = world.radiusKm;
  const seed = world.seed | 0;
  const meanC = (world.kelvin ?? 288) - 273.15;
  // Zonal means fitted to the Earth's: 27, 19, 10, 0 and −25 °C at 0, 30, 45, 60 and 90°. Over a
  // sphere y², y⁴ and y¹² average 1/3, 1/5 and 1/13, so the profile's mean is the world's own.
  const zonal = (y) => {
    const y2 = y * y, y4 = y2 * y2, y12 = y4 * y4 * y4;
    return meanC + 30 / 3 + 8 / 5 + 16 / 13 - 30 * y2 - 8 * y4 - 16 * y12;
  };
  // The ground's own lapse rate, 5.5 °C a km (a plateau heats its air: La Paz at 3.6 km
  // averages 8 °C), not the free air's 6.5; it scales with gravity.
  const lapse = min(8, max(3.2, 5.5 * (world.gravity ?? 9.81) / 9.81));
  const tilt = min(60, max(0, world.tilt ?? 23.44)) / 57.29577951308232;
  const tiltY = tilt - tilt * tilt * tilt / 6; // sin(tilt), its Taylor terms
  const season = tiltY / 0.3977; // 1 for the Earth's 23.4°
  const cellKm = 1.5707963267948966 * R / F;
  const dir = new Float64Array(cells * 3), hgt = new Float64Array(cells);
  const p = [0, 0, 0], q = [0, 0, 0];

  for (let f = 0, c = 0; f < 6; f++) for (let j = 0; j < F; j++) for (let i = 0; i < F; i++, c++) {
    dirOf(f, ((i + 0.5) / F) * 2 - 1, ((j + 0.5) / F) * 2 - 1, p);
    dir[c * 3] = p[0]; dir[c * 3 + 1] = p[1]; dir[c * 3 + 2] = p[2];
    hgt[c] = heightAt(p[0], p[1], p[2]);
  }
  const cellAt = (x, y, z) => {
    faceOf(x, y, z, q);
    const i = min(F - 1, max(0, floor(((q[1] + 1) / 2) * F))), j = min(F - 1, max(0, floor(((q[2] + 1) / 2) * F)));
    return q[0] * F * F + j * F + i;
  };
  const sample = (arr, x, y, z) => {
    faceOf(x, y, z, q);
    const fu = min(F - 1, max(0, ((q[1] + 1) / 2) * F - 0.5)), fv = min(F - 1, max(0, ((q[2] + 1) / 2) * F - 0.5));
    const i = min(F - 2, floor(fu)), j = min(F - 2, floor(fv)), a = fu - i, b = fv - j, o = q[0] * F * F + j * F + i;
    return (arr[o] * (1 - a) + arr[o + 1] * a) * (1 - b) + (arr[o + F] * (1 - a) + arr[o + F + 1] * a) * b;
  };

  // Distance from the sea, by breadth-first steps across the grid (and its faces' seams).
  const reach = new Int32Array(cells).fill(-1), queue = new Int32Array(cells);
  let head = 0, tail = 0;
  for (let c = 0; c < cells; c++) if (hgt[c] <= 0) { reach[c] = 0; queue[tail++] = c; }
  const step = 2 / F, nb = [0, 0, 0];
  while (head < tail) {
    const c = queue[head++], f = floor(c / (F * F)), r = c - f * F * F, j = floor(r / F), i = r - j * F;
    const u = ((i + 0.5) / F) * 2 - 1, v = ((j + 0.5) / F) * 2 - 1;
    for (let k = 0; k < 4; k++) {
      dirOf(f, u + (k === 0 ? step : k === 1 ? -step : 0), v + (k === 2 ? step : k === 3 ? -step : 0), nb);
      const n = cellAt(nb[0], nb[1], nb[2]);
      if (reach[n] < 0) { reach[n] = reach[c] + 1; queue[tail++] = n; }
    }
  }
  const allLand = tail === 0;

  const out = FIELDS.map(() => new Int16Array(cells));
  const traceSteps = min(64, max(8, Math.ceil(3200 / cellKm)));
  const ds = 1.5707963267948966 / F; // radians, one cell
  const path = new Float64Array((traceSteps + 1) * 3);
  // A share of the water lost a cell inland: about half of what rains is given back by
  // plants and soil, so air crossing 1,000 km of wet land keeps some 90 % of it.
  const landLoss = 0.11 * cellKm / 1000;

  // Back along the wind from a place, then forward with a parcel of air: what reaches it, and
  // what its own slope wrings out. got = [the water arriving, the water condensed on the last steps].
  const got = [0, 0];
  function parcel(x, y, z, h, tSea) {
    let px = x, py = y, pz = z, n = 0;
    path[0] = x; path[1] = y; path[2] = z;
    for (; n < traceSteps; n++) {
      const [we, wn] = windAt(py);
      const sp = sqrt(we * we + wn * wn), go = ds * max(0.15, sp / 7) / max(1e-9, sp);
      const hx = sqrt(px * px + pz * pz);
      if (hx < 1e-6) break;
      const ex = -pz / hx, ez = px / hx, nx = -px * py / hx, ny = hx, nz = -pz * py / hx;
      px -= go * (we * ex + wn * nx); py -= go * wn * ny; pz -= go * (we * ez + wn * nz);
      const l = sqrt(px * px + py * py + pz * pz);
      px /= l; py /= l; pz /= l;
      path[(n + 1) * 3] = px; path[(n + 1) * 3 + 1] = py; path[(n + 1) * 3 + 2] = pz;
    }
    let water = 0.45 * holds(tSea), prevH = 0, condensed = 0, arriving = 0;
    for (let k = n; k >= 0; k--) {
      const ax = path[k * 3], ay = path[k * 3 + 1], az = path[k * 3 + 2];
      const ah = k === 0 ? h : sample(hgt, ax, ay, az);
      const at = zonal(ay) - lapse * max(0, ah) / 1000;
      if (ah <= 0) water += (0.8 * holds(zonal(ay)) - water) * 0.35;  // the sea gives water back
      else water *= 1 - landLoss * lift(ay, 0);                         // rained out on land, less what plants give back
      const rise = k === n ? 0 : max(0, ah) - max(0, prevH);
      prevH = ah;
      let wrung = 0;
      if (k === 0) arriving = water;
      if (rise > 0) { wrung = water * min(0.85, rise / 2600); water -= wrung; }
      const cap = holds(at);
      if (water > cap) { wrung += water - cap; water = cap; }
      condensed = k <= 1 ? condensed + wrung * (k === 0 ? 1 : 0.5) : 0;
    }
    got[0] = arriving; got[1] = condensed;
  }

  for (let c = 0; c < cells; c++) {
    const x = dir[c * 3], y = dir[c * 3 + 1], z = dir[c * 3 + 2], h = hgt[c];
    const cont = allLand ? 1 : smooth(0, 1400, reach[c] * cellKm);
    const noise = 1.6 * valueNoise(x * 3.1, y * 3.1, z * 3.1, seed) + 0.8 * valueNoise(x * 7.3, y * 7.3, z * 7.3, seed + 1);
    const tSea = zonal(y) + noise, tHere = tSea - lapse * max(0, h) / 1000;
    // Half the year's swing: tilt and latitude make it, the sea damps it, the interior widens it.
    const amp = season * abs(y) * (5 + 17 * cont) + season * 1.5 * cont;

    // Three parcels of air, a cell apart across the wind: the air mixes sideways, so a single
    // peak casts no shadow one cell wide for 3,000 km downwind, and a range still casts its own.
    const [we0, wn0] = windAt(y), hx0 = sqrt(x * x + z * z) || 1e-9;
    const sx = (-z / hx0) * wn0 - (-x * y / hx0) * we0, sy = -hx0 * we0, sz = (x / hx0) * wn0 - (-z * y / hx0) * we0;
    const sl = sqrt(sx * sx + sy * sy + sz * sz) || 1;
    let arriving = 0, condensed = 0;
    for (let side = -1; side <= 1; side++) {
      const off = side * ds / sl, w = side === 0 ? 0.5 : 0.25;
      let ox = x + off * sx, oy = y + off * sy, oz = z + off * sz;
      const ol = sqrt(ox * ox + oy * oy + oz * oz); ox /= ol; oy /= ol; oz /= ol;
      parcel(ox, oy, oz, side === 0 ? h : sample(hgt, ox, oy, oz), tSea);
      arriving += w * got[0]; condensed += w * got[1];
    }
    // Rain goes as the square root of the water the air carries (a cold coast still gets its metre),
    // and freezing months make less of it.
    const warmth = (t) => 0.55 + 0.45 * smooth(-15, 15, t), supply = sqrt(max(0, arriving));
    let total = 0, dry = 0;
    for (let m = 0; m < 12; m++) {
      const itcz = 0.42 * tiltY * SEASON[m];
      const tm = tHere + amp * SEASON[m] * (y < 0 ? -1 : 1);
      const pm = 190 * supply * lift(y, itcz) * warmth(tm) + 320 * condensed; // what the slope wrings out, as a month's share
      total += pm;
      if (pm < 2 * tm) dry++;
    }
    const [we, wn] = windAt(y);
    const vals = [tHere, tHere + amp, tHere - amp, total, dry, we, wn, cont, h];
    for (let k = 0; k < FIELDS.length; k++) out[k][c] = q16(vals[k] * SCALE[k]);
  }

  const fl = FIELDS.map((_, k) => Float64Array.from(out[k], (v) => v / SCALE[k]));
  const field = {
    face: F, cells, lapse, fields: out,
    at(x, y, z, o = {}, hAt) {
      const l = sqrt(x * x + y * y + z * z); x /= l; y /= l; z /= l;
      for (let k = 0; k < FIELDS.length; k++) o[FIELDS[k]] = sample(fl[k], x, y, z);
      if (hAt !== undefined) {
        const d = lapse * (max(0, hAt) - max(0, o.h)) / 1000;
        o.tMean -= d; o.tWarm -= d; o.tCold -= d; o.h = hAt;
      }
      o.lapse = lapse;
      return o;
    },
    hash() {
      let hsh = 0x811c9dc5;
      for (const a of out) for (let i = 0; i < a.length; i++) { hsh = Math.imul(hsh ^ (a[i] & 0xff), 16777619); hsh = Math.imul(hsh ^ ((a[i] >> 8) & 0xff), 16777619); }
      return hsh >>> 0;
    },
  };
  return field;
}
