// Sparks: a pool of hot points flung off a blow, one draw for them all
// (the vaporiser's spray off a world's face, beam.js; the embers of a world
// broken or boiled away, bursts.js). Each spark flies out, slows, can be
// pulled back toward a middle (a world's: the spray arcs back onto it) and
// cools as it goes, white-hot to yellow to red to nothing; its size is in
// the map's units, so it shrinks with distance as the world does. The
// oldest spark is the one reused when the pool is full.
//
// createSparks(parent, { most, tint }) → { emit(o), update(dt) → busy, live(), clear(), dispose(), points }
//   emit({ at, dir, spread, speed, n, size, life, pull, centre, drift })
//     at: [x, y, z] in the parent's frame (or a function i → [x, y, z], for sparks off a whole face)
//     dir: the way out ([x, y, z], unit), or null for every way; spread 0 (along dir) … 1 (a hemisphere and past)
//     speed, size (u/s, u): each spark 0.45 to 1.35 times them; life (s): 0.6 to 1.2 times it
//     pull (u/s² toward centre) and centre, for sparks that fall back; drift [x, y, z] (u/s) added to each
//   tint: the hottest sparks' colour, mixed into white (the vaporiser's green, a star's gold)
//   (sparkHeat(age, life) → 0…1, how hot a spark is: its colour, and nothing at its end)

import * as THREE from 'three';

const SPARK_VERT = `
attribute float aSize;
attribute float aHeat;
uniform float uHalfH;
varying float vHeat;
void main() {
  vHeat = aHeat;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aHeat <= 0.0 ? 0.0 : clamp(aSize * projectionMatrix[1][1] * uHalfH / max(0.001, -mv.z), 0.0, 48.0);
}`;
const SPARK_FRAG = `
uniform vec3 uTint;
varying float vHeat;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r2 = dot(d, d) * 4.0;
  if (r2 > 1.0) discard;
  // (a hot point with a soft glow round it)
  float a = exp(-r2 * 9.0) * 1.5 + (1.0 - r2) * (1.0 - r2) * 0.3;
  float h = vHeat;
  vec3 col = mix(vec3(0.8, 0.1, 0.02), vec3(3.4, 1.5, 0.4), smoothstep(0.05, 0.5, h));
  col = mix(col, mix(vec3(4.2, 3.9, 3.4), uTint, 0.35), smoothstep(0.55, 1.0, h));
  gl_FragColor = vec4(col * a * smoothstep(0.0, 0.12, h), 1.0);
}`;

const rand = (a, b) => a + Math.random() * (b - a);

export function sparkHeat(age, life) {
  if (!(life > 0) || age >= life || age < 0) return 0;
  const t = age / life;
  return (1 - t) * (1 - t * 0.35);
}

export function createSparks(parent, { most = 256, tint = [3, 3, 3] } = {}) {
  const pos = new Float32Array(most * 3);
  const vel = new Float32Array(most * 3);
  const mid = new Float32Array(most * 3);
  const pull = new Float32Array(most);
  const age = new Float32Array(most);
  const life = new Float32Array(most);
  const size = new Float32Array(most);
  const heat = new Float32Array(most);
  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
  const sizeAttr = new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage);
  const heatAttr = new THREE.BufferAttribute(heat, 1).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('aSize', sizeAttr);
  geo.setAttribute('aHeat', heatAttr);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uHalfH: { value: 400 }, uTint: { value: new THREE.Color(...tint) } },
    vertexShader: SPARK_VERT,
    fragmentShader: SPARK_FRAG,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    toneMapped: false,
  });
  const points = new THREE.Points(geo, mat);
  points.name = 'cataclysm-sparks';
  points.frustumCulled = false;
  points.renderOrder = 7;
  points.visible = false;
  // (the points' size is in pixels: half the drawing's height, read as it draws)
  const px = new THREE.Vector2();
  points.onBeforeRender = (renderer) => {
    renderer.getDrawingBufferSize?.(px);
    if (px.y > 0) mat.uniforms.uHalfH.value = px.y / 2;
  };
  parent.add(points);
  let next = 0;
  let alive = 0;
  const way = [0, 0, 0];

  return {
    points,
    emit({ at, dir = null, spread = 1, speed = 1, n = 16, size: s = 1, life: l = 1, pull: p = 0, centre = null, drift = null }) {
      for (let k = 0; k < n; k++) {
        const i = next;
        next = (next + 1) % most;
        const from = typeof at === 'function' ? at(k) : at;
        // (a way out: random, bent toward dir by how little it spreads)
        const u = rand(-1, 1);
        const a = rand(0, Math.PI * 2);
        const sq = Math.sqrt(1 - u * u);
        way[0] = sq * Math.cos(a);
        way[1] = u;
        way[2] = sq * Math.sin(a);
        if (dir) {
          // (the random way turned onto dir's side first, so no spark flies back into what it came off)
          const back = way[0] * dir[0] + way[1] * dir[1] + way[2] * dir[2] < 0 ? -1 : 1;
          for (let j = 0; j < 3; j++) way[j] = dir[j] + way[j] * back * spread;
        }
        const len = Math.hypot(way[0], way[1], way[2]) || 1;
        const v = speed * rand(0.45, 1.35);
        for (let j = 0; j < 3; j++) {
          pos[i * 3 + j] = from[j];
          vel[i * 3 + j] = (way[j] / len) * v + (drift?.[j] ?? 0);
          mid[i * 3 + j] = centre ? centre[j] : from[j];
        }
        pull[i] = centre ? p : 0;
        age[i] = 0;
        life[i] = l * rand(0.6, 1.2);
        size[i] = s * rand(0.45, 1.35);
        heat[i] = 1;
      }
      points.visible = true;
    },
    update(dt) {
      if (!points.visible) return false;
      alive = 0;
      const drag = Math.exp(-dt * 0.9);
      for (let i = 0; i < most; i++) {
        if (heat[i] <= 0) continue;
        age[i] += dt;
        heat[i] = sparkHeat(age[i], life[i]);
        if (heat[i] <= 0) continue;
        alive++;
        const o = i * 3;
        if (pull[i] > 0) {
          const dx = mid[o] - pos[o];
          const dy = mid[o + 1] - pos[o + 1];
          const dz = mid[o + 2] - pos[o + 2];
          const d = Math.hypot(dx, dy, dz) || 1;
          vel[o] += (dx / d) * pull[i] * dt;
          vel[o + 1] += (dy / d) * pull[i] * dt;
          vel[o + 2] += (dz / d) * pull[i] * dt;
        }
        for (let j = 0; j < 3; j++) {
          vel[o + j] *= drag;
          pos[o + j] += vel[o + j] * dt;
        }
      }
      posAttr.needsUpdate = sizeAttr.needsUpdate = heatAttr.needsUpdate = true;
      if (!alive) points.visible = false;
      return alive > 0;
    },
    live: () => alive,
    clear() {
      heat.fill(0);
      alive = 0;
      points.visible = false;
    },
    dispose() {
      points.removeFromParent();
      geo.dispose();
      mat.dispose();
    },
  };
}
