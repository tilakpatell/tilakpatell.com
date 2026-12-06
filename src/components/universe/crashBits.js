// What crash.js and its node twin (crashNodes.js) share, beside their
// materials: the billowing puffs of a fireball and of the dust or cloud a
// crash throws up, the bent plates of hull it sheds, the soft ring a ship
// comes out of hyperspace through, and their steps frame to frame. None of it
// is a shader: each side hands in its own material, so the two draw the same.
//
// Why puffs and not one sprite: a single round spot reads as a 2D decal
// stuck on the planet. A dozen billowing ones, each its own size, spin and
// heat, cooling from white through orange to a dark red as they spread, read
// as a fireball; the dust after it rises off the surface and hangs, lit, in
// the planet's own colour.
//
// puffTexture() → a CanvasTexture: a soft billow, uneven at its edge
// plateGeometry() → a curved panel of hull, open, about a unit across
// softRing() → a RingGeometry with a colour on its corners: bright in its middle, nothing at its edges
// createPuffs(mesh, { kind }) → { emit({ point, normal, scale, colour, hot }), step(dt, faceQ) → busy, shift(d), clear() }
//   mesh: an InstancedMesh of a unit quad (the side's own material, additive, its colour the instance's)
// createPlates(mesh) → { emit({ point, normal, scale }), step(dt) → busy, shift(d), clear(), heat }

import * as THREE from 'three';
import { sharpen } from '../../lib/three/textures';

