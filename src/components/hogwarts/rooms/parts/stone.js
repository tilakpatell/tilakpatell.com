// The castle’s masonry as geometry (the design’s §4.4: a room is not a box
// with a texture): mouldings swept along a wall or round a pointed arch,
// shafts with their bases and bell capitals, a window’s tracery, a corbel.
// Everything here returns a BufferGeometry with its foot at y 0 in the x–y
// plane (z its depth, toward the room), for a room’s kit (../kit.js) to
// place, turn and merge: a hall of these is still a draw a material.
//
//   archPoints(w, h, { point, n }) → [[x, y]]: a pointed arch’s line, foot to foot over the crown
//   sweep(path, profile, { close }) → geometry: a profile [[out, z]] carried along a line [[x, y]]
//     (out: away from the arch’s inside, z: toward the room)
//   PROFILES: { roll, hood, string, plinth, cornice, rail }: mouldings’ sections, in metres
//   course(profile, length) → geometry: a straight moulding along +x from 0, its back on z 0
//   archMould(w, h, profile, { point }) → geometry: a moulding round a pointed arch
//   shaft(r, h, { base, cap, seg }) → geometry: a round shaft, a moulded base, a bell capital and its abacus
//   corbel(w, h, d) → geometry: a stepped, rounded bracket out of a wall (its top at y h)
//   tracery(w, h, { lights, bar, depth, point }) → geometry: mullions, each light’s own
//     pointed head, and a foiled circle in the window’s head
//   ring(profile, r, { n }) → geometry: a moulding round a circle on the floor’s plane, its profile [[in, up]]
//     (a round room’s cornice or skirting: `in` runs toward the middle of the room)
//   join(parts) → one geometry of many (position and normal only)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export function archPoints(w, h, { point = 0.62, n = 12 } = {}) {
  const a = w / 2;
  const rise = Math.min(h, w * point);
  const spring = h - rise;
  // (each side an arc whose centre sits on the springing line, past the middle)
  const r = (a * a + rise * rise) / (2 * a);
  const sweepAngle = Math.asin(Math.min(1, rise / r));
  const pts = [[-a, 0]];
  if (spring > 1e-6) pts.push([-a, spring]);
  for (let i = 1; i <= n; i++) {
    const ang = Math.PI - (i / n) * sweepAngle;
    pts.push([-a + r + r * Math.cos(ang), spring + r * Math.sin(ang)]);
  }
  for (let i = n - 1; i >= 0; i--) {
    const ang = Math.PI - (i / n) * sweepAngle;
    pts.push([a - r - r * Math.cos(ang), spring + r * Math.sin(ang)]);
  }
  if (spring > 1e-6) pts.push([a, 0]);
  return pts;
}

