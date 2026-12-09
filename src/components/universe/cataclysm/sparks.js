// Sparks: a pool of hot streaks flung off a blow, one draw for them all
// (the vaporiser's spray off a world's face, beam.js; the embers of a world
// broken or boiled away, bursts.js; the motes the Force lifts, rays.js).
// Each spark flies out, slows, can be pulled back toward a middle (a
// world's: the spray arcs back onto it) and cools as it goes, white-hot to
// yellow to red to nothing. It's drawn as a streak along the way it flies,
// as long as the ground it covers in a moment (a fast one a line, a slow one
// a point), with round ends; its width is in the map's units, so it narrows
// with distance as the world does, and never under a pixel and a half. The
// oldest spark is the one reused when the pool is full.
//
// createSparks(parent, { most, tint }) → { emit(o), update(dt) → busy, live(), at(i), clear(), dispose(), mesh }
//   emit({ at, dir, spread, speed, n, size, life, pull, centre, drift })
//     at: [x, y, z] in the parent's frame (or a function i → [x, y, z], for sparks off a whole face)
//     dir: the way out ([x, y, z], unit), or null for every way; spread 0 (along dir) … 1 (a hemisphere and past)
//     speed, size (u/s, u): each spark 0.45 to 1.35 times them; life (s): 0.6 to 1.2 times it
//     pull (u/s² toward centre) and centre, for sparks that fall back; drift [x, y, z] (u/s) added to each
//   tint: the hottest sparks' colour, mixed into white (the vaporiser's green, a star's gold)
//   at(i) → spark i's place [x, y, z]
//   (sparkHeat(age, life) → 0…1, how hot a spark is: its colour, and nothing at its end)

import * as THREE from 'three';

const STREAK = 0.07; // (seconds of its flight a streak is long)
// (each spark a quad from its tail to its head, turned across the screen to face you)
const SPARK_VERT = `
attribute vec2 aCorner;
attribute vec3 iPos;
attribute vec3 iVel;
attribute float iSize;
attribute float iHeat;
uniform vec2 uHalf;
varying float vHeat;
varying vec2 vAt;
varying float vLen;
varying float vW;
void main() {
  vHeat = iHeat;
  vec4 mh = modelViewMatrix * vec4(iPos, 1.0);
  vec4 mt = modelViewMatrix * vec4(iPos - iVel * ${STREAK.toFixed(3)}, 1.0);
  if (iHeat <= 0.0 || mh.z > -0.001) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  if (mt.z > -0.001) mt = mh;
  vec4 ch = projectionMatrix * mh;
  vec4 ct = projectionMatrix * mt;
  vec2 head = ch.xy / ch.w * uHalf;
  vec2 tail = ct.xy / ct.w * uHalf;
  float w = clamp(iSize * projectionMatrix[1][1] * uHalf.y / -mh.z, 1.5, 40.0);
  vec2 d = head - tail;
  float len = length(d);
  vec2 dir = len > 1e-3 ? d / len : vec2(1.0, 0.0);
  vec2 side = vec2(-dir.y, dir.x);
  // (out past each end by half its width, for a round cap)
  float along = mix(-w * 0.5, len + w * 0.5, aCorner.x);
  vec2 px = tail + dir * along + side * aCorner.y * w * 0.5;
  vAt = vec2(along, aCorner.y * w * 0.5);
  vLen = len;
  vW = w;
  gl_Position = vec4(px / uHalf * ch.w, ch.z, ch.w);
}`;
const SPARK_FRAG = `
uniform vec3 uTint;
varying float vHeat;
varying vec2 vAt;
varying float vLen;
varying float vW;
void main() {
  // (how far from the line between its tail and head, in its half-widths: a hot core, a soft glow)
  float x = clamp(vAt.x, 0.0, vLen);
  float d = length(vec2(vAt.x - x, vAt.y)) / (vW * 0.5);
  if (d > 1.0) discard;
  float a = exp(-d * d * 6.0) * 1.4 + (1.0 - d) * 0.25;
  // (brightest at its head, fading back along its tail)
  a *= mix(0.3, 1.0, vLen > 0.0 ? x / vLen : 1.0);
  // (a short streak's light spread over less, a long one's over more)
  a *= clamp(vW * 2.0 / (vLen + vW), 0.35, 1.0);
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
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
  geo.setAttribute('aCorner', new THREE.BufferAttribute(new Float32Array([0, -1, 1, -1, 1, 1, 0, 1]), 2));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const posAttr = new THREE.InstancedBufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
  const velAttr = new THREE.InstancedBufferAttribute(vel, 3).setUsage(THREE.DynamicDrawUsage);
  const sizeAttr = new THREE.InstancedBufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage);
  const heatAttr = new THREE.InstancedBufferAttribute(heat, 1).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('iPos', posAttr);
  geo.setAttribute('iVel', velAttr);
  geo.setAttribute('iSize', sizeAttr);
  geo.setAttribute('iHeat', heatAttr);
  geo.instanceCount = most;
  const mat = new THREE.ShaderMaterial({
    uniforms: { uHalf: { value: new THREE.Vector2(600, 400) }, uTint: { value: new THREE.Color(...tint) } },
    vertexShader: SPARK_VERT,
    fragmentShader: SPARK_FRAG,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'cataclysm-sparks';
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  mesh.visible = false;
  // (the streaks are drawn in pixels: half the drawing's size, read as it draws)
  const px = new THREE.Vector2();
  mesh.onBeforeRender = (renderer) => {
    renderer.getDrawingBufferSize?.(px);
    if (px.y > 0) mat.uniforms.uHalf.value.set(px.x / 2, px.y / 2);
  };
  parent.add(mesh);
  let next = 0;
  let alive = 0;
  const way = [0, 0, 0];

  return {
    mesh,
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
      mesh.visible = true;
    },
    update(dt) {
      if (!mesh.visible) return false;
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
      posAttr.needsUpdate = velAttr.needsUpdate = sizeAttr.needsUpdate = heatAttr.needsUpdate = true;
      if (!alive) mesh.visible = false;
      return alive > 0;
    },
    live: () => alive,
    at: (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]],
    clear() {
      heat.fill(0);
      alive = 0;
      mesh.visible = false;
    },
    dispose() {
      mesh.removeFromParent();
      geo.dispose();
      mat.dispose();
    },
  };
}
