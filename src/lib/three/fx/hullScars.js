// The marks a shot leaves on a hull: a patch of metal struck white-hot that
// cools through orange and red and is gone, lying flat on the surface it hit
// and riding with the ship, since it is the ship’s child and not the
// world’s. So a hit reads as a hit on that part of that ship, where a
// camera-facing flash reads as a ball of light in front of it. Pooled: the
// oldest gives way when every one is out. Plain materials, no shader of its
// own.
//
//   heat(k, out) → the colour at k of the way through its life (0 struck,
//     1 cold), as [r, g, b] over 1 where it should bloom; out[3] its opacity
//   ripple(k, out) → the same for a splash off a shield
//   scarTexture() → the mark’s canvas: a hot core and ragged streaks (needs a DOM)
//   bracketTexture() → four corner brackets, for marking a part on a hull (needs a DOM)
//   createHullScars({ texture, max }) → {
//     add(parent, point, normal, { size, life, shield }): on `parent` (the
//       ship’s drawn group), at `point` facing `normal`, both in parent’s own
//       frame; size in parent’s units; shield: a ripple off a shield in
//       place of a burn (blue-white, running out as it fades),
//     strike(parent, point, normal, { size, life, shield }): the same, with
//       the point, the normal and the size in the frame `parent` sits in (the
//       map’s, as a hit comes): carried into parent’s own by its place, turn
//       and (even) scale,
//     update(dt), clear(parent?), count, dispose() }

import * as THREE from 'three';

// struck, glowing, dull, cold: where along its life, and the colour there
// (only the strike itself is over the bloom's line: a glowing plate that
// bloomed would be a ball of light again)
const RAMP = [
  [0, 2.6, 2.2, 1.6],
  [0.05, 1.7, 0.95, 0.3],
  [0.3, 1.1, 0.34, 0.06],
  [0.7, 0.5, 0.07, 0.01],
  [1, 0.16, 0.015, 0],
];

export function heat(k, out = [0, 0, 0, 1]) {
  k = Math.min(1, Math.max(0, k));
  let i = 1;
  while (i < RAMP.length - 1 && RAMP[i][0] < k) i++;
  const a = RAMP[i - 1];
  const b = RAMP[i];
  const f = (k - a[0]) / (b[0] - a[0] || 1);
  for (let c = 0; c < 3; c++) out[c] = a[c + 1] + (b[c + 1] - a[c + 1]) * f;
  out[3] = k < 0.75 ? 1 : (1 - k) / 0.25; // (gone by the end, not cut off)
  return out;
}

