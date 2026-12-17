// A room's baked light, the parts with no Blender in them: its signature,
// the check that refuses a room built differently from its bake, and the
// layout of its lightmap (scripts/room-light-bake.mjs runs them). Agreed on
// #3001 (7800610912, with 7800807008's changes).
//
// A room is a list of meshes in the order its scene holds them, each
// { name, positions (its own frame), index (or null: corners in order),
// copies: [16-number world matrices] } (an instanced mesh has one a copy).
//
// The signature. Plain arithmetic on millimetres, nothing a browser lacks:
// the tour's loader works it out from the room it built and compares, so a
// room changed since its bake is lit by its probes alone and never wrongly.
//
//   meshSignature(mesh) → 8 hex digits over its name, positions, index and copies
//   roomSignature(meshes) → { signature, meshes: [{ name, vertices, indices, copies, signature }] }
//   checkRoom(baked, meshes) → [] when the room is as baked, else what differs
//
// The layout. The rooms are built of boxes stretched by their copies'
// matrices, differently on each axis (97% to all of each room's area), so
// one UV set shared by the copies cannot hold their light: a box's six faces
// stretch six ways. Each copy is laid in its own shape instead, the whole room
// at once, by the hull's unwrap, so the coplanar faces of neighbouring copies
// (a floor of tiles) join into one chart with no seam. A mesh whose area is
// mostly on curved islands, which a flat unwrap would fold, takes the probes.
//
//   layoutRoom(meshes, { size, cell, gap, flatShare, shapes }) →
//     { meshes: [{ light: 'map' | 'probes', share, uv?: [per copy, 2 numbers a corner in [0, 1]] }], report }

import { charts, unwrap } from './ship-bake.mjs';

const FNV = 0x811c9dc5;
const mix = (h, v) => Math.imul(h ^ (v | 0), 0x01000193) >>> 0;
const mm = (x) => Math.round(x * 1000);
const hex = (h) => h.toString(16).padStart(8, '0');

export function meshSignature({ name, positions, index, copies }) {
  let h = FNV;
  for (let i = 0; i < name.length; i++) h = mix(h, name.charCodeAt(i));
  h = mix(h, positions.length);
  for (let i = 0; i < positions.length; i++) h = mix(h, mm(positions[i]));
  h = mix(h, index ? index.length : -1);
  if (index) for (let i = 0; i < index.length; i++) h = mix(h, index[i]);
  h = mix(h, copies.length);
  for (const m of copies) for (let i = 0; i < 16; i++) h = mix(h, mm(m[i]));
  return hex(h);
}

export function roomSignature(meshes) {
  const rows = meshes.map((m) => ({
    name: m.name,
    vertices: m.positions.length / 3,
    indices: m.index ? m.index.length : 0,
    copies: m.copies.length,
    signature: meshSignature(m),
  }));
  let h = FNV;
  for (const r of rows) for (let i = 0; i < 8; i += 2) h = mix(h, parseInt(r.signature.slice(i, i + 2), 16));
  return { signature: hex(mix(h, rows.length)), meshes: rows };
}

// what differs between a room's bake (its light.json's `meshes` and
// `signature`) and the meshes it has now, first difference a mesh
export function checkRoom(baked, meshes) {
  const now = roomSignature(meshes);
  if (now.signature === baked.signature) return [];
  const problems = [];
  if (now.meshes.length !== baked.meshes.length) problems.push(`${now.meshes.length} meshes, baked with ${baked.meshes.length}`);
  const n = Math.min(now.meshes.length, baked.meshes.length);
  for (let i = 0; i < n; i++) {
    const [a, b] = [now.meshes[i], baked.meshes[i]];
    for (const k of ['name', 'vertices', 'indices', 'copies', 'signature']) {
      if (a[k] !== b[k]) {
        problems.push(`mesh ${i} (${b.name}): ${k} ${a[k]}, baked ${b[k]}`);
        break;
      }
    }
  }
  if (!problems.length) problems.push(`signature ${now.signature}, baked ${baked.signature}`);
  return problems;
}

const indexOf = (mesh) => mesh.index ?? Uint32Array.from({ length: mesh.positions.length / 3 }, (_, i) => i);

