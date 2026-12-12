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
// createPlates(mesh) → { emit({ point, normal, scale, ground }), step(dt) → busy, shift(d), clear(), piece(i) }
//   ground: thrown up off a body's ground, so they fall back onto it and skip off it (crashSmoke.js's
//   fallOn); off it (a ship gone up in space) they fly straight on. piece(i): the i-th plate's
//   { p, life, max, size }, for its trail of smoke
// createFlakes({ flat, light, chunks, ready }) and flakeMeshes(parent, …): what a crash throws up that
//   is its planet's own, and a ring's spray (crashFlavour.js), at the end of this file

import * as THREE from 'three';
import { sharpen } from '../../lib/three/textures';
import { CHUNK_PROPS, COUNT, MOTION, cellRect, drift } from './crashFlavour';
import { fallOn } from './crashSmoke';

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
  const puffs = Array.from({ length: n }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), up: new THREE.Vector3(), age: 0, max: 1, s0: 0, s1: 1, spin: 0, turn: 0, live: false }));
  const tint = new THREE.Color();
  for (let i = 0; i < n; i++) {
    mesh.setMatrixAt(i, ZERO);
    mesh.setColorAt(i, col.setRGB(0, 0, 0)); // (its colour made before its first draw: the program needs it)
  }
  let hot = 1;
  let rise = 0;
  // (rise: how far a puff goes on rising off the ground, of its size a second: hot air, a crash's fireball)
  const emit = ({ point, normal, scale = 1, colour = null, heat = 1, rise: up = 0 }) => {
    hot = heat;
    rise = up;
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
      pf.up.copy(normal);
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
      if (rise) pf.p.addScaledVector(pf.up, pf.s1 * rise * dt);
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
  const ground = { on: false, at: new THREE.Vector3(), n: new THREE.Vector3(0, 1, 0) };
  const emit = ({ point, normal, scale = 1, ground: on = false }) => {
    ground.on = on;
    ground.at.copy(point);
    ground.n.copy(normal);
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
      if (ground.on) fallOn(pl.p, pl.v, ground, dt);
      else pl.p.addScaledVector(pl.v, dt);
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
    ground.at.add(d);
  };
  const clear = () => {
    mesh.visible = false;
  };
  return { emit, step, shift, clear, piece: (i) => (mesh.visible ? (plates[i] ?? null) : null) };
}

// ── what a crash throws up that is its planet's own, and a ring's spray (crashFlavour.js) ──
//
// createFlakes({ flat, light, chunks, ready }) → { emit({ point, normal, scale, flavour, share, velocity }), step(dt, faceQ) → busy, shift(d), clear() }
//   flat: an InstancedMesh of a unit quad of its own (a lit material, flakeAtlas.js's sheet its
//     map), the flat things and every kind's stand-in till its model comes; light: the same, drawn
//     as light (added, over the bloom) and faced to the camera; chunks: { [prop]: InstancedMesh }, a
//     lit material each, the prop's Meshy model once it's come (ready(prop)). Each pool is its
//     mesh's count; a flat or a light pool draws one cell of the sheet at a time (its quad's uvs).
// Each flake flies by its kind's MOTION, solved exactly (crashFlavour.js's drift): thrown out,
// dragged, pulled back toward the body (fall) or lifted off it (rise), and swaying (flutter, its
// sway's own integral). `velocity` (a Vector3, map units a second) is the hull's that knocked them
// off (a ring's spray, ringScene.js): a grain struck by something far heavier than itself leaves
// off the point it hit at (1 + e)(V·m) along that point's normal m, e its bounce, so ahead of the
// ship and out to its sides at up to twice its speed. The points a blunt nose meets have their
// normals cosine-weighted about the way it goes (more grains meet it square on), which is what a
// unit vector plus a random point on the sphere draws (KNOCK).

const GLOW = 2.6; // a light flake's brightness at its brightest, over the bloom
const flakeV = new THREE.Vector3();
const flakeQ = new THREE.Quaternion();
const flakeS = new THREE.Vector3();
const flakeM = new THREE.Matrix4();
const flakeC = new THREE.Color();
const flakeN = new THREE.Vector3();
const SWAY = 3.2; // a flutter's sway, radians a second
const KNOCK = [0.3, 1]; // a grain's bounce off a hull, e: ice and grit are not quite elastic
const knockV = new THREE.Vector3();
const knockM = new THREE.Vector3();

// the quad's uvs, onto one cell of the sheet
function toCell(mesh, kind) {
  const r = cellRect(kind);
  const uv = mesh.geometry.attributes.uv;
  // (PlaneGeometry's corners: top left, top right, bottom left, bottom right)
  uv.setXY(0, r.u0, r.v1);
  uv.setXY(1, r.u1, r.v1);
  uv.setXY(2, r.u0, r.v0);
  uv.setXY(3, r.u1, r.v0);
  uv.needsUpdate = true;
}

