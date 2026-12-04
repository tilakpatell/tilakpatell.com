// What is in the courtyard's air, by the hour (./samay.js says which; ./sky.js
// eases each one's level in and out): rain in the monsoon, petals on the
// spring wind, fireflies after dark, a skein of birds crossing the sky at
// dawn and dusk. Each is one draw call of plain points, lines or triangles
// moved by hand each frame, and is neither built nor drawn until its hour
// first comes.
//
//   createWeather({ scene, tier }) → { group, update(dt, clock, camera, state), dispose() }

import * as THREE from 'three';

function rand(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const dot = (inner, outer) => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 1, 32, 32, 31);
  g.addColorStop(0, inner);
  g.addColorStop(0.35, outer);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

// ── rain: streaks falling through a box that goes where you go ──
const RAIN = { half: 16, tall: 14, speed: 17, slant: 0.12 };
function makeRain(n) {
  const r = rand(21);
  const pos = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) {
    const x = (r() * 2 - 1) * RAIN.half;
    const y = r() * RAIN.tall;
    const z = (r() * 2 - 1) * RAIN.half;
    const len = 0.35 + r() * 0.5;
    pos.set([x, y, z, x + len * RAIN.slant, y + len, z], i * 6);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.LineBasicMaterial({ color: '#cfd9e4', transparent: true, opacity: 0, depthWrite: false, fog: false });
  // two of it, one above the other: as the lower leaves the bottom the upper has taken its place
  const a = new THREE.LineSegments(g, mat);
  const b = new THREE.LineSegments(g, mat);
  const group = new THREE.Group();
  group.add(a, b);
  for (const m of [a, b]) m.frustumCulled = false;
  return {
    group,
    update(dt, clock, camera, level) {
      mat.opacity = 0.34 * level;
      const fall = (clock * RAIN.speed) % RAIN.tall;
      a.position.set(camera.position.x - fall * RAIN.slant, -fall, camera.position.z);
      b.position.set(camera.position.x - fall * RAIN.slant + RAIN.tall * RAIN.slant, RAIN.tall - fall, camera.position.z);
    },
    dispose() {
      g.dispose();
      mat.dispose();
    },
  };
}

