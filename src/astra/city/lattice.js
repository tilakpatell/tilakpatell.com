// The lattice a city is addressed on: a cube round the planet, each face cut
// into n by n cells by lines at equal angles. A corner's address is its three
// whole coordinates on the cube's surface (each 0..n, one of them 0 or n), so
// the faces that meet at an edge name a shared corner the same way and compute
// the same point for it with no pass over the whole.
import { hash, signed } from './hash.js';

const QUARTER = Math.PI / 4;
// Face f: its fixed axis is f >> 1, on the positive side when f is odd; the two
// free axes follow it in turn.
export const faceAxes = (f) => { const a = f >> 1; return [a, (a + 1) % 3, (a + 2) % 3, f & 1 ? 1 : -1]; };

const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; };
const warp = (c, n) => (c <= 0 ? -1 : c >= n ? 1 : Math.tan(QUARTER * (2 * c / n - 1)));

// The direction of a point on the cube given by three coordinates in 0..n
// (whole for a corner, fractional inside a cell).
export const cubeDirection = (p, n) => norm([warp(p[0], n), warp(p[1], n), warp(p[2], n)]);

// The face a direction falls on, and its two coordinates there in 0..n.
export function faceOf(d, n) {
  const ax = Math.abs(d[0]), ay = Math.abs(d[1]), az = Math.abs(d[2]);
  const a = ax >= ay && ax >= az ? 0 : ay >= az ? 1 : 2;
  const f = a * 2 + (d[a] > 0 ? 1 : 0);
  const [, u, v] = faceAxes(f);
  const m = Math.abs(d[a]);
  const coord = (x) => Math.min(n, Math.max(0, (Math.atan(x / m) / QUARTER + 1) * 0.5 * n));
  return { f, s: coord(d[u]), t: coord(d[v]) };
}

// The cell a direction is in: its face, its whole coordinates, and where in the
// cell (0..1 each way).
export function cellOf(d, n) {
  const { f, s, t } = faceOf(d, n);
  const i = Math.min(n - 1, Math.floor(s)), j = Math.min(n - 1, Math.floor(t));
  return { f, i, j, x: s - i, y: t - j };
}

// A point of face f at free coordinates (s, t), as cube coordinates.
export function cubePoint(f, s, t, n) {
  const [a, u, v, sign] = faceAxes(f);
  const p = [0, 0, 0];
  p[a] = sign > 0 ? n : 0; p[u] = s; p[v] = t;
  return p;
}

// A cell's four corners, in turn round it, as cube addresses.
export const cornersOf = (f, i, j, n) => [cubePoint(f, i, j, n), cubePoint(f, i + 1, j, n), cubePoint(f, i + 1, j + 1, n), cubePoint(f, i, j + 1, n)];

// How far a corner may wander, as a share of a cell's angle at the face's
// middle. Cells narrow to 0.707 of that at a face's edge, so two neighbours can
// never cross while this is under 0.35.
export const JITTER = 0.3;

// A corner moved by a hash of its own address: whoever asks gets the same point.
export function jittered(p, n, seed, salt, amount = JITTER) {
  const d = cubeDirection(p, n), reach = amount * (Math.PI / 2) / n / Math.sqrt(3);
  const o = (k) => signed(p[0], p[1], p[2], seed, salt, k) * reach;
  return norm([d[0] + o(1), d[1] + o(2), d[2] + o(3)]);
}

// An edge's own address: its two corners, lower first, so both sides agree.
export function edgeHash(p, q, seed, salt) {
  const first = p[0] !== q[0] ? p[0] < q[0] : p[1] !== q[1] ? p[1] < q[1] : p[2] < q[2];
  const [a, b] = first ? [p, q] : [q, p];
  return hash(a[0], a[1], a[2], b[0], b[1], b[2], seed, salt);
}

// The angle between two directions, in radians.
export const angleBetween = (a, b) => {
  const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  return Math.atan2(Math.hypot(c[0], c[1], c[2]), a[0] * b[0] + a[1] * b[1] + a[2] * b[2]);
};

// Sectors a face for a world's radius: whole, and near `sectorKm` across.
export const sectorsAcross = (radiusKm, sectorKm = 150) => Math.max(1, Math.round(Math.PI / 2 * radiusKm / sectorKm));
// Districts across a sector: a district is then about 4.7 km.
export const DISTRICTS = 32;

// A sector's name on the map: a column in letters (A to Z, then AA, across the
// six faces in turn) and a row in numbers, as a chart's squares are named.
export function sectorName(f, i, j, ns) {
  let n = f * ns + i, letters = '';
  do { letters = String.fromCharCode(65 + (n % 26)) + letters; n = Math.floor(n / 26) - 1; } while (n >= 0);
  return `${letters}-${j + 1}`;
}
