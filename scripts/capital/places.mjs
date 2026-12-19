// Whether a gun's place on a hull is a good one, read from the hull's own triangles: the two tests the capital ships
// manager set (#3001, 7799913474) for every gun of every capital ship. Pure: a mesh is { V: [[x, y, z]], T: [[i, j, k]] }
// in any one unit (a ship's metres, or the fight's frame where the ship is one long), +y up.
//
//   TALL, KIT_KIND  each gun's height over its width; each kit gun's battery kind
//   passes(mesh, at, width, kind, height) → whether a place is level and clear
//   LEVEL = 0.15  a level footprint: the plating under the gun's base rises no more than this share of the base's width
//   CLEAR = 0.1   a clear arc: no more than this share of the gun's field meets the hull within REACH widths
//   REACH = 4     how far out, in widths of the gun, its field must be clear
//   rayHit(mesh, origin, dir, far) → distance to the nearest triangle along a unit dir, within far; or null
//   topAt(mesh, x, z, under = ∞) → the highest plating straight under (x, z) no higher than `under`, or null
//   footprintRise(mesh, at, width, height = width) → (highest − lowest plating under the round base: its middle and
//     eight points 0.45 widths out, each the highest plating no higher than the gun's own height over its foot: a
//     ridge the gun is cut into counts, a roof overhead does not) / width; Infinity where any of them is off the hull
//   fieldOf(kind, at) → { yaw: [from, to], up: [from, to] } radians: yaw about +y, 0 toward +z (aft) and π/2 toward +x
//     (starboard); a heavy or ion gun off the centreline its own beam's half turn, on it and a point-defence gun the
//     whole turn; up from 10° (over the plating it stands on) to 60°, 80° for point defence
//   blockedShare(mesh, at, width, field) → the share of rays over the field, from the gun's barrels (0.4 widths over its
//     foot), that meet the hull within REACH widths
//   findPlace(mesh, from, width, fieldFor, radius, height = width, free = () => true) → the nearest [x, y, z] to `from` within
//     `radius` (searched in rings half a width apart) that is level and clear and `free` (no other gun there), or null;
//     fieldFor(at) gives the gun's field there
//   near(mesh, at, radius, { column }) → the triangles whose box comes within radius of `at` (the rest cannot matter to
//     it); with column, within radius across (x and z) at any height

// each gun's height as a share of its width, from its own file's bounds (scripts/capital-armament.mjs's table): what may
// rise under a gun counts up to its own top, and a roof over it does not
export const TALL = Object.freeze({ 'heavy-twin': 0.51, 'heavy-twin-sep': 0.56, 'point-defence': 1.06, 'ion-cannon': 1.15, house: 12.56 / 26 });
// the kit's guns by the battery kind each is designed as
export const KIT_KIND = Object.freeze({ 'heavy-twin': 'heavy', 'heavy-twin-sep': 'heavy', 'point-defence': 'defence', 'ion-cannon': 'ion' });

export const LEVEL = 0.15;
export const CLEAR = 0.1;
export const REACH = 4;
const BARRELS = 0.4;
const FOOT = 0.45;
const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

export function rayHit({ V, T }, o, d, far) {
  let best = null;
  for (const [i, j, k] of T) {
    const a = V[i], b = V[j], c = V[k];
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const p = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
    const det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
    if (Math.abs(det) < 1e-14) continue;
    const inv = 1 / det;
    const s = [o[0] - a[0], o[1] - a[1], o[2] - a[2]];
    const u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) * inv;
    if (u < 0 || u > 1) continue;
    const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
    const v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) * inv;
    if (v < 0 || u + v > 1) continue;
    const t = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) * inv;
    if (t > 1e-9 && t <= far && (best === null || t < best)) best = t;
  }
  return best;
}