// ── petals: marigold and rose, let go on the wind ──
const PETALS = { half: 17, tall: 7 };
function makePetals(n) {
  const r = rand(33);
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const seeds = [];
  const tints = ['#ffb23a', '#ff8a2a', '#f2577a', '#ffd9e0', '#ffe9a8'].map((c) => new THREE.Color(c));
  for (let i = 0; i < n; i++) {
    pos.set([(r() * 2 - 1) * PETALS.half, r() * PETALS.tall, (r() * 2 - 1) * PETALS.half], i * 3);
    const c = tints[Math.floor(r() * tints.length)];
    col.set([c.r, c.g, c.b], i * 3);
    seeds.push({ fall: 0.28 + r() * 0.3, sway: 0.5 + r() * 0.9, phase: r() * 20 });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const map = dot('rgba(255,255,255,1)', 'rgba(255,255,255,0.9)');
  const mat = new THREE.PointsMaterial({ map, size: 0.085, sizeAttenuation: true, vertexColors: true, transparent: true, opacity: 0, alphaTest: 0.2, depthWrite: false });
  const points = new THREE.Points(g, mat);
  points.frustumCulled = false;
  return {
    group: points,
    update(dt, clock, camera, level) {
      mat.opacity = level;
      for (let i = 0; i < n; i++) {
        const s = seeds[i];
        let x = pos[i * 3] + (0.5 + Math.sin(clock * s.sway + s.phase) * 0.45) * dt;
        let y = pos[i * 3 + 1] - s.fall * dt;
        let z = pos[i * 3 + 2] + Math.cos(clock * s.sway * 0.7 + s.phase) * 0.3 * dt;
        if (y < 0.02) y += PETALS.tall;
        if (x > PETALS.half) x -= PETALS.half * 2;
        if (z > PETALS.half) z -= PETALS.half * 2;
        else if (z < -PETALS.half) z += PETALS.half * 2;
        pos[i * 3] = x;
        pos[i * 3 + 1] = y;
        pos[i * 3 + 2] = z;
      }
      g.attributes.position.needsUpdate = true;
    },
    dispose() {
      g.dispose();
      mat.dispose();
      map.dispose();
    },
  };
}

// ── fireflies: over the parapet and the near dunes, each on its own slow blink ──
function makeFireflies(n) {
  const r = rand(55);
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const flies = [];
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2;
    const d = 5 + r() * 19;
    flies.push({ x: Math.cos(a) * d, y: 0.5 + r() * 2.6, z: Math.sin(a) * d, phase: r() * 30, rate: 0.5 + r() * 0.9, wander: 0.4 + r() * 0.8 });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const map = dot('rgba(255,255,255,1)', 'rgba(255,255,255,0.35)');
  const mat = new THREE.PointsMaterial({ map, size: 0.11, sizeAttenuation: true, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const points = new THREE.Points(g, mat);
  points.frustumCulled = false;
  return {
    group: points,
    update(dt, clock, camera, level) {
      for (let i = 0; i < n; i++) {
        const f = flies[i];
        const t = clock * 0.35 * f.wander + f.phase;
        pos.set([f.x + Math.sin(t) * 1.1 + Math.sin(t * 2.3) * 0.3, f.y + Math.sin(t * 1.7) * 0.35, f.z + Math.cos(t * 0.9) * 1.1], i * 3);
        // lit for a moment, dark for longer
        const b = Math.max(0, Math.sin(clock * f.rate + f.phase)) ** 6 * 2.6 * level;
        col.set([0.78 * b, 1.0 * b, 0.36 * b], i * 3);
      }
      g.attributes.position.needsUpdate = true;
      g.attributes.color.needsUpdate = true;
    },
    dispose() {
      g.dispose();
      mat.dispose();
      map.dispose();
    },
  };
}

// ── birds: a skein far off, each two wings beating, going round the sky ──
function makeBirds(n) {
  const r = rand(77);
  const pos = new Float32Array(n * 4 * 3);
  const index = [];
  const birds = [];
  for (let i = 0; i < n; i++) {
    // a loose V behind the leader
    const row = Math.ceil(i / 2);
    const side = i % 2 ? 1 : -1;
    birds.push({ back: row * 5.5 + r() * 2, out: side * row * 4.2 + (r() - 0.5) * 2, up: (r() - 0.5) * 3, phase: r() * 6, beat: 5.2 + r() * 1.4 });
    const o = i * 4;
    index.push(o, o + 1, o + 2, o + 3, o + 2, o + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(index);
  const mat = new THREE.MeshBasicMaterial({ color: '#1a1420', side: THREE.DoubleSide, transparent: true, opacity: 0, depthWrite: false, fog: false });
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  const ROUND = { radius: 330, height: 78, speed: 0.045 };
  return {
    group: mesh,
    update(dt, clock, camera, level) {
      mat.opacity = 0.85 * level;
      const a = clock * ROUND.speed + 2.2;
      // the leader, where it is and which way it flies (along the circle)
      const lx = Math.cos(a) * ROUND.radius;
      const lz = Math.sin(a) * ROUND.radius - 120;
      const fx = -Math.sin(a);
      const fz = Math.cos(a);
      for (let i = 0; i < n; i++) {
        const b = birds[i];
        const x = lx - fx * b.back + fz * b.out;
        const z = lz - fz * b.back - fx * b.out;
        const y = ROUND.height + b.up + Math.sin(clock * 0.4 + b.phase) * 1.2;
        const flap = Math.sin(clock * b.beat + b.phase) * 1.1;
        const span = 2.3;
        // wing tip, shoulder ahead, shoulder behind, the other tip
        pos.set([x + fz * span, y + flap, z - fx * span, x + fx * 0.7, y, z + fz * 0.7, x - fx * 0.5, y, z - fz * 0.5, x - fz * span, y + flap, z + fx * span], i * 12);
      }
      g.attributes.position.needsUpdate = true;
    },
    dispose() {
      g.dispose();
      mat.dispose();
    },
  };
}

export function createWeather({ scene, tier = 'high' }) {
  const few = tier === 'low' ? 0.4 : tier === 'mid' ? 0.7 : 1;
  const group = new THREE.Group();
  scene.add(group);
  const makers = {
    rain: () => makeRain(Math.round(1700 * few)),
    petals: () => makePetals(Math.round(150 * few)),
    fireflies: () => makeFireflies(Math.round(64 * few)),
    birds: () => makeBirds(13),
  };
  const made = {};
  return {
    group,
    update(dt, clock, camera, state) {
      for (const kind of Object.keys(makers)) {
        const level = state[kind] ?? 0;
        if (level <= 0.004) {
          if (made[kind]) made[kind].group.visible = false;
          continue;
        }
        if (!made[kind]) {
          made[kind] = makers[kind]();
          group.add(made[kind].group);
        }
        made[kind].group.visible = true;
        made[kind].update(dt, clock, camera, level);
      }
    },
    dispose() {
      for (const m of Object.values(made)) m.dispose();
    },
  };
}
