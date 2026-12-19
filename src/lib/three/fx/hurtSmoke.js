// The smoke a hurt ship trails, and its fire, drawn as lit volumes: each puff
// is a ball of smoke worked out in the shader, not a picture of one. A ray
// from the eye through the puff's ball gives the depth of smoke it crosses
// (a density falling to nothing at the ball's edge, so the depth is
// (4/3)·L³ of the half chord L, and no hard rim), a noise that rides with the
// puff breaks its edge and its body up into billows, and the light it lets
// through is exp(−depth): an over, not an add, so smoke darkens what is
// behind it. What lights it is the scene's own lights (the material takes
// three's light uniforms): the sun and every other directional light, the
// pool of point lights (the engines', the blasts', a hull's fire), and the
// sky's light probe and ambient for its shade. Each light is dimmed by the
// smoke between it and the point (the depth to the ball's edge along the
// light), so a puff is lit on its sun side and dark on its far one, and is
// brighter looking toward the sun through it than away (a phase that
// scatters forward, as smoke does). Puffs born under a quarter's health burn:
// a black-body glow from white-orange to deep red, hottest in the thick of
// the puff, over the bloom's line while it is hot, cooling to soot.
//
// A puff is thrown from the place on the hull (the parts table's, or the
// system's rough place: ./hurtLook.js's SITES) with some of the ship's own
// velocity, measured from where that place was last frame, and falls behind
// as it grows; puffs from a fast ship are laid along the way it went since
// the last frame, so the trail is unbroken whatever the frame rate.
//
// One draw for every ship's smoke: an instanced quad per puff, sorted far to
// near each frame. What each level spends is ./hurtLook.js's HURT_COST.
//
// createHurtSmoke(parent, { level }) → {
//   feed(key, group, size, hurt, dt, { seed, sites }): one ship's smoke this
//     frame: `group` its drawn model (nose +z, its world matrix current),
//     `size` its model's size in the group's own units ({ x, y, z }), `hurt`
//     ./hurtLook.js's hurtOf; seed: which side a wing smokes on; sites: a
//     system's place in place of the rough one ({ engines: [x, y, z] } in
//     shares of the half-size), and `hull`: where a hull hurt as one number
//     smokes from
//   forget(key): that ship gone (its puffs stay, and thin out where they are)
//   step(dt, camera): ages, moves and sorts the puffs; draws them
//   clear(), dispose(), count (puffs alive), mesh }
// Points are in `parent`'s space; the mesh sits at the eye and its puffs are drawn about it.

import * as THREE from 'three';
import { OUT, SITES, SYSTEMS, carried, costOf, grow, heatAt, smokeOf, thin } from './hurtLook';

const VERT = /* glsl */ `
attribute vec4 aPuff; // centre (parent's space), radius
attribute vec4 aLook; // density, dark, heat, seed
varying vec3 vView;
varying vec3 vCentre;
varying float vR;
varying vec4 vLook;
void main() {
  vec4 c = modelViewMatrix * vec4(aPuff.xyz, 1.0);
  float r = aPuff.w * length(modelViewMatrix[0].xyz);
  // the quad stands at the ball's front, wide enough to cover its outline from the eye
  float D = length(c.xyz);
  vec3 toEye = -c.xyz / max(D, 1e-4);
  float front = min(r, D * 0.5);
  float cover = (D - front) * r / sqrt(max(D * D - r * r, r * r * 0.25)) * 1.2;
  vView = c.xyz + toEye * front + vec3(position.xy * cover, 0.0);
  vCentre = c.xyz;
  vR = r;
  vLook = aLook;
  gl_Position = projectionMatrix * vec4(vView, 1.0);
}
`;