export function topAt({ V, T }, x, z, under = Infinity) {
  let best = null;
  for (const [i, j, k] of T) {
    const a = V[i], b = V[j], c = V[k];
    const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    if (Math.abs(d) < 1e-14) continue;
    const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d;
    const v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d;
    const w = 1 - u - v;
    if (u < -1e-9 || v < -1e-9 || w < -1e-9) continue;
    const y = u * a[1] + v * b[1] + w * c[1];
    if (y <= under && (best === null || y > best)) best = y;
  }
  return best;
}

export function footprintRise(mesh, [x, y0, z], width, height = width) {
  // (a gun's base is round, a drum or a ring: its middle and eight points round it, just inside its edge)
  const r = FOOT * width;
  const ys = [];
  for (const [dx, dz] of [[0, 0], ...Array.from({ length: 8 }, (_, i) => [r * Math.sin((TAU * i) / 8), r * Math.cos((TAU * i) / 8)])]) {
    // (the plating under the base and anything that rises into the gun as high as it stands, not a roof that
    // overhangs it: nothing higher than the gun's own height over its foot)
    const y = topAt(mesh, x + dx, z + dz, y0 + height);
    if (y === null) return Infinity;
    ys.push(y);
  }
  return (Math.max(...ys) - Math.min(...ys)) / width;
}

export function fieldOf(kind, [x]) {
  const up = [10 * DEG, (kind === 'defence' ? 80 : 60) * DEG];
  if (kind === 'defence' || Math.abs(x) < 1e-6) return { yaw: [0, TAU], up };
  return { yaw: x > 0 ? [0, Math.PI] : [Math.PI, TAU], up };
}

export function blockedShare(mesh, at, width, { yaw, up }) {
  const o = [at[0], at[1] + BARRELS * width, at[2]];
  const far = REACH * width;
  const local = near(mesh, o, far);
  let hits = 0, n = 0;
  const yaws = 24, ups = 3;
  for (let i = 0; i < yaws; i++) {
    const t = yaw[0] + ((yaw[1] - yaw[0]) * (i + 0.5)) / yaws;
    for (let j = 0; j < ups; j++) {
      const p = up[0] + ((up[1] - up[0]) * j) / (ups - 1);
      const d = [Math.sin(t) * Math.cos(p), Math.sin(p), Math.cos(t) * Math.cos(p)];
      n++;
      if (rayHit(local, o, d, far) !== null) hits++;
    }
  }
  return hits / n;
}

export function findPlace(mesh, from, width, fieldFor, radius, height = width, free = () => true) {
  const local = near(mesh, from, radius + REACH * width * 1.5, { column: true });
  const step = width / 2;
  for (let ring = 0; ring * step <= radius; ring++) {
    const r = ring * step;
    const count = ring === 0 ? 1 : Math.ceil((TAU * r) / step);
    for (let i = 0; i < count; i++) {
      const a = (TAU * i) / count;
      const x = from[0] + r * Math.sin(a), z = from[2] + r * Math.cos(a);
      const y = topAt(local, x, z);
      if (y === null) continue;
      const at = [x, y, z];
      if (!free(at)) continue;
      if (footprintRise(local, at, width, height) > LEVEL) continue;
      if (blockedShare(local, at, width, fieldFor(at)) > CLEAR) continue;
      return at;
    }
  }
  return null;
}

export function near({ V, T }, at, radius, { column = false } = {}) {
  const keep = T.filter(([i, j, k]) => {
    for (const c of column ? [0, 2] : [0, 1, 2]) {
      const lo = Math.min(V[i][c], V[j][c], V[k][c]), hi = Math.max(V[i][c], V[j][c], V[k][c]);
      if (hi < at[c] - radius || lo > at[c] + radius) return false;
    }
    return true;
  });
  return { V, T: keep };
}

export function passes(mesh, at, width, kind, height = width) {
  const local = near(mesh, at, REACH * width * 1.5, { column: true });
  return footprintRise(local, at, width, height) <= LEVEL && blockedShare(local, at, width, fieldOf(kind, at)) <= CLEAR;
}
