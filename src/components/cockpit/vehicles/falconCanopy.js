// Falcon glazing seen from the seats. The rolled edges and the sill fittings
// share the frame draw. Rubber inserts join the black screen-hood batch.
import * as THREE from 'three';
import { inward, merged } from './falconParts';

const RINGS = [
  { u: 0, width: 0.1, depth: 0.1, segments: 112 },
  { u: 0.4, width: 0.045, depth: 0.06, segments: 96 },
  { u: 0.74, width: 0.04, depth: 0.06, segments: 72 },
  { u: 1, width: 0.06, depth: 0.07, segments: 48 },
];

// A radial section revolved around the window. The bevels roll light onto
// the cabin face. A step along its inner lip seats the black glazing bead.
function hoop(r, width, depth, z, axisY, segments) {
  const outer = r + width / 2;
  const inner = r - width / 2;
  const front = depth / 2;
  const profile = [
    [inner + 0.004, -front], [outer - 0.004, -front],
    [outer, -front + 0.004], [outer, front - 0.006], [outer - 0.006, front],
    [inner + 0.012, front], [inner + 0.009, front - 0.003],
    [inner + 0.003, front - 0.003], [inner, front - 0.006],
    [inner, -front + 0.004], [inner + 0.004, -front],
  ];
  const geo = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), segments);
  return geo.rotateX(Math.PI / 2).translate(0, axisY, z);
}

// Each strut has sloping shoulders and a separate pressure seal let into
// its inner face. Keeping both within the flange width preserves the opening.
function rail(p, q, tangent, width, depth, parts, seals) {
  const along = q.clone().sub(p).normalize();
  const side = tangent.clone().addScaledVector(along, -tangent.dot(along)).normalize();
  const face = new THREE.Vector3().crossVectors(along, side);
  const matrix = new THREE.Matrix4().makeBasis(side, face, along).setPosition(p);
  const length = p.distanceTo(q);
  const w = width / 2;
  const d = depth / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-w, -d);
  shape.lineTo(w, -d);
  shape.lineTo(w, d * 0.48);
  shape.lineTo(w * 0.66, d);
  shape.lineTo(-w * 0.66, d);
  shape.lineTo(-w, d * 0.48);
  shape.closePath();
  parts.push(new THREE.ExtrudeGeometry(shape, { depth: length, bevelEnabled: false }).applyMatrix4(matrix));
  seals.push(new THREE.BoxGeometry(width * 0.43, 0.003, length).translate(0, d, length / 2).applyMatrix4(matrix));
}

export function falconCanopy({ point, radius, z, shell, glass, axisY, lite }) {
  const parts = [];
  const seals = [];
  const bolts = [];
  for (const { u, width, depth, segments } of RINGS) {
    const count = lite ? Math.min(64, segments) : segments;
    const r = radius(u);
    parts.push(hoop(r, width, depth, z(u), axisY, count));
    const lip = r - width / 2;
    seals.push(new THREE.RingGeometry(lip + 0.002, lip + 0.009, count).translate(0, axisY, z(u) + depth / 2 - 0.002));
  }
  for (const [k, count] of [12, 12, 6].entries()) {
    const u0 = RINGS[k].u;
    const u1 = RINGS[k + 1].u;
    for (let i = 0; i < count; i++) {
      const a = ((i * 2 + (k === 1 ? 1 : 0)) * Math.PI) / count;
      if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) > glass + 0.2) continue;
      const tangent = new THREE.Vector3(Math.cos(a), -Math.sin(a), 0);
      rail(point(u0, a, -0.005), point(u1, a, -0.005), tangent, k === 2 ? 0.03 : 0.038, 0.055, parts, seals);
    }
  }
  for (const a of [0, Math.PI / 2]) {
    rail(point(1, a), point(1, a + Math.PI), new THREE.Vector3(Math.cos(a), -Math.sin(a), 0), 0.03, 0.04, parts, seals);
  }

  // Removable demister plates tucked below the glazing on each sill. The
  // cover and the recessed vent follow the cone, including its taper.
  for (const sign of [-1, 1]) {
    for (const [u0, u1] of [[0.035, 0.365], [0.435, 0.705]]) {
      const skin = (start, end, a0, a1, inset) => {
        const lo = sign > 0 ? a0 : -a1;
        return inward(shell(start, end, lo, lo + a1 - a0, inset, 6));
      };
      parts.push(skin(u0, u1, glass + 0.016, glass + 0.27, 0.021));
      seals.push(skin(u0 + 0.031, u1 - 0.031, glass + 0.075, glass + 0.18, 0.024));
      const louvers = lite ? 5 : 9;
      for (let i = 1; i <= louvers; i++) {
        const u = u0 + 0.031 + ((u1 - u0 - 0.062) * i) / (louvers + 1);
        parts.push(skin(u, u + 0.0035, glass + 0.074, glass + 0.181, 0.028));
      }
      if (!lite) {
        for (const u of [u0 + 0.012, u1 - 0.012]) {
          for (const a of [glass + 0.045, glass + 0.23]) {
            const at = point(u, sign * a, 0.022);
            const n = new THREE.Vector3(-Math.sin(sign * a), -Math.cos(a), 0.51).normalize();
            bolts.push({ at, n });
          }
        }
      }
    }
  }
  return { frame: merged(parts), seals, bolts };
}