// a copy's corners in the room's frame
function place(positions, m) {
  const out = new Float32Array(positions.length);
  for (let i = 0; i < positions.length; i += 3) {
    const [x, y, z] = [positions[i], positions[i + 1], positions[i + 2]];
    for (let r = 0; r < 3; r++) out[i + r] = m[r] * x + m[4 + r] * y + m[8 + r] * z + m[12 + r];
  }
  return out;
}

const triArea = (p, a, b, c) => {
  const u = [p[3 * b] - p[3 * a], p[3 * b + 1] - p[3 * a + 1], p[3 * b + 2] - p[3 * a + 2]];
  const v = [p[3 * c] - p[3 * a], p[3 * c + 1] - p[3 * a + 1], p[3 * c + 2] - p[3 * a + 2]];
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  return { area: 0.5 * Math.hypot(...n), n };
};

// the share of a mesh's area on flat islands. An affine copy keeps a plane a
// plane, so its own frame answers for every copy.
function flatShareOf(mesh) {
  const index = indexOf(mesh);
  const { of, count } = charts({ positions: mesh.positions, index });
  const size = new Float64Array(count);
  const first = new Array(count).fill(null);
  const bent = new Uint8Array(count);
  for (let t = 0; t < index.length / 3; t++) {
    const { area, n } = triArea(mesh.positions, index[3 * t], index[3 * t + 1], index[3 * t + 2]);
    if (!(area > 0)) continue;
    const g = of[t];
    size[g] += area;
    const l = Math.hypot(...n);
    const u = [n[0] / l, n[1] / l, n[2] / l];
    if (!first[g]) first[g] = u;
    else if (u[0] * first[g][0] + u[1] * first[g][1] + u[2] * first[g][2] < 0.9998) bent[g] = 1;
  }
  let all = 0,
    flat = 0;
  for (let g = 0; g < count; g++) {
    all += size[g];
    if (!bent[g]) flat += size[g];
  }
  return all ? flat / all : 1;
}

export function layoutRoom(meshes, { size, cell = 2, gap = 2, flatShare = 0.9, shapes = false }) {
  const out = meshes.map(() => null);
  const report = { maps: 0, probes: 0, copies: 0, mapArea: 0, probeArea: 0 };
  const parts = []; // { mesh, copy, positions, index }
  meshes.forEach((mesh, m) => {
    const index = indexOf(mesh);
    const share = flatShareOf(mesh);
    const map = !mesh.index || share >= flatShare;
    out[m] = { light: map ? 'map' : 'probes', share, ...(map ? { uv: [] } : {}) };
    report[map ? 'maps' : 'probes']++;
    for (let c = 0; c < mesh.copies.length; c++) {
      const positions = place(mesh.positions, mesh.copies[c]);
      let a = 0;
      for (let t = 0; t < index.length; t += 3) a += triArea(positions, index[t], index[t + 1], index[t + 2]).area;
      report[map ? 'mapArea' : 'probeArea'] += a;
      if (map) parts.push({ mesh: m, copy: c, positions, index });
    }
  });
  report.copies = parts.length;
  if (!parts.length) return { meshes: out, report: { ...report, size, metresPerTexel: null, overlap: 0, fill: 0 } };
  // the whole room laid at once: coplanar faces of neighbouring copies (a floor of tiles) join into one chart
  const nv = parts.reduce((n, p) => n + p.positions.length / 3, 0);
  const ni = parts.reduce((n, p) => n + p.index.length, 0);
  const positions = new Float32Array(3 * nv),
    index = new Uint32Array(ni);
  let v0 = 0,
    i0 = 0;
  for (const p of parts) {
    positions.set(p.positions, 3 * v0);
    for (let i = 0; i < p.index.length; i++) index[i0 + i] = p.index[i] + v0;
    p.base = v0;
    v0 += p.positions.length / 3;
    i0 += p.index.length;
  }
  const made = unwrap({ positions, index }, { size, cell, gap, shapes });
  for (const p of parts) out[p.mesh].uv[p.copy] = made.uv.slice(2 * p.base, 2 * (p.base + p.positions.length / 3));
  const r = made.report;
  return { meshes: out, report: { ...report, size, charts: r.charts, metresPerTexel: r.metresPerTexel, gutter: r.gutter, overlap: r.overlap, fill: r.fill } };
}