// A profile carried along a line in the x–y plane: smooth along the line,
// each face of the profile its own flat (a moulding’s arrises stay sharp).
export function sweep(path, profile, { close = true } = {}) {
  const n = path.length;
  const sides = close ? profile.length : profile.length - 1;
  const pos = [];
  const idx = [];
  const normalAt = (i) => {
    const a = path[Math.max(0, i - 1)];
    const b = path[Math.min(n - 1, i + 1)];
    const tx = b[0] - a[0];
    const ty = b[1] - a[1];
    const len = Math.hypot(tx, ty) || 1;
    // (the mitre at a corner: the offset grows so the faces keep their width)
    let k = 1;
    if (i > 0 && i < n - 1) {
      const p = path[i];
      const ux = p[0] - a[0];
      const uy = p[1] - a[1];
      const ul = Math.hypot(ux, uy) || 1;
      const cos = (ux * tx + uy * ty) / (ul * len);
      k = 1 / Math.max(0.5, cos);
    }
    return [(-ty / len) * k, (tx / len) * k];
  };
  for (let i = 0; i < n; i++) {
    const [nx, ny] = normalAt(i);
    for (let j = 0; j < sides; j++) {
      const p = profile[j];
      const q = profile[(j + 1) % profile.length];
      pos.push(path[i][0] + nx * p[0], path[i][1] + ny * p[0], p[1]);
      pos.push(path[i][0] + nx * q[0], path[i][1] + ny * q[0], q[1]);
    }
  }
  for (let i = 0; i < n - 1; i++)
    for (let j = 0; j < sides; j++) {
      const a = (i * sides + j) * 2;
      const b = ((i + 1) * sides + j) * 2;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // (the faces look away from the profile’s middle, whichever way it was drawn)
  if (close && n > 1) {
    const mo = profile.reduce((a, p) => a + p[0], 0) / profile.length;
    const mz = profile.reduce((a, p) => a + p[1], 0) / profile.length;
    const [nx, ny] = normalAt(0);
    const o = (profile[0][0] + profile[1][0]) / 2 - mo;
    const z = (profile[0][1] + profile[1][1]) / 2 - mz;
    const nrm = g.attributes.normal;
    if (nrm.getX(0) * nx * o + nrm.getY(0) * ny * o + nrm.getZ(0) * z < 0) {
      for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
      g.setIndex(idx);
      g.computeVertexNormals();
    }
  }
  return g;
}

// Sections, [out, z] in metres, drawn anticlockwise so their faces look out.
// (out is up for a course along a wall; z is how far it stands off the wall.)
const arc = (cx, cy, r, a0, a1, n = 5) => Array.from({ length: n + 1 }, (_, i) => [cx + r * Math.cos(a0 + ((a1 - a0) * i) / n), cy + r * Math.sin(a0 + ((a1 - a0) * i) / n)]);
export const PROFILES = {
  // a roll between two hollows: a window’s or a door’s arch
  roll: [[-0.02, 0], [0.2, 0], [0.2, 0.06], ...arc(0.12, 0.1, 0.07, 0, Math.PI, 5), [-0.02, 0.06]],
  // a hood mould: a weathered drip standing proud over an arch
  hood: [[0, 0], [0.16, 0], [0.16, 0.12], [0.1, 0.18], [0.04, 0.14], [0, 0.05]],
  // a string course: a chamfer over a roll
  string: [[0, 0], [0.22, 0], [0.22, 0.1], [0.14, 0.18], ...arc(0.07, 0.12, 0.06, 0.6, Math.PI, 4), [0, 0.04]],
  // a plinth’s weathering: a tall chamfered step
  plinth: [[0, 0], [0.55, 0], [0.55, 0.12], [0.42, 0.2], [0, 0.2]],
  // a cornice: stepping out as it rises
  cornice: [[0, 0], [0.1, 0], [0.16, 0.1], [0.3, 0.16], [0.36, 0.3], [0.5, 0.34], [0.5, 0.42], [0, 0.42]].map(([o, z]) => [o, z]),
  // a panelling’s top rail
  rail: [[0, 0], [0.14, 0], [0.14, 0.05], [0.1, 0.09], [0.06, 0.09], [0.04, 0.05], [0, 0.05]],
};

// A straight moulding along +x: `out` runs up, z stands off the wall.
// (the ends are left open: a course runs into a pier or a corner)
export function course(profile, length) {
  return sweep([[0, 0], [length, 0]], profile);
}

export function archMould(w, h, profile, { point = 0.62, n = 12 } = {}) {
  return sweep(archPoints(w, h, { point, n }), profile);
}

export function shaft(r, h, { base = 0.5, cap = 0.5, seg = 12, square = true } = {}) {
  const pts = [
    // the base: a plinth block, two rolls and a hollow
    [r * 1.75, 0],
    [r * 1.75, base * 0.3],
    [r * 1.55, base * 0.36],
    [r * 1.6, base * 0.5],
    [r * 1.45, base * 0.62],
    [r * 1.18, base * 0.7],
    [r * 1.25, base * 0.86],
    [r, base],
    // the shaft, a ring at its top
    [r, h - cap],
    [r * 1.18, h - cap + cap * 0.06],
    [r * 1.18, h - cap + cap * 0.14],
    [r * 1.02, h - cap + cap * 0.2],
    // the bell, opening to the abacus
    [r * 1.1, h - cap + cap * 0.45],
    [r * 1.5, h - cap + cap * 0.78],
    [r * 1.7, h - cap + cap * 0.82],
    [r * 1.7, h - (square ? cap * 0.16 : 0)],
  ];
  const parts = [new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg)];
  if (square) {
    const ab = new THREE.BoxGeometry(r * 3.7, cap * 0.16, r * 3.7);
    ab.translate(0, h - cap * 0.08, 0);
    parts.push(ab);
  }
  return join(parts);
}

