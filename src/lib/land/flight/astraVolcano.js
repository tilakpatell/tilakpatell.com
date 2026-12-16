// Astra's volcanic provinces use the same spherical chart for orbit, land
// generation, water contact and collision. One vent can build a shield,
// scoria cone, fissure, caldera or stratovolcano. Physical source references
// https://volcanoes.usgs.gov/vsc/glossary/stratovolcano.html
// https://www.nps.gov/articles/000/lava-flow-surface-features.htm
//
import { chartOf } from './sphere.js';
import { seeded } from '../../seeded.js';

const { sin, cos, asin, atan2, floor, max, min, abs, hypot, imul } = Math;
const TAU = 2 * Math.PI;
const smooth = (a, b, x) => {
  const t = max(0, min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// Rows wrap at the date line and contract with latitude to keep the flank
// angles independent of position. The hash uses every bit of the Astra seed.
function cell(row, col, seed) {
  let x = imul(row, 747796405) ^ imul(col, 2891336453) ^ floor(seed * 512);
  x = imul(x ^ (x >>> 16), 0x7feb352d);
  x = imul(x ^ (x >>> 15), 0x846ca68b);
  return (x ^ (x >>> 16)) >>> 0;
}
function site(row, col, seed) {
  const hash = cell(row, col, seed),
    main = row === 0 && col === 0;
  // Even at the smallest supported radius guarantee a full set of
  // morphologies, preserving the original primary vent address.
  const reserve = abs(row) <= 2 && col === 5 + abs(row);
  if (!main && !reserve && (hash & 255) > 98) return;
  const scale = main ? 1 : 0.43 + (0.55 * ((hash >>> 8) & 255)) / 255;
  const angle = main ? 0 : (TAU * ((hash >>> 16) & 255)) / 255;
  const east = main ? 0 : 3.5 * ((hash >>> 24) / 255 - 0.5);
  const north = main ? 0 : 3.5 * (((hash >>> 5) & 255) / 255 - 0.5);
  const variation = ((hash >>> 12) & 255) / 255;
  const style = reserve ? 0.2 * (row + 2.1 + 0.8 * variation) : variation;
  return { scale, angle, east, north, style };
}
const columns = (row, step) => max(1, floor((TAU * cos(row * step)) / step + 0.5));
const wrap = (x, count) => ((x % count) + count) % count;

// Lengths are relative to the spherical chart's vent scale.
const lakes = [0.099, 0.015, 0.009, 0.43, 0.15],
  runs = [2.35, 0.22, 0.91, 1.48, 2.1];
const widths = [0.014, 0.003, 0.011, 0.019, 0.018],
  levels = [0.188, 0.048, 0.07, 0.156, 0.557];
const aprons = [3.18, 1.65, 2.2, 2.89, 3.18],
  walls = [0.057, 0.023, 0.022, 0.062, 0.138];
const grades = [0.098, 0.105, 0.052, 0.121, 0.335];
const vcType = (m) => min(4, floor(m * 5 + 0.0001));
const vcLake = (m) => lakes[vcType(m)];
const vcWidth = (m) => widths[vcType(m)];
const vcRun = (m) => runs[vcType(m)];
const vcLevel = (m) => levels[vcType(m)];
const vcRift = (x) => 0.016 * sin(x * 16) + 0.005 * sin(x * 39);
function vcShore(x, y, m) {
  const lake = vcLake(m);
  if (vcType(m) === 2) return hypot(max(0, abs(x) - 0.44), y - vcRift(x)) - lake;
  // Distort a slightly elongated pit at two scales while keeping its
  // center fixed and its entire interior at one equipotential level.
  const a = x / lake,
    b = y / lake;
  return (
    hypot(x * 0.95, y * 1.06) - lake * (1 + 0.075 * sin(3.2 * a + 2.3 * b + 17 * m) + 0.034 * sin(7.1 * b - 5.4 * a + 9 * m))
  );
}
function volcanoCenterline(y, m) {
  const t = y / vcRun(m);
  return -vcRun(m) * (0.031 * sin(t * (9 + 4 * m)) + 0.013 * sin(t * 22.1) + 0.004 * sin(t * 58));
}
const vcDrain = (x, y, m) => x - volcanoCenterline(y, m);

function vent(x, y, z, seed, H, locate = false) {
  if (abs(y) > 0.975) return;
  const step = 12 * H,
    t = asin(y) / step,
    row = floor(t + 0.5);
  if (abs(row * step) > 1.3467 - 5 * H) return;
  const cols = columns(row, step);
  const u = (atan2(z, x) / TAU - 5 / 12) * cols,
    i = floor(u + 0.5),
    col = wrap(i, cols);
  const v = site(row, col, seed);
  if (!v) return;
  const { scale, angle, style } = v;
  const e = 12 * (u - i) - v.east,
    n = 12 * (t - row) - v.north;
  const a = (e * cos(angle) - n * sin(angle)) / scale,
    b = (e * sin(angle) + n * cos(angle)) / scale;
  if (a * a + b * b > 10.24) return;
  if (locate) return { a, b, row, col, cols, ...v };
  return [a, b, scale, style];
}

// Astra's own world (./astraSpec.js's, which has an `address`) has no lava sea of the site's and stands at its real
// size: it is volcanic by Astra's own word (a dry world over 1,100 K), and its vents are on Astra's own lattice
// (astra/volcano.js's nearestVolcano: a step of 10 km in the world's radius), so the event is at the vent Astra draws.
const moltenOf = (spec) => (spec.address ? spec.astra?.k === 2 && (spec.astra.eq || spec.astra.temp || 0) > 1100 : spec.water?.kind === 'lava');
const stepOf = (spec) => min(.024, (spec.address ? 10000 : 1200) / spec.round.radius);

// Place a shallow rupture in the same vent that displaces the terrain.
export function ventRupture(spec, n, random) {
  if (!moltenOf(spec)) return null;
  const H = stepOf(spec);
  const v = vent(...n, spec.astra.seed, H, true);
  if (!v || hypot(v.a,v.b) > .65) return null;
  const angle = TAU * random(), radius = vcLake(v.style) * .72 * Math.sqrt(random());
  const fissure = vcType(v.style) === 2;
  const x = fissure ? .8 * (random()-.5) : radius*cos(angle);
  const y = fissure ? vcRift(x) : radius*sin(angle);
  return ventDirection(v, H, x, y);
}

function ventDirection(v, H, x, y) {
  const longitude = TAU * (5/12 + (v.col + (v.east+v.scale*(x*cos(v.angle)+y*sin(v.angle)))/12)/v.cols);
  const latitude = H * (12*v.row + v.north + v.scale*(y*cos(v.angle)-x*sin(v.angle)));
  return [cos(longitude)*cos(latitude), sin(latitude), sin(longitude)*cos(latitude)];
}

// The event, its map marker and every outlet use the terrain's own vent
// coordinates. A fissure follows the sinuous rift, a caldera a broken ring.
const outletCounts = [4, 1, 24, 9, 3];
export function eruptionVent(spec, at) {
  if (!spec.astra || !spec.round || !moltenOf(spec)) return null;
  const chart = chartOf(spec.round.at, spec.round.radius);
  const H = stepOf(spec);
  const v = vent(...chart.toDir(...at), spec.astra.seed, H, true);
  if (!v) return null;
  const point = (x, y) => chart.toChart(ventDirection(v, H, x, y));
  const centre = point(0, 0);
  if (hypot(centre[0] - at[0], centre[1] - at[1]) > 4000) return null;
  const family = vcType(v.style);
  const count = outletCounts[family];
  const rand = seeded(cell(v.row, v.col, spec.astra.seed));
  const outlets = Array.from({ length: count }, (_, i) => {
    const a = TAU * (i + .17 * rand()) / count;
    const d = vcLake(v.style) * (family === 3 ? .47 + .25 * rand() : i === 0 ? 0 : .18 + .35 * rand());
    const x = family === 2 ? .814 * ((i + .5) / count - .5) : d * cos(a);
    return point(x, family === 2 ? vcRift(x) : d * sin(a));
  });
  return { at: centre, outlets, family, scale: v.scale };
}

export function volcanicHeight([x, y, z], seed, noise, H, h) {
  const site = vent(x, y, z, seed, H);
  if (!site) return 0;
  const [a, b, s, m] = site;
  const f = vcType(m),
    r = hypot(a, b);
  const lake = vcLake(m),
    level = vcLevel(m),
    run = vcRun(m),
    width = vcWidth(m);
  // End the displacement strictly inside the cell and let the natural
  // ground take over sooner on the small volcanic plains.
  const apron = aprons[f];
  if (r >= apron) return 0;
  const shore = vcShore(a, b, m);
  // The global lava sheet also sets the surface of a vent pool. Retain
  // sloping banks just below the datum so the contact shader sees them.
  if (shore <= 0) return max(-0.08, shore * 0.65) - h;
  const k = 1 / max(f === 1 ? 0.036 : 0.17, r);
  const lobes = noise(2.8 * a * k, 2.8 * b * k, 12.6 + 11 * m) + 0.41 * noise(7.2 * a * k, 7.2 * b * k, 7.2 + 17 * m);
  const d = r * (1 + (0.055 + 0.041 * m) * lobes);
  const freq = f === 1 ? 6 : 1;
  const rubble =
    0.012 * noise(11 * freq * a, 11 * freq * b, 17.45 + 10 * m) + 0.004 * noise(33 * freq * a, 33 * freq * b, 23.5);
  let mass;
  if (f === 0) {
    // Low, convex basaltic shield with a summit pit and an axial ridge.
    const u = max(0, d - 0.14),
      ridge = abs(b + 0.34 * a + 0.04 * sin(8 * a));
    mass = 0.201 - (0.083 * u) / (1 + 0.066 * u) + 0.012 / (1 + 10 * ridge) + 0.004 * lobes + 0.31 * rubble;
  } else if (f === 1) {
    // Short talus slope near the angle of repose. A smaller cone grew
    // on the same plain, beyond the main apron.
    const flank = hypot(a - 0.164, b - 0.06);
    mass = 0.03 + max(0, 0.044 - 0.58 * max(0, d - 0.035)) + 0.002 * lobes + 0.096 * rubble;
    mass += max(0, 0.015 - 0.49 * abs(flank - 0.009));
  } else if (f === 2) {
    // Coalescing spatter ramparts straddle the fractured crust.
    const lip = 0.048 + 0.01 * sin(41 * a + 9 * m) + 0.005 * sin(73 * a);
    mass = 0.039 + lip / (1 + 16 * max(0, shore - 0.025)) + 0.36 * rubble;
    mass += 0.009 * max(0, 1 - abs(b + 0.19 * a - 0.135) / 0.024) * (1 - smooth(0.2, 0.55, abs(a)));
  } else if (f === 3) {
    // Nested ring faults, a broad sunken floor and a broken outer rim.
    const u = max(0, d - 0.73);
    mass = 0.169 + 0.037 * smooth(0.057, 0.105, shore) + 0.066 * smooth(0.145, 0.265, shore);
    mass += 0.021 * smooth(0.26, 0.35, shore) - (0.25 * u) / (1 + 0.6 * u) + 0.019 * lobes + rubble;
  } else {
    // Concave flanks, deeply incised radial gullies and a satellite pit.
    const flank = hypot(a - 0.58 - 0.26 * m, b + 0.29 + 0.3 * m);
    mass = 0.768 - (0.548 * d) / (1 + 0.24 * d) + rubble + 0.023 * lobes - 0.011 * abs(lobes);
    mass += 0.024 * max(0, 1 - abs(flank - 0.021) * 16);
  }
  const drain = abs(vcDrain(a, b, m)) / width;
  const wall = smooth(0, walls[f], shore);
  const shape = wall * (mass - level);
  // Cut the spillway through the rim, retaining low accretion levees.
  // The channel grade is independent of flank noise up to its terminus.
  const breach =
    (1 - smooth(1.38, f === 3 ? 12 : 8, drain)) * smooth(0.18 * lake, 0.83 * lake, -b) * (1 - smooth(run, 1.12 * run, -b));
  const depth = max(0, -b - lake) * smooth(0, 0.65 * width, shore);
  const grade = (-grades[f] * depth) / (1 + 0.087 * depth);
  const levee = width * 0.41 * (1 - smooth(0, 0.94, abs(drain - 2.24))) * wall;
  const bed = shape + breach * (grade + levee - shape);
  return (s * bed - h) * (1 - smooth(run + 0.004, apron, r));
}