export function scarTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  // (drawn in black and white on black: the mark is added to what's under it, so black is nothing)
  g.fillStyle = '#000';
  g.fillRect(0, 0, 128, 128);
  const core = g.createRadialGradient(64, 64, 0, 64, 64, 30);
  core.addColorStop(0, 'rgba(255,255,255,1)');
  core.addColorStop(0.3, 'rgba(255,255,255,0.6)');
  core.addColorStop(0.7, 'rgba(255,255,255,0.12)');
  core.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = core;
  g.fillRect(0, 0, 128, 128);
  // the streaks thrown out along the plating: uneven, so it isn’t a disc
  // (a fixed sequence: every scar is the one texture, turned)
  let seed = 11;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI * 2 + (rnd() - 0.5) * 0.5;
    const len = 22 + rnd() * 40;
    const w = 0.05 + rnd() * 0.09;
    const grad = g.createLinearGradient(64, 64, 64 + Math.cos(a) * len, 64 + Math.sin(a) * len);
    grad.addColorStop(0, 'rgba(255,255,255,0.75)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(64 + Math.cos(a - w) * 6, 64 + Math.sin(a - w) * 6);
    g.lineTo(64 + Math.cos(a) * len, 64 + Math.sin(a) * len);
    g.lineTo(64 + Math.cos(a + w) * 6, 64 + Math.sin(a + w) * 6);
    g.closePath();
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function bracketTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.strokeStyle = 'rgba(255,255,255,1)';
  g.lineCap = 'square';
  g.lineWidth = 3;
  const [lo, hi, arm] = [8, 120, 24];
  for (const [x, y, dx, dy] of [
    [lo, lo, 1, 1],
    [hi, lo, -1, 1],
    [lo, hi, 1, -1],
    [hi, hi, -1, -1],
  ]) {
    g.beginPath();
    g.moveTo(x + dx * arm, y);
    g.lineTo(x, y);
    g.lineTo(x, y + dy * arm);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// a shot splashed off a shield: blue-white, fading as it runs out
export function ripple(k, out = [0, 0, 0, 1]) {
  k = Math.min(1, Math.max(0, k));
  const f = (1 - k) ** 2;
  out[0] = 0.9 * f;
  out[1] = 1.7 * f;
  out[2] = 3.6 * f;
  out[3] = 1;
  return out;
}

const Z = new THREE.Vector3(0, 0, 1);
const N = new THREE.Vector3();
const SPIN = new THREE.Quaternion();
const H = [0, 0, 0, 1];
const INV = new THREE.Matrix4();
const P = new THREE.Vector3();
const Q = new THREE.Quaternion();
const W = new THREE.Vector3();
const LIFT = 0.04; // a scar stands this share of its size off the plating, clear of the rivets under it

export function createHullScars({ texture = null, max = 28 } = {}) {
  const geo = new THREE.PlaneGeometry(1, 1);
  const free = [];
  const live = [];
  const make = () => {
    // (seen from outside the plate it lies on only; drawn a little toward the eye, so plating at its own depth doesn't cut it)
    const mat = new THREE.MeshBasicMaterial({ map: texture, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.userData.noHull = true; // (never part of the hull it lies on: lib/three/drawnHull.js)
    mesh.renderOrder = 6;
    return { mesh, age: 0, life: 1, size: 1, shield: false };
  };
  const retire = (s) => {
    s.mesh.removeFromParent();
    free.push(s);
  };
  return {
    strike(parent, point, normal, { size = 1, life = 4, shield = false } = {}) {
      parent.updateMatrix();
      P.set(point.x ?? point[0], point.y ?? point[1], point.z ?? point[2]).applyMatrix4(INV.copy(parent.matrix).invert());
      W.set(normal.x ?? normal[0], normal.y ?? normal[1], normal.z ?? normal[2]).applyQuaternion(Q.copy(parent.quaternion).invert());
      return this.add(parent, P, W, { size: size / (parent.scale.x || 1), life, shield });
    },
    add(parent, point, normal, { size = 1, life = 4, shield = false } = {}) {
      let s = free.pop();
      if (!s) {
        if (live.length < max) s = make();
        else {
          s = live.shift();
          s.mesh.removeFromParent();
        }
      }
      N.set(normal.x ?? normal[0], normal.y ?? normal[1], normal.z ?? normal[2]);
      if (N.lengthSq() < 1e-8) N.copy(Z);
      N.normalize();
      s.mesh.quaternion.setFromUnitVectors(Z, N).multiply(SPIN.setFromAxisAngle(Z, Math.random() * Math.PI * 2));
      s.mesh.position.set(point.x ?? point[0], point.y ?? point[1], point.z ?? point[2]).addScaledVector(N, size * LIFT);
      s.age = 0;
      s.life = life;
      s.size = size;
      s.shield = shield;
      s.mesh.scale.setScalar(size * (shield ? 0.35 : 0.7));
      (shield ? ripple : heat)(0, H);
      s.mesh.material.color.setRGB(H[0], H[1], H[2]);
      s.mesh.material.opacity = 1;
      parent.add(s.mesh);
      live.push(s);
      return s.mesh;
    },
    update(dt) {
      for (let i = live.length - 1; i >= 0; i--) {
        const s = live[i];
        s.age += dt;
        const k = s.age / s.life;
        // (its ship gone from the scene: so is the mark)
        if (k >= 1 || !s.mesh.parent) {
          live.splice(i, 1);
          retire(s);
          continue;
        }
        (s.shield ? ripple : heat)(k, H);
        s.mesh.material.color.setRGB(H[0], H[1], H[2]);
        s.mesh.material.opacity = H[3];
        // a burn is struck wide, then drawn in as it cools; a ripple runs out
        s.mesh.scale.setScalar(s.size * (s.shield ? 0.35 + 0.65 * Math.sqrt(k) : k < 0.06 ? 0.7 + (k / 0.06) * 0.3 : 1 - 0.35 * k));
      }
    },
    // every mark off (or those on `parent` only: a ship jumping away)
    clear(parent = null) {
      for (let i = live.length - 1; i >= 0; i--) {
        if (parent && live[i].mesh.parent !== parent) continue;
        retire(live.splice(i, 1)[0]);
      }
    },
    get count() {
      return live.length;
    },
    dispose() {
      for (const s of live.splice(0)) s.mesh.removeFromParent();
      for (const s of [...free.splice(0)]) s.mesh.material.dispose();
      geo.dispose();
    },
  };
}
