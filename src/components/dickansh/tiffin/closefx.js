// The close-ups' small machinery (./closeups.js): steam as soft points that
// rise, drift and fade (one draw a station), bubbles that swell and pop on
// oil or a simmering pot (one instanced mesh), the seasoned iron tawa, the
// slotted spoon and the ladle, a lathe from a profile, and a tracker that
// lets go of what a close-up made for itself.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { metal, paint } from './foodkit';

const TAU = Math.PI * 2;

// what a close-up makes for itself, let go together
export function trackOf() {
  const own = [];
  return {
    own,
    track(x) {
      own.push(x);
      return x;
    },
    dispose() {
      for (const x of own) x.dispose?.();
      own.length = 0;
    },
  };
}

export const latheOf = (pts, seg = 64) =>
  new THREE.LatheGeometry(
    pts.map(([r, y]) => new THREE.Vector2(r, y)),
    seg,
  );

const soft = (kit) =>
  kit.get('tex:soft', () =>
    paint(64, 64, (g, w) => {
      const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(0.4, 'rgba(255,255,255,0.5)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, w);
    }),
  );

// steam: n points at most; emit(dt, rate a second, at() → [x, y, z]); update(dt, t)
export function puffs(kit, n, { size = 0.08, rise = 0.12, life = 2, alpha = 0.2, color = 0xffffff } = {}) {
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 4);
  const c = new THREE.Color(color);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b, 0], i * 4);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  const mat = new THREE.PointsMaterial({ size, map: soft(kit), vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: true });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 5;
  const age = new Float32Array(n).fill(-1);
  const seed = new Float32Array(n);
  let owed = 0;
  let next = 0;
  return {
    points,
    emit(dt, rate, at) {
      owed += rate * dt;
      while (owed >= 1) {
        owed -= 1;
        const i = next;
        next = (next + 1) % n;
        const [x, y, z] = at();
        pos.set([x, y, z], i * 3);
        age[i] = 0;
        seed[i] = Math.random() * 10;
      }
    },
    update(dt, t) {
      for (let i = 0; i < n; i++) {
        if (age[i] < 0) continue;
        age[i] += dt;
        const k = age[i] / life;
        if (k >= 1) {
          age[i] = -1;
          col[i * 4 + 3] = 0;
          continue;
        }
        pos[i * 3] += Math.sin(t * 0.9 + seed[i]) * 0.02 * dt;
        pos[i * 3 + 1] += rise * dt * (1 - k * 0.5);
        pos[i * 3 + 2] += Math.cos(t * 0.7 + seed[i]) * 0.02 * dt;
        col[i * 4 + 3] = alpha * Math.sin(Math.PI * Math.min(1, k * 1.4)) * (1 - k);
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

// bubbles on a surface (its local y = 0): update(dt, rate, at() → [x, z])
export function bubbles(kit, n, { color = 0xffffff, size = 0.0028 } = {}) {
  const geo = new THREE.SphereGeometry(1, 10, 8);
  const mat = new THREE.MeshPhysicalMaterial({ color, roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.55, depthWrite: false });
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  const b = Array.from({ length: n }, () => ({ x: 0, z: 0, age: -1, life: 1, s: 1 }));
  const dm = new THREE.Object3D();
  let owed = 0;
  let next = 0;
  const hide = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < n; i++) mesh.setMatrixAt(i, hide);
  return {
    mesh,
    update(dt, rate, at) {
      owed += rate * dt;
      while (owed >= 1) {
        owed -= 1;
        const q = b[next];
        next = (next + 1) % n;
        [q.x, q.z] = at();
        q.age = 0;
        q.life = 0.25 + Math.random() * 0.6;
        q.s = size * (0.4 + Math.random());
      }
      for (let i = 0; i < n; i++) {
        const q = b[i];
        if (q.age < 0) continue;
        q.age += dt;
        const k = q.age / q.life;
        if (k >= 1) {
          q.age = -1;
          mesh.setMatrixAt(i, hide);
          continue;
        }
        const s = q.s * (0.3 + k * 0.9);
        dm.position.set(q.x, s * 0.2, q.z);
        dm.scale.set(s, s * 0.6, s);
        dm.updateMatrix();
        mesh.setMatrixAt(i, dm.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      mesh.dispose();
    },
  };
}

// the tawa: seasoned iron, R across, T thick, its top at y = T
export function ironDisc(kit, R, T) {
  const g = new THREE.Group();
  const top = new THREE.Mesh(
    kit.get(`geo:tawa:top:${R}:${T}`, () => new THREE.CircleGeometry(R, 128).rotateX(-Math.PI / 2).translate(0, T, 0)),
    metal(kit, 'iron'),
  );
  const rim = new THREE.Mesh(
    kit.get(`geo:tawa:rim:${R}:${T}`, () =>
      latheOf(
        [
          [0, 0],
          [R * 0.97, 0],
          [R, 0.002],
          [R + 0.0015, T * 0.6],
          [R, T],
          [R - 0.001, T + 0.0004],
        ],
        128,
      ),
    ),
    metal(kit, 'blackiron'),
  );
  top.receiveShadow = rim.receiveShadow = true;
  rim.castShadow = true;
  g.add(top, rim);
  return g;
}

const steel2 = (kit) =>
  kit.get('mat:steel:double', () => {
    const m = metal(kit, 'steel').clone();
    m.side = THREE.DoubleSide;
    return m;
  });

// the slotted spoon (a jhara): a flat round of holes and a long handle, its face at y = 0
export function spoonMesh(kit) {
  const geo = kit.get('geo:jhara', () => {
    const sh = new THREE.Shape();
    sh.absarc(0, 0, 0.065, 0, TAU, false);
    const holes = [[0, 0]];
    for (const [n, d] of [
      [7, 0.022],
      [13, 0.045],
    ])
      for (let i = 0; i < n; i++) holes.push([Math.cos((i / n) * TAU) * d, Math.sin((i / n) * TAU) * d]);
    for (const [x, y] of holes) {
      const h = new THREE.Path();
      h.absarc(x, y, 0.0045, 0, TAU, true);
      sh.holes.push(h);
    }
    const face = new THREE.ShapeGeometry(sh, 24).rotateX(-Math.PI / 2);
    const rim = new THREE.TorusGeometry(0.065, 0.002, 6, 64).rotateX(Math.PI / 2);
    const handle = new THREE.BoxGeometry(0.28, 0.004, 0.012).translate(0.2, 0, 0).rotateZ(0.22);
    return mergeGeometries([face.toNonIndexed(), rim.toNonIndexed(), handle.toNonIndexed()]);
  });
  const m = new THREE.Mesh(geo, steel2(kit));
  m.castShadow = true;
  return m;
}

// a ladle, as a kitchen's is: a deep round bowl (its rim at y = 0, rolled), and a
// handle from its rim rising away along +x in a gentle curve to a flat grip
export const LADLE = { r: 0.033, reach: 0.2, rise: 0.12 }; // (the bowl's radius; how far and how high the grip's end is from the rim)
export function ladleMesh(kit) {
  const geo = kit.get('geo:ladle', () => {
    const { r } = LADLE;
    const bowl = latheOf(
      Array.from({ length: 9 }, (_, i) => {
        const a = (i / 8) * (Math.PI / 2);
        return [Math.sin(a) * r, -Math.cos(a) * r];
      }),
    );
    const rim = new THREE.TorusGeometry(r, 0.0025, 6, 28).rotateX(Math.PI / 2);
    const path = new THREE.CatmullRomCurve3([
      new THREE.Vector3(r, 0.001, 0),
      new THREE.Vector3(r + 0.02, 0.022, 0),
      new THREE.Vector3(r + 0.07, 0.065, 0),
      new THREE.Vector3(r + 0.13, 0.1, 0),
      new THREE.Vector3(r + LADLE.reach - 0.035, 0.115, 0),
    ]);
    const handle = new THREE.TubeGeometry(path, 20, 0.0042, 8);
    // (the grip: flat, wider, on along the handle's last line)
    const grip = new THREE.CapsuleGeometry(0.0075, 0.03, 4, 10)
      .scale(1, 1, 0.45)
      .rotateZ(-Math.PI / 2 + 0.25)
      .translate(r + LADLE.reach - 0.017, LADLE.rise, 0);
    // (one draw: the same attributes in each, none indexed)
    const parts = [bowl, rim, handle, grip].map((g) => (g.deleteAttribute('uv'), g.index ? g.toNonIndexed() : g));
    return mergeGeometries(parts);
  });
  const m = new THREE.Mesh(geo, steel2(kit));
  m.castShadow = true;
  return m;
}
