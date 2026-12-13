// The RV cab’s finer parts, shared by ./rv.js and its node twin
// (./rvNodesCoach.js): the captain’s chairs, the driver’s door card (its
// pleats, the speaker, the map pocket and the lock’s knob) and the corner
// pillars’ trim, with the grab handle on yours. Everything goes into the
// cab’s merged parts (`bin`) in the cab’s own materials (`M`), so none of it
// is a draw of its own; the helpers come from the caller’s kit (`roundedBox`,
// `rod`, `beam`, and the windscreen’s measures, `WS`), as each renderer has
// its own.

import * as THREE from 'three';

const V3 = THREE.Vector3;

// a captain’s chair: pedestal, cushion, high back and fold-down armrests,
// the cushion’s front and its bolsters piped
export function captainChair(bin, M, kit, x, z, { head = true } = {}) {
  const { roundedBox, rod } = kit;
  bin.add(M.black, roundedBox(0.36, 0.24, 0.36, 0.03), [x, 0.12, z + 0.04]);
  bin.add(M.brown, roundedBox(0.58, 0.07, 0.54, 0.025), [x, 0.28, z]);
  bin.add(M.velour, roundedBox(0.54, 0.16, 0.52, 0.065), [x, 0.4, z - 0.01]);
  // the cushion’s front roll and its side bolsters
  bin.add(M.velour, rod(0.05, 0.05, 0.52, 14), [x, 0.42, z - 0.25], [0, Math.PI / 2, 0]);
  for (const s of [-1, 1]) bin.add(M.velour, roundedBox(0.08, 0.1, 0.48, 0.035), [x + s * 0.24, 0.5, z]);
  // (the piping: over the roll, and along each bolster’s top)
  bin.add(M.brown, rod(0.007, 0.007, 0.5, 8), [x, 0.462, z - 0.262], [0, Math.PI / 2, 0]);
  for (const s of [-1, 1]) bin.add(M.brown, rod(0.006, 0.006, 0.44, 8), [x + s * 0.24, 0.548, z]);
  // the back, leaning back, in its shell, and the head roll
  const lean = 0.15;
  bin.add(M.velour, roundedBox(0.52, 0.82, 0.15, 0.07), [x, 0.9, z + 0.28], [lean, 0, 0]);
  if (head) for (const s of [-1, 1]) bin.add(M.velour, roundedBox(0.08, 0.78, 0.17, 0.035), [x + s * 0.235, 0.9, z + 0.27], [lean, 0, s * 0.06]);
  bin.add(M.tanDeep, roundedBox(0.56, 0.9, 0.05, 0.02), [x, 0.92, z + 0.37], [lean, 0, 0]);
  if (head) bin.add(M.velour, roundedBox(0.4, 0.2, 0.14, 0.065), [x, 1.42, z + 0.36], [lean, 0, 0]);
  for (const s of [-1, 1]) {
    bin.add(M.brown, roundedBox(0.075, 0.075, 0.38, 0.03), [x + s * 0.33, 0.68, z - 0.02]);
    bin.add(M.black, new THREE.CylinderGeometry(0.015, 0.015, 0.03, 10), [x + s * 0.33, 0.68, z + 0.19], [0, 0, Math.PI / 2]);
  }
}

// The driver’s door card, the pillars’ trim and the grab handle: after the
// side walls (the door’s inside face is at x −1.16) and the windscreen.
export function cabDetail(bin, M, kit) {
  const { roundedBox, rod, beam, WS } = kit;
  // ── the door card, under the armrest ──
  const x = -1.16;
  bin.add(M.tanDeep, roundedBox(0.014, 0.37, 0.92, 0.006), [x + 0.007, 0.39, -0.47]);
  // its pleats, run along the door over the map pocket
  for (let i = 0; i < 5; i++) bin.add(M.tan, rod(0.0075, 0.0075, 0.6, 8), [x + 0.014, 0.33 + i * 0.052, -0.34]);
  bin.add(M.brown, roundedBox(0.032, 0.085, 0.5, 0.012), [x + 0.02, 0.245, -0.38]);
  bin.add(M.brown, roundedBox(0.012, 0.012, 0.48, 0.004), [x + 0.036, 0.285, -0.38]);
  // the speaker ahead of them: a dark cone in a satin ring, its cap
  const at = [x + 0.016, 0.37, -0.79];
  bin.add(M.black, rod(0.068, 0.068, 0.008, 24), at, [0, Math.PI / 2, 0]);
  bin.add(M.satin, new THREE.TorusGeometry(0.068, 0.005, 6, 28), [at[0] + 0.003, at[1], at[2]], [0, Math.PI / 2, 0]);
  bin.add(M.satin, new THREE.SphereGeometry(0.018, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), [at[0] + 0.002, at[1], at[2]], [0, 0, -Math.PI / 2]);
  for (const k of [-1, 0, 1]) bin.add(M.brown, roundedBox(0.004, 0.006, 0.11 - Math.abs(k) * 0.03, 0.002), [at[0] + 0.006, at[1] + k * 0.032, at[2]]);
  // the lock’s knob, up out of the sill by your shoulder
  bin.add(M.satin, new THREE.CylinderGeometry(0.0055, 0.0068, 0.045, 10), [x + 0.012, 1.0, -0.12]);
  bin.add(M.satin, new THREE.SphereGeometry(0.0062, 10, 6), [x + 0.012, 1.022, -0.12]);

  // ── the corner pillars: a seam down the face toward you, the grab handle on yours ──
  for (const sx of [-1, 1]) {
    const a = new V3(sx * 1.12, WS.y0 - 0.04, -1.2);
    const b = new V3(sx * 1.12, WS.y1 + 0.06, -1.2 + (WS.z1 - WS.z0));
    // (the pillar’s own axes, as its beam was laid: along it, across it, and through it)
    const along = new V3().subVectors(b, a).normalize();
    const side = new V3(sx * 0.6, 0, -0.8);
    const across = side.clone().addScaledVector(along, -side.dot(along)).normalize();
    const through = new V3().crossVectors(along, across);
    const face = across.clone().multiplyScalar(-0.112);
    bin.put(M.brown, beam(a.clone().add(face).addScaledVector(along, 0.08), b.clone().add(face).addScaledVector(along, -0.1), 0.006, 0.046, across));
    if (sx > 0) continue;
    // (on the face toward the door: a black bar on two posts, to pull yourself up in by)
    const p0 = a.clone().addScaledVector(along, 0.36);
    const p1 = a.clone().addScaledVector(along, 0.66);
    bin.put(M.black, beam(p0.clone().addScaledVector(through, 0.078), p1.clone().addScaledVector(through, 0.078), 0.026, 0.02, across));
    for (const p of [p0, p1]) bin.put(M.black, beam(p.clone().addScaledVector(through, 0.04), p.clone().addScaledVector(through, 0.086), 0.024, 0.026, across));
  }
}
