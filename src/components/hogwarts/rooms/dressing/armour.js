// A suit of armour on a stone plinth, a halberd in its fist (the owner’s
// “and stuff”: a school like this keeps them in its halls): turned plates,
// each a lathe of its own profile (the helm’s round skull and its visor’s
// slit, the breastplate’s swell, the greaves’ calves, the knees and elbows
// as cops, the pauldrons rounded over the shoulders), all into the room’s
// kit in polished steel, merged with its statics: a few draws whatever the
// count. Low has none: a device on low draws only what it had.
//
//   armour(kit, { at: [x, y, z], ry, halberd })

import * as THREE from 'three';

// a turned plate from a profile of [r, y] pairs, set at (x, y, z) in the suit’s own frame
const lathe = (profile, seg) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg);

export function armour(kit, { at, ry = 0, halberd = true }) {
  // (low only gets cheaper: no armour there)
  if (kit.tier === 'low') return;
  const low = false;
  const seg = low ? 8 : 16;
  // (the plates wear the kit’s metal scan: rubbed bright on the edges, dull in the hollows, never one flat grey)
  const steel = kit.paint('#9a9ea4', { rough: 0.34, metal: 0.92, scan: 'metal', metres: 0.5, strength: 0.45 });
  const dark = kit.paint('#2a2a2c', { rough: 0.6, metal: 0.6, scan: 'metal', metres: 0.5, strength: 0.4 });
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  // (a point in the suit’s frame, x to its left, z out of its front, into the room’s)
  const P = (x, y, z) => [at[0] + c * x + s * z, at[1] + y, at[2] - s * x + c * z];
  const put = (mat, geo, x, y, z, { sx = 1, sy = 1, sz = 1, rx = 0, rz = 0 } = {}) => kit.add(mat, geo, { at: P(x, y, z), ry, rx, rz, scale: [sx, sy, sz] });
  const B = 0.3; // the plinth’s height
  kit.box('freestone', at[0], at[1], at[2], 0.9, B, 0.7, { ry });
  kit.box('ashlar', at[0], at[1] + B, at[2], 0.8, 0.04, 0.6, { ry });
  const y0 = at[1] + B + 0.04 - at[1];
  for (const side of [-1, 1]) {
    const x = side * 0.12;
    // the foot, the greave over the calf, the knee’s cop, the cuisse up the thigh
    put(steel, new THREE.BoxGeometry(0.11, 0.07, 0.26), x, y0 + 0.035, 0.05);
    put(steel, lathe([[0.04, 0], [0.058, 0.08], [0.066, 0.2], [0.055, 0.34], [0.05, 0.42]], seg), x, y0 + 0.06, 0);
    put(steel, new THREE.SphereGeometry(0.065, seg, 8), x, y0 + 0.5, 0.02, { sz: 0.9 });
    put(steel, lathe([[0.06, 0], [0.075, 0.16], [0.085, 0.36]], seg), x, y0 + 0.52, 0);
    // the arm: the pauldron, the rerebrace, the elbow’s cop, the vambrace, the gauntlet
    const ax = side * 0.27;
    put(steel, new THREE.SphereGeometry(0.12, seg, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), ax, y0 + 1.36, 0, { sx: 1.1, sz: 1.0, rz: -side * 0.5 });
    put(steel, lathe([[0.05, 0], [0.055, 0.22]], seg), side * 0.29, y0 + 1.08, 0);
    put(steel, new THREE.SphereGeometry(0.06, seg, 8), side * 0.29, y0 + 1.06, 0.01);
    put(steel, lathe([[0.042, 0], [0.052, 0.12], [0.05, 0.24]], seg), side * 0.29, y0 + 0.8, 0.02, { rx: -0.25 });
    put(dark, new THREE.BoxGeometry(0.08, 0.11, 0.1), side * 0.29, y0 + 0.74, 0.1);
  }
  // the fauld over the hips, the breastplate’s swell, the gorget, the helm and its visor
  put(steel, lathe([[0.2, 0], [0.19, 0.08], [0.175, 0.16], [0.17, 0.2]], seg), 0, y0 + 0.86, 0, { sz: 0.75 });
  put(steel, lathe([[0.17, 0], [0.19, 0.1], [0.215, 0.24], [0.21, 0.36], [0.17, 0.44], [0.09, 0.48]], seg), 0, y0 + 1.04, 0, { sz: 0.72 });
  put(steel, new THREE.BoxGeometry(0.02, 0.36, 0.02), 0, y0 + 1.1, 0.155);
  put(steel, lathe([[0.08, 0], [0.075, 0.07]], seg), 0, y0 + 1.5, 0);
  put(steel, lathe([[0.085, 0], [0.11, 0.06], [0.12, 0.14], [0.11, 0.22], [0.07, 0.28], [0, 0.3]], seg), 0, y0 + 1.56, 0);
  put(dark, new THREE.BoxGeometry(0.14, 0.018, 0.04), 0, y0 + 1.71, 0.1);
  put(steel, new THREE.BoxGeometry(0.014, 0.12, 0.2), 0, y0 + 1.82, -0.02);
  if (halberd && !low) {
    // a halberd stood in its right fist: an oak haft, an iron head with its spike and its axe
    kit.cyl('darkoak', P(-0.29, 0, 0.1)[0], at[1] + B, P(-0.29, 0, 0.1)[2], 0.018, 0.018, 2.3, { seg: 6 });
    const top = y0 + 2.3;
    put('iron', new THREE.ConeGeometry(0.025, 0.28, 6), -0.29, top + 0.14, 0.1);
    put('iron', new THREE.BoxGeometry(0.01, 0.22, 0.18), -0.29, top - 0.08, 0.17);
  }
  kit.solid(at[0], at[2], 0.5);
}