const FRAG = /* glsl */ `
#include <common>
#include <lights_pars_begin>
uniform float uTime;
varying vec3 vView;
varying vec3 vCentre;
varying float vR;
varying vec4 vLook;

float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float noise3(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash13(i), hash13(i + vec3(1, 0, 0)), f.x), mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), f.x), mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float billow(vec3 p) {
  float a = 0.5, s = 0.0, w = 0.0;
  for (int i = 0; i < OCTAVES; i++) {
    s += a * noise3(p);
    w += a;
    p = p * 2.03 + vec3(1.7, 9.2, 3.1);
    a *= 0.5;
  }
  return s / w;
}
// the depth of smoke from x (in the ball's own units) to its edge along l
float toEdge(vec3 x, vec3 l) {
  float b = dot(x, l);
  float c = dot(x, x) - 1.0;
  return max(0.0, -b + sqrt(max(0.0, b * b - c)));
}
float phaseHG(float c, float g) {
  float d = 1.0 + g * g - 2.0 * g * c;
  return (1.0 - g * g) / (4.0 * PI * d * sqrt(d));
}
// a black body's colour, about 900 K (deep red) to 2000 K (white-orange), k 0 … 1
vec3 body(float k) {
  return mix(vec3(1.0, 0.16, 0.02), mix(vec3(1.0, 0.45, 0.08), vec3(1.0, 0.78, 0.45), clamp(k * 2.0 - 1.0, 0.0, 1.0)), clamp(k * 2.0, 0.0, 1.0));
}

void main() {
  vec3 d = normalize(vView);
  float b = dot(d, vCentre);
  vec3 off = (d * b - vCentre) / vR; // the ray's nearest point to the centre, in the ball's units
  float p2 = dot(off, off);
  float density = vLook.x;
  float dark = vLook.y;
  float heat = vLook.z;
  float seed = vLook.w;
  // the billows: a noise riding with the puff, slowly turning over
  vec3 q = off * 2.4 + vec3(seed * 37.0, seed * 11.0 - uTime * 0.07, seed * 23.0);
  float n = smoothstep(0.2, 0.8, billow(q));
  float edge = p2 * (1.0 + 0.9 * (1.0 - n)); // (eroded by the billows, never past the ball)
  if (edge >= 1.0) discard;
  float L = sqrt(1.0 - edge);
  float tau = density * 5.0 * (4.0 / 3.0) * L * L * L * (0.35 + 1.3 * n);
  float alpha = 1.0 - exp(-tau);
  // the camera inside a ball, or just at it: it thins out rather than filling the view
  float dist = length(vCentre);
  alpha *= smoothstep(vR * 0.8, vR * 2.0, dist);
  if (alpha < 0.003) discard;

  vec3 albedo = mix(vec3(0.5, 0.49, 0.47), vec3(0.07, 0.065, 0.06), dark);
  vec3 at = d * b; // where the light is reckoned, in the view's space
  vec3 lit = vec3(0.0);
  float self = density * 6.0 * (0.4 + 1.0 * n);
#if NUM_DIR_LIGHTS > 0
  #pragma unroll_loop_start
  for (int i = 0; i < NUM_DIR_LIGHTS; i++) { {
    vec3 l = directionalLights[ i ].direction;
    float t = exp(-self * toEdge(off, l));
    float ph = mix(0.25 / PI, phaseHG(dot(l, d), 0.55), 0.7) * 4.0;
    lit += directionalLights[ i ].color * t * ph;
  } }
  #pragma unroll_loop_end
#endif
#if NUM_POINT_LIGHTS > 0
  #pragma unroll_loop_start
  for (int i = 0; i < NUM_POINT_LIGHTS; i++) { {
    vec3 lv = pointLights[ i ].position - at;
    float ld = length(lv);
    vec3 l = lv / max(ld, 1e-4);
    float att = getDistanceAttenuation(ld, pointLights[ i ].distance, pointLights[ i ].decay);
    float t = exp(-self * toEdge(off, l));
    float ph = mix(0.25 / PI, phaseHG(dot(l, d), 0.4), 0.6) * 4.0;
    lit += pointLights[ i ].color * att * t * ph;
  } }
  #pragma unroll_loop_end
#endif
  // the sky's light in its shade, less in the thick of it
  vec3 sky = ambientLightColor;
#if defined( USE_LIGHT_PROBES )
  sky += 0.5 * (getLightProbeIrradiance(lightProbe, -d) + getLightProbeIrradiance(lightProbe, d));
#endif
  lit += sky * RECIPROCAL_PI * (1.0 - 0.45 * clamp(tau * 0.5, 0.0, 1.0));
  vec3 colour = albedo * lit;
  // fire: hottest in the thick of it, over the bloom's line while it is hot
  colour += body(heat) * (heat * heat) * 14.0 * L * L * (0.6 + 0.8 * n);
  gl_FragColor = vec4(colour, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function createHurtSmoke(parent, { level = 'high' } = {}) {
  const cost = costOf(level);
  const N = cost.puffs;
  // the puffs, as rows: where, how fast, how old, how long, how big, how thick, how dark, how hot, seed
  const pos = new Float64Array(N * 3); // (doubles: the map's places are far out, a float's step there is wider than a puff)
  const vel = new Float32Array(N * 3);
  const age = new Float32Array(N);
  const life = new Float32Array(N).fill(-1);
  const r0 = new Float32Array(N);
  const dens = new Float32Array(N);
  const dark = new Float32Array(N);
  const fire = new Float32Array(N);
  const seed = new Float32Array(N);
  const ship = new Float32Array(N * 3); // the ship's velocity it left with (what falls away, PUFF.drag)
  let cursor = 0;

  const geo = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(2, 2);
  geo.index = quad.index;
  geo.setAttribute('position', quad.getAttribute('position'));
  const puffAttr = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const lookAttr = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aPuff', puffAttr);
  geo.setAttribute('aLook', lookAttr);
  geo.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({
    name: 'hurt-smoke',
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.lights, { uTime: { value: 0 } }]),
    defines: { OCTAVES: cost.octaves },
    vertexShader: VERT,
    fragmentShader: FRAG,
    lights: true,
    transparent: true,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'hurt-smoke';
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  mesh.visible = false;
  parent.add(mesh);

  const ships = new Map(); // key → { last: { site → [x, y, z] }, owed: { site → puffs } }
  const v = new THREE.Vector3();
  const w = new THREE.Vector3();
  const a = new THREE.Vector3();
  const o = new THREE.Vector3();
  const eye = new THREE.Vector3();
  const back = new THREE.Matrix4();
  const sitesOf = (hurt, sites) => {
    if (!hurt.hull) return SYSTEMS;
    return sites?.hull ? ['hull'] : ['engines'];
  };

  const spawn = (x, y, z, vx, vy, vz, ox, oy, oz, s, size, rand) => {
    const i = cursor;
    cursor = (cursor + 1) % N;
    pos[i * 3] = x;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = z;
    // thrown out of the hull, a little each way, with some of the ship's velocity
    const out = size * (0.25 + 0.35 * rand());
    vel[i * 3] = ox * out + (rand() - 0.5) * size * 0.2;
    vel[i * 3 + 1] = oy * out + (rand() - 0.5) * size * 0.2;
    vel[i * 3 + 2] = oz * out + (rand() - 0.5) * size * 0.2;
    ship[i * 3] = vx;
    ship[i * 3 + 1] = vy;
    ship[i * 3 + 2] = vz;
    age[i] = 0;
    life[i] = s.life * (0.8 + 0.4 * rand());
    r0[i] = s.size * size * cost.bigger * (0.75 + 0.5 * rand());
    dens[i] = s.density;
    dark[i] = s.dark;
    fire[i] = s.fire > 0 && rand() < 0.35 + 0.65 * s.fire ? s.fire : 0;
    seed[i] = rand();
  };

  let live = 0;
  const order = new Int32Array(N);
  const depth = new Float32Array(N);

  return {
    mesh,
    get count() {
      return live;
    },
    feed(key, group, size, hurt, dt, { seed: shipSeed = 0, sites = null, rand = Math.random } = {}) {
      if (!group || !hurt || !(dt > 0)) return;
      let s = ships.get(key);
      if (!s) ships.set(key, (s = { last: {}, owed: {} }));
      parent.updateWorldMatrix(true, false);
      group.updateWorldMatrix(true, false);
      // the ship's length in parent's units: what a puff's size is a share of
      parent.worldToLocal(group.localToWorld(a.set(0, 0, size.z / 2)));
      parent.worldToLocal(group.localToWorld(o.set(0, 0, -size.z / 2)));
      const length = a.distanceTo(o);
      if (!(length > 0)) return;
      const side = shipSeed % 2 ? -1 : 1;
      for (const sys of sitesOf(hurt, sites)) {
        const sm = smokeOf(sys === 'hull' ? hurt.engines : hurt[sys]);
        const place = sites?.[sys] ?? SITES[sys] ?? SITES.engines;
        const way = OUT[sys] ?? place;
        const mirror = sys === 'wings' && !sites?.wings ? side : 1;
        parent.worldToLocal(group.localToWorld(a.set((place[0] * mirror * size.x) / 2, (place[1] * size.y) / 2, (place[2] * size.z) / 2)));
        const prev = s.last[sys];
        s.last[sys] = [a.x, a.y, a.z];
        if (!sm || !prev) {
          s.owed[sys] = 0;
          continue;
        }
        // the ship's velocity there, from where that place was last frame
        v.set(a.x - prev[0], a.y - prev[1], a.z - prev[2]).divideScalar(dt);
        // the way out of the hull, in parent's space
        group.localToWorld(w.set(way[0] * mirror, way[1], way[2])).sub(group.localToWorld(o.set(0, 0, 0)));
        w.transformDirection(back.copy(parent.matrixWorld).invert()).normalize();
        const owed = (s.owed[sys] ?? 0) + sm.rate * cost.rate * dt;
        const n = Math.floor(owed);
        s.owed[sys] = owed - n;
        for (let k = 0; k < n; k++) {
          // laid along the way it went since the last frame
          const f = (k + rand()) / n;
          spawn(prev[0] + (a.x - prev[0]) * f, prev[1] + (a.y - prev[1]) * f, prev[2] + (a.z - prev[2]) * f, v.x, v.y, v.z, w.x, w.y, w.z, sm, length, rand);
        }
      }
    },
    forget(key) {
      ships.delete(key);
    },
    step(dt, camera) {
      mat.uniforms.uTime.value += dt;
      live = 0;
      if (camera) parent.worldToLocal(camera.getWorldPosition(eye));
      for (let i = 0; i < N; i++) {
        if (life[i] < 0) continue;
        age[i] += dt;
        if (age[i] >= life[i]) {
          life[i] = -1;
          continue;
        }
        const keep = carried(age[i]);
        for (let c = 0; c < 3; c++) pos[i * 3 + c] += (vel[i * 3 + c] + ship[i * 3 + c] * keep) * dt;
        // its own throw slows too
        const slow = Math.exp(-dt * 1.2);
        for (let c = 0; c < 3; c++) vel[i * 3 + c] *= slow;
        order[live] = i;
        const dx = pos[i * 3] - eye.x;
        const dy = pos[i * 3 + 1] - eye.y;
        const dz = pos[i * 3 + 2] - eye.z;
        depth[i] = dx * dx + dy * dy + dz * dz;
        live++;
      }
      mesh.visible = live > 0;
      // drawn about an anchor at the eye (or the first puff), so the GPU's floats hold only what is near it
      if (!camera && live) eye.set(pos[order[0] * 3], pos[order[0] * 3 + 1], pos[order[0] * 3 + 2]);
      mesh.position.copy(eye);
      geo.instanceCount = live;
      if (!live) return false;
      // far to near, so the near puffs lie over the far
      const sorted = Array.from(order.subarray(0, live)).sort((p, q) => depth[q] - depth[p]);
      const P = puffAttr.array;
      const L = lookAttr.array;
      for (let j = 0; j < live; j++) {
        const i = sorted[j];
        const t = age[i] / life[i];
        P[j * 4] = pos[i * 3] - eye.x;
        P[j * 4 + 1] = pos[i * 3 + 1] - eye.y;
        P[j * 4 + 2] = pos[i * 3 + 2] - eye.z;
        P[j * 4 + 3] = r0[i] * grow(t);
        L[j * 4] = dens[i] * thin(t, age[i]);
        // a burning puff is lighter while it burns (the fire is its colour), sooty after
        L[j * 4 + 1] = dark[i];
        L[j * 4 + 2] = heatAt(age[i], fire[i]);
        L[j * 4 + 3] = seed[i];
      }
      puffAttr.needsUpdate = true;
      lookAttr.needsUpdate = true;
      return true;
    },
    clear() {
      life.fill(-1);
      ships.clear();
      live = 0;
      geo.instanceCount = 0;
      mesh.visible = false;
    },
    dispose() {
      mesh.removeFromParent();
      geo.dispose();
      quad.dispose();
      mat.dispose();
    },
  };
}