// (a seeded stream: the same billow every time, made once)
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// a billow: soft blobs heaped round the middle, thinning out to an uneven edge
export function puffTexture(size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const r = rng(7);
  const h = size / 2;
  for (let i = 0; i < 46; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * h * 0.55;
    const x = h + Math.cos(a) * d;
    const y = h + Math.sin(a) * d;
    const rad = h * (0.18 + r() * 0.3) * (1 - (d / h) * 0.5);
    const k = 0.1 + r() * 0.16;
    const grad = g.createRadialGradient(x, y, 0, x, y, rad);
    grad.addColorStop(0, `rgba(255,255,255,${k})`);
    grad.addColorStop(0.55, `rgba(255,255,255,${k * 0.45})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // (a hot heart, so a fireball's middle burns brighter than its edge)
  const core = g.createRadialGradient(h, h, 0, h, h, h * 0.5);
  core.addColorStop(0, 'rgba(255,255,255,0.45)');
  core.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = core;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  sharpen(t);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// a panel of hull: a slice of a curved skin, split once along it, so it catches the light as it tumbles
export function plateGeometry() {
  const g = new THREE.CylinderGeometry(1, 1, 0.75, 6, 2, true, 0, 1.05);
  g.rotateY(-0.525).translate(0, 0, -1); // (round its own middle, not the cylinder's)
  // (bent a little more along its length, as a torn plate is)
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + p.getY(i) * p.getY(i) * 0.35);
  g.computeVertexNormals();
  return g;
}

// a ring of light, soft both sides: four rings of corners, the middle two lit
export function softRing(inner = 0.78, outer = 1, segments = 72) {
  const g = new THREE.RingGeometry(inner, outer, segments, 4);
  const p = g.attributes.position;
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const r = Math.hypot(p.getX(i), p.getY(i));
    const u = (r - inner) / (outer - inner); // 0 inside … 1 outside
    const k = Math.exp(-(((u - 0.6) / 0.24) ** 2));
    col.set([k, k, k], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

const rand = (a, b) => a + Math.random() * (b - a);
const randomDir = (v) => v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize();

const FIRE_HOT = new THREE.Color(6, 4.4, 2.4);
const FIRE_MID = new THREE.Color(4, 1.7, 0.45);
const FIRE_END = new THREE.Color(0.55, 0.1, 0.03);
const DUST = new THREE.Color(0.62, 0.55, 0.48);

const m4 = new THREE.Matrix4();
const qs = new THREE.Quaternion();
const qz = new THREE.Quaternion();
const s3 = new THREE.Vector3();
const zAxis = new THREE.Vector3(0, 0, 1);
const tan = new THREE.Vector3();
const col = new THREE.Color();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

// fire: up fast and out, cooling; dust: thrown up off the surface, slower, hanging, in the body's colour
export function createPuffs(mesh, { kind = 'fire' } = {}) {
  const n = mesh.count;
  const fire = kind === 'fire';
  const puffs = Array.from({ length: n }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), age: 0, max: 1, s0: 0, s1: 1, spin: 0, turn: 0, live: false }));
  const tint = new THREE.Color();
  for (let i = 0; i < n; i++) {
    mesh.setMatrixAt(i, ZERO);
    mesh.setColorAt(i, col.setRGB(0, 0, 0)); // (its colour made before its first draw: the program needs it)
  }
  let hot = 1;
  const emit = ({ point, normal, scale = 1, colour = null, heat = 1 }) => {
    hot = heat;
    if (colour) tint.copy(colour);
    else tint.copy(DUST);
    for (const pf of puffs) {
      pf.live = true;
      pf.age = fire ? rand(0, 0.06) : -rand(0.05, 0.35); // (the dust comes up after the fire)
      // (lifted off the surface by about half a puff, or the ground cuts each one off in a hard line)
      pf.p.copy(point).addScaledVector(normal, scale * (fire ? 0.3 : 0.28));
      if (fire) {
        randomDir(pf.v)
          .addScaledVector(normal, 1.2)
          .normalize()
          .multiplyScalar(scale * rand(0.6, 2.2));
        pf.max = rand(0.55, 1.25);
        pf.s0 = scale * rand(0.15, 0.3);
        pf.s1 = scale * rand(0.7, 1.4);
      } else {
        // (a curtain: up along the normal, and out across the ground round it)
        randomDir(tan).addScaledVector(normal, -tan.dot(normal)).normalize();
        pf.v
          .copy(normal)
          .multiplyScalar(scale * rand(0.25, 1.1))
          .addScaledVector(tan, scale * rand(0.3, 1.3));
        pf.p.addScaledVector(tan, scale * rand(0, 0.25));
        pf.max = rand(2, 3.6);
        pf.s0 = scale * rand(0.25, 0.5);
        pf.s1 = scale * rand(1.1, 2.1);
      }
      pf.spin = rand(0, Math.PI * 2);
      pf.turn = rand(-0.6, 0.6);
    }
    mesh.visible = true;
  };
  // faceQ: the camera's turn in the parent's frame, so each quad faces it
  const step = (dt, faceQ) => {
    if (!mesh.visible) return false;
    let any = false;
    for (let i = 0; i < n; i++) {
      const pf = puffs[i];
      if (!pf.live) continue;
      pf.age += dt;
      if (pf.age < 0) {
        mesh.setMatrixAt(i, ZERO);
        any = true;
        continue;
      }
      const t = pf.age / pf.max;
      if (t >= 1) {
        pf.live = false;
        mesh.setMatrixAt(i, ZERO);
        continue;
      }
      any = true;
      pf.v.multiplyScalar(Math.exp(-dt * (fire ? 2.4 : 1.1)));
      pf.p.addScaledVector(pf.v, dt);
      pf.spin += pf.turn * dt;
      const grow = 1 - Math.exp(-pf.age * (fire ? 5 : 1.6));
      const size = pf.s0 + (pf.s1 - pf.s0) * grow;
      qs.copy(faceQ).multiply(qz.setFromAxisAngle(zAxis, pf.spin));
      mesh.setMatrixAt(i, m4.compose(pf.p, qs, s3.setScalar(size)));
      if (fire) {
        // white-hot, then orange, then a dark red as it thins
        if (t < 0.18) col.copy(FIRE_HOT).lerp(FIRE_MID, t / 0.18);
        else col.copy(FIRE_MID).lerp(FIRE_END, Math.min(1, (t - 0.18) / 0.55));
        col.multiplyScalar((1 - t) ** 1.4 * hot);
      } else {
        // in quickly, lit by the fire at first, then its own colour, thinning away
        const k = Math.min(1, pf.age / 0.35) * (1 - t) ** 2.2;
        col
          .copy(FIRE_MID)
          .multiplyScalar(0.3)
          .lerp(tint, Math.min(1, pf.age / 0.8))
          .multiplyScalar(0.3 * k);
      }
      mesh.setColorAt(i, col);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.visible = any;
    return any;
  };
  const shift = (d) => {
    for (const pf of puffs) if (pf.live) pf.p.add(d);
  };
  const clear = () => {
    for (const pf of puffs) pf.live = false;
    mesh.visible = false;
  };
  return { emit, step, shift, clear };
}

// the hull's plates: thrown out tumbling, glowing where they tore, cooling to dark metal
export function createPlates(mesh) {
  const n = mesh.count;
  const plates = Array.from({ length: n }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), axis: new THREE.Vector3(1, 0, 0), spin: 0, size: 0, life: 0, max: 1, q: new THREE.Quaternion() }));
  const grey = new THREE.Color();
  for (let i = 0; i < n; i++) {
    mesh.setMatrixAt(i, ZERO);
    // (each its own shade of the hull: a painted plate, a bare one, a scorched one)
    mesh.setColorAt(i, grey.setHSL(0.6, 0.06, 0.32 + (i % 5) * 0.07));
  }
  const emit = ({ point, normal, scale = 1 }) => {
    for (const pl of plates) {
      pl.p.copy(point).addScaledVector(normal, 0.05 * scale);
      randomDir(pl.v)
        .addScaledVector(normal, 1.1)
        .normalize()
        .multiplyScalar(scale * rand(0.5, 1.9));
      randomDir(pl.axis);
      pl.q.setFromAxisAngle(randomDir(s3), rand(0, Math.PI * 2));
      pl.spin = rand(3, 9);
      pl.size = scale * rand(0.025, 0.07);
      pl.life = 0;
      pl.max = rand(1.4, 2.6);
    }
    mesh.visible = true;
  };
  const step = (dt) => {
    if (!mesh.visible) return false;
    let any = false;
    for (let i = 0; i < n; i++) {
      const pl = plates[i];
      pl.life += dt;
      const k = Math.max(0, 1 - pl.life / pl.max);
      if (k > 0) any = true;
      pl.v.multiplyScalar(Math.exp(-dt * 0.8));
      pl.p.addScaledVector(pl.v, dt);
      pl.q.multiply(qz.setFromAxisAngle(pl.axis, pl.spin * dt));
      // (it shrinks away only at the very end, and smoothly)
      mesh.setMatrixAt(i, m4.compose(pl.p, pl.q, s3.setScalar(pl.size * Math.min(1, k * 4))));
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.visible = any;
    return any;
  };
  const shift = (d) => {
    for (const pl of plates) pl.p.add(d);
  };
  const clear = () => {
    mesh.visible = false;
  };
  return { emit, step, shift, clear };
}