// a bracket out of a wall: three rounded steps, widest at the top
export function corbel(w, h, d) {
  const parts = [];
  for (let i = 0; i < 3; i++) {
    const k = (i + 1) / 3;
    const g = new THREE.CylinderGeometry(d * k, d * k * 0.55, h / 3, 10, 1, false, -Math.PI / 2, Math.PI);
    g.scale(w / (2 * d), 1, 1);
    g.translate(0, (i + 0.5) * (h / 3), 0);
    parts.push(g);
  }
  return join(parts);
}

// The stone bars of a window: mullions to the springing, each light under
// its own pointed head, and a circle in the window’s head with foils in it.
export function tracery(w, h, { lights = 2, bar = 0.14, depth = 0.22, point = 0.62 } = {}) {
  const parts = [];
  const rise = w * point;
  const spring = h - rise;
  const lw = w / lights;
  const sec = [[-bar / 2, 0], [bar / 2, 0], [bar / 2, depth * 0.55], [bar * 0.18, depth], [-bar * 0.18, depth], [-bar / 2, depth * 0.55]];
  // the lights’ own heads start a little below the window’s springing
  const head = lw * 0.62;
  const from = spring - head * 0.35;
  for (let i = 0; i < lights; i++) {
    const g = sweep(archPoints(lw, from + head, { point: head / lw, n: 7 }), sec);
    g.translate(-w / 2 + lw * (i + 0.5), 0, 0);
    parts.push(g);
  }
  // the circle in the head, and its foils (little circles round its inside)
  const cy = from + head + (h - from - head) * 0.36;
  const cr = Math.min((h - from - head) * 0.4, w * 0.24);
  if (cr > bar * 1.5) {
    const ring = (r, x, y, n = 20) => {
      const path = Array.from({ length: n + 1 }, (_, i) => [x + r * Math.cos((i / n) * Math.PI * 2), y + r * Math.sin((i / n) * Math.PI * 2)]);
      return sweep(path, sec.map(([o, z]) => [o * 0.8, z]));
    };
    parts.push(ring(cr, 0, cy, 24));
    const foils = lights > 2 ? 6 : 4;
    for (let i = 0; i < foils; i++) {
      const a = (i / foils) * Math.PI * 2 + Math.PI / foils;
      parts.push(ring(cr * 0.36, Math.cos(a) * cr * 0.56, cy + Math.sin(a) * cr * 0.56, 12));
    }
  }
  // the sill bar and a transom on a tall window
  const bx = (y, hh) => {
    const g = new THREE.BoxGeometry(w, hh, depth * 0.8);
    g.translate(0, y + hh / 2, depth * 0.4);
    parts.push(g);
  };
  bx(0, bar * 0.8);
  if (spring > lw * 2.4) bx(from * 0.5, bar * 0.7);
  return join(parts);
}

export function ring(profile, r, { n = 40 } = {}) {
  const path = Array.from({ length: n + 1 }, (_, i) => [r * Math.cos((i / n) * Math.PI * 2), r * Math.sin((i / n) * Math.PI * 2)]);
  const g = sweep(path, profile);
  g.rotateX(-Math.PI / 2);
  return g;
}

// one shape for a merge (position, normal, uv, an index), then merged
export function join(parts) {
  const ready = parts.map((g) => {
    const out = g.index ? g : g.toNonIndexed();
    if (!out.index) out.setIndex([...Array(out.attributes.position.count).keys()]);
    for (const k of Object.keys(out.attributes)) if (!['position', 'normal'].includes(k)) out.deleteAttribute(k);
    if (!out.attributes.normal) out.computeVertexNormals();
    return out;
  });
  const g = ready.length === 1 ? ready[0] : mergeGeometries(ready, false);
  for (const p of ready) if (p !== g) p.dispose();
  return g;
}