function flakePool(mesh, { faced = false } = {}) {
  const n = mesh.count;
  const all = Array.from({ length: n }, () => ({ live: false, p: new THREE.Vector3(), v: new THREE.Vector3(), up: new THREE.Vector3(), side: new THREE.Vector3(), axis: new THREE.Vector3(1, 0, 0), q: new THREE.Quaternion(), spin: 0, size: 0, age: 0, max: 1, phase: 0, mo: null, scale: 1, colour: new THREE.Color(), flicker: 0 }));
  for (let i = 0; i < n; i++) {
    mesh.setMatrixAt(i, ZERO);
    mesh.setColorAt(i, flakeC.setRGB(0, 0, 0)); // (its colour made before its first draw: the program needs it)
  }
  let next = 0;
  const take = () => {
    for (let k = 0; k < n; k++) {
      const f = all[(next + k) % n];
      if (!f.live) {
        next = (next + k + 1) % n;
        return f;
      }
    }
    const f = all[next];
    next = (next + 1) % n;
    return f;
  };
  return { mesh, all, take, faced, cell: null };
}

export function createFlakes({ flat = null, light = null, chunks = {}, ready = () => false } = {}) {
  const flats = flat ? flakePool(flat) : null;
  const lights = light ? flakePool(light, { faced: true }) : null;
  const props = Object.fromEntries(Object.entries(chunks).map(([k, m]) => [k, flakePool(m)]));
  const pools = [flats, lights, ...Object.values(props)].filter(Boolean);

  // which pool a kind is drawn in now, its sheet's cell turned to where it's flat
  const poolOf = (kind) => {
    const mo = MOTION[kind];
    if (!mo) return null;
    if (mo.prop && props[mo.prop] && ready(mo.prop)) return props[mo.prop];
    const pool = mo.glow ? lights : flats;
    if (!pool) return null;
    const cell = mo.cell ?? kind;
    if (pool.cell !== cell) {
      toCell(pool.mesh, cell);
      pool.cell = cell;
    }
    return pool;
  };

  const throwOut = (pool, kind, tints, many, { point, normal, scale, velocity }) => {
    const mo = MOTION[kind];
    for (let i = 0; i < many; i++) {
      const f = pool.take();
      f.live = true;
      f.mo = mo;
      f.scale = scale;
      f.age = -rand(0, 0.08); // (not all on one frame)
      f.max = rand(mo.life[0], mo.life[1]);
      f.up.copy(normal);
      // (out of the surface in a cone, most of it up, some along the ground)
      randomDir(f.v)
        .addScaledVector(normal, 1.25)
        .normalize()
        .multiplyScalar(scale * rand(mo.speed[0], mo.speed[1]));
      if (velocity) {
        const speed = velocity.length();
        if (speed > 0) {
          knockV.copy(velocity).divideScalar(speed);
          knockM.copy(knockV).add(randomDir(flakeV)).normalize();
          f.v.addScaledVector(knockM, (1 + rand(KNOCK[0], KNOCK[1])) * speed * Math.max(0, knockM.dot(knockV)));
        }
      }
      f.p.copy(point).addScaledVector(normal, scale * 0.15);
      randomDir(f.side).addScaledVector(normal, -f.side.dot(normal)).normalize();
      randomDir(f.axis);
      f.q.setFromAxisAngle(randomDir(flakeV), rand(0, Math.PI * 2));
      f.spin = rand(mo.spin[0], mo.spin[1]) * (Math.random() < 0.5 ? -1 : 1);
      f.size = scale * rand(mo.size[0], mo.size[1]);
      f.phase = rand(0, Math.PI * 2);
      f.flicker = rand(5, 11);
      f.colour.set(tints[Math.floor(Math.random() * tints.length) % tints.length]);
      const i0 = pool.all.indexOf(f);
      pool.mesh.setColorAt(i0, pool.faced ? flakeC.setRGB(0, 0, 0) : f.colour);
    }
    if (pool.mesh.instanceColor) pool.mesh.instanceColor.needsUpdate = true;
    pool.mesh.visible = true;
  };

  const emit = ({ point, normal, scale = 1, flavour, share = 1, velocity = null }) => {
    if (!flavour) return;
    flakeN.copy(normal).normalize();
    for (const [kind, tints, count] of [
      [flavour.solid, flavour.tints.solid, flavour.count.solid],
      [flavour.glow, flavour.tints.glow, flavour.count.glow],
    ]) {
      if (!kind || !count) continue;
      const pool = poolOf(kind);
      if (!pool) continue;
      const many = Math.max(1, Math.min(pool.all.length, Math.round(count * share)));
      throwOut(pool, kind, tints.length ? tints : ['#ffffff'], many, { point, normal: flakeN, scale, velocity });
    }
  };

  const stepPool = (pool, dt, faceQ) => {
    const { mesh, all, faced } = pool;
    if (!mesh.visible) return false;
    let any = false;
    for (let i = 0; i < all.length; i++) {
      const f = all[i];
      if (!f.live) continue;
      f.age += dt;
      if (f.age < 0) {
        mesh.setMatrixAt(i, ZERO);
        any = true;
        continue;
      }
      const t = f.age / f.max;
      if (t >= 1) {
        f.live = false;
        mesh.setMatrixAt(i, ZERO);
        continue;
      }
      any = true;
      const mo = f.mo;
      // (only as long as it's been out: one thrown out partway through the step flies the rest of it)
      const h = Math.min(dt, f.age);
      // (each axis solved, so the frame rate doesn't change where it lands: drift)
      const g = (mo.rise - mo.fall) * f.scale;
      for (const ax of ['x', 'y', 'z']) {
        const [x, v] = drift(f.p[ax], f.v[ax], f.up[ax] * g, mo.drag, h);
        f.p[ax] = x;
        f.v[ax] = v;
      }
      // (its sway, cos(SWAY·age + phase) at a speed of flutter·scale·SWAY, integrated over the step)
      if (mo.flutter) f.p.addScaledVector(f.side, (Math.sin(f.age * SWAY + f.phase) - Math.sin((f.age - h) * SWAY + f.phase)) * mo.flutter * f.scale);
      const grow = Math.min(1, f.age / 0.06) * Math.min(1, (1 - t) * 5);
      if (faced) {
        flakeQ.copy(faceQ).multiply(qz.setFromAxisAngle(zAxis, f.phase + f.spin * f.age));
        // (light: in fast, burning down; an ember's flickers)
        const k = (1 - t) ** 1.3 * (mo === MOTION.ember ? 0.75 + 0.25 * Math.sin(f.age * f.flicker) : 1);
        mesh.setColorAt(i, flakeC.copy(f.colour).multiplyScalar(GLOW * k));
      } else flakeQ.copy(f.q.multiply(qz.setFromAxisAngle(f.axis, f.spin * h)));
      mesh.setMatrixAt(i, flakeM.compose(f.p, flakeQ, flakeS.setScalar(f.size * grow)));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (faced && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.visible = any;
    return any;
  };

  return {
    emit,
    step(dt, faceQ) {
      let busy = false;
      for (const pool of pools) busy = stepPool(pool, dt, faceQ) || busy;
      return busy;
    },
    shift(d) {
      for (const pool of pools) for (const f of pool.all) if (f.live) f.p.add(d);
    },
    clear() {
      for (const pool of pools) {
        for (const f of pool.all) f.live = false;
        pool.mesh.visible = false;
      }
    },
  };
}

// The meshes for createFlakes, made the same on both renderers but for their materials:
// make.flat(map), make.light(map), make.chunk() → a material each. The chunks get their Meshy
// models from mid up (meshyProps.js's upgrade, a moment after they're made, `prime`), each readied
// as it comes (`warm`), and a prop that glows (its PROPS look's emissive) glows its own map. → { flat, light, chunks, ready,
// meshes, prime(), dispose() }
export function flakeMeshes(parent, { make, tier = 'mid', upgrade = null, props = {}, map, warm = null }) {
  const quad = (material, n, name) => {
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), material, n);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.visible = false;
    parent.add(mesh);
    return mesh;
  };
  const flat = quad(make.flat(map), COUNT.solid, 'crash-flakes');
  const light = quad(make.light(map), COUNT.glow, 'crash-glints');
  const chunks = {};
  for (const prop of CHUNK_PROPS) {
    const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 1), make.chunk(), COUNT.solid);
    mesh.name = `crash-chunk:${prop}`;
    mesh.frustumCulled = false;
    mesh.visible = false;
    parent.add(mesh);
    chunks[prop] = mesh;
  }
  const have = new Set();
  let primed = false;
  const meshes = [flat, light, ...Object.values(chunks)];
  return {
    flat,
    light,
    chunks,
    meshes,
    ready: (prop) => have.has(prop),
    // (the models fetched once, after the map has come: none on the low tier)
    prime() {
      if (primed || !upgrade || tier === 'low') return;
      primed = true;
      for (const [prop, mesh] of Object.entries(chunks)) {
        upgrade(mesh, prop, { tier, adopt: true, free: true }).then((ok) => {
          if (!ok || mesh.userData.propGone) return;
          const glow = props[prop]?.look?.emissive;
          const m = mesh.material;
          if (glow && m) {
            m.emissive?.set?.('#ffffff');
            m.emissiveMap = m.map ?? null;
            m.emissiveIntensity = glow;
            m.needsUpdate = true;
          }
          warm?.(mesh); // (its maps sent and its shader made now, not on the frame it's first thrown)
          have.add(prop);
        });
      }
    },
    dispose() {
      for (const mesh of meshes) {
        mesh.userData.propGone = true;
        mesh.removeFromParent();
        mesh.geometry.dispose();
        for (const m of [mesh.material].flat()) m.dispose();
        mesh.dispose();
      }
    },
  };
}
