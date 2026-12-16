// What a bolt meeting a ship looks like, drawn, and the light bolts throw.
//
// A hit is light first: a flash of real light just off the plating where the
// bolt met it, handed to the scene's pool of point lights (lib/three/light/
// lightPool.js, through `glows`), so the plating round the hit, its edges and
// whatever else is near light up in the bolt's colour and go dark again in a
// fifth of a second (./hitLook.js's flashAt); a shield's flare, while shields
// hold, wider and softer. Then sparks: each a white-hot streak the length of
// its last 1/24 s of flight, thrown out round the plating's normal, slowing
// and cooling through orange to a dull red (./hitLook.js's sparkHeat), drawn
// as thin quads along the way they fly, hot at the head and faint at the
// tail, added over the scene and over the bloom's line while they are hot.
// The scorch is the caller's (lib/three/fx/hullScars.js on the ship struck).
//
// Bolts: every bolt in flight is a light the pool may take (./hitLook.js's
// BOLT): `glows` hands it the ones nearest the eye (HIT_COST's `bolts`) with
// the flashes, and the pool keeps what weighs most on screen, so a bolt
// passing a hull lights it.
//
// createHitFx(parent, { level, bolts }) → {
//   strike({ point, normal, size, colour, shield }): a bolt met a ship `size`
//     across at `point`, its plating facing `normal` (parent's space);
//     colour: the bolt's ([r, g, b] or a THREE.Color, any brightness);
//     shield: it met the ship's shields, not its plating (a flare, no sparks)
//   glows(into) → into, filled with the pool's candidates ({ at, colour, strength, reach })
//   update(dt, camera) → busy
//   clear(), dispose(), count (sparks alive), mesh }
//   bolts() → the bolts in flight: an iterable of { at: { x, y, z }, colour }
// Points are in `parent`'s space; the sparks are drawn about an anchor at the eye.

import * as THREE from 'three';
import { BOLT, FLASH, SPARK, flashLight, hitCostOf, sparkHeat } from './hitLook';

const VERT = /* glsl */ `
attribute vec3 aHead;
attribute vec3 aTail;
attribute vec4 aHeat; // colour (HDR), width
varying vec2 vAt;
varying vec3 vHeat;
void main() {
  vec4 h = modelViewMatrix * vec4(aHead, 1.0);
  vec4 t = modelViewMatrix * vec4(aTail, 1.0);
  vec3 along = h.xyz - t.xyz;
  vec3 mid = mix(t.xyz, h.xyz, 0.5);
  vec3 side = cross(along, mid);
  float s = length(side);
  side = s > 1e-9 ? side / s : vec3(1.0, 0.0, 0.0);
  // (never thinner than about a pixel at its distance: a spark far off is a point of light, not nothing)
  float w = max(aHeat.w, -mid.z * 0.0012);
  vec3 p = mix(t.xyz, h.xyz, position.x) + side * position.y * w;
  // (a little past its head, round, so a slow spark is a dot and not a line's end)
  p += normalize(along + vec3(1e-6)) * w * (position.x - 0.5) * 2.0;
  vAt = position.xy;
  vHeat = aHeat.rgb;
  gl_Position = projectionMatrix * vec4(p, 1.0);
}
`;

const FRAG = /* glsl */ `
varying vec2 vAt;
varying vec3 vHeat;
void main() {
  float across = 1.0 - vAt.y * vAt.y;
  float head = mix(0.2, 1.0, vAt.x * vAt.x);
  float k = across * across * head;
  if (k < 0.002) discard;
  gl_FragColor = vec4(vHeat * k, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const HOT = [1, 0.62, 0.32]; // a hull hit's spark and flash where no colour is given: the metal's own fire
// (a colour as the guns' looks give it is a CSS string, '#ff4a3d': read through a THREE.Color, never as .r of a
// string, whose NaN went into the pool's light and blackened every lit hull from the first shot on)
const parsed = new THREE.Color();
const unitColour = (c, out) => {
  if (!c) return out.splice(0, 3, ...HOT), out;
  const [r, g, b] = Array.isArray(c) ? c : typeof c === 'object' ? [c.r, c.g, c.b] : (parsed.set(c), [parsed.r, parsed.g, parsed.b]);
  if (![r, g, b].every(Number.isFinite)) return out.splice(0, 3, ...HOT), out;
  const m = Math.max(r, g, b, 1e-6);
  out[0] = r / m;
  out[1] = g / m;
  out[2] = b / m;
  return out;
};

export function createHitFx(parent, { level = 'high', bolts = () => [] } = {}) {
  const cost = hitCostOf(level);
  const N = cost.most;
  const pos = new Float64Array(N * 3);
  const vel = new Float64Array(N * 3);
  const age = new Float32Array(N);
  const life = new Float32Array(N).fill(-1);
  const width = new Float32Array(N);
  let cursor = 0;
  let live = 0;

  const geo = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(1, 2, 1, 1);
  quad.translate(0.5, 0, 0); // (x 0 at the tail, 1 at the head; y −1 … 1 across)
  geo.index = quad.index;
  geo.setAttribute('position', quad.getAttribute('position'));
  const headAttr = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const tailAttr = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const heatAttr = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aHead', headAttr);
  geo.setAttribute('aTail', tailAttr);
  geo.setAttribute('aHeat', heatAttr);
  geo.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({ name: 'hit-sparks', vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'hit-sparks';
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  mesh.visible = false;
  parent.add(mesh);

  const flashes = []; // { at, colour, size, age, shield }
  const eye = new THREE.Vector3();
  const heat = [0, 0, 0];
  const n = new THREE.Vector3();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const boltLights = [];
  const near = [];

  return {
    mesh,
    get count() {
      return live;
    },
    strike({ point, normal, size = 0.3, colour = null, shield = false, rand = Math.random }) {
      if (!point || !(size > 0)) return;
      n.set(normal?.x ?? 0, normal?.y ?? 1, normal?.z ?? 0);
      if (n.lengthSq() < 1e-12) n.set(0, 1, 0);
      n.normalize();
      // the flash: off the plating, so it lights the plating round it
      const lift = FLASH.lift * size * (shield ? 1.6 : 1);
      if (flashes.length >= 8) flashes.shift();
      flashes.push({ at: { x: point.x + n.x * lift, y: point.y + n.y * lift, z: point.z + n.z * lift }, colour: unitColour(shield ? colour ?? [0.55, 0.8, 1] : colour, [0, 0, 0]), size, age: 0, shield });
      if (shield) return;
      // sparks, round the normal, most of them close to it
      a.set(Math.abs(n.x) < 0.9 ? 1 : 0, Math.abs(n.x) < 0.9 ? 0 : 1, 0).cross(n).normalize();
      b.crossVectors(n, a);
      for (let k = 0; k < cost.sparks; k++) {
        const i = cursor;
        cursor = (cursor + 1) % N;
        const spread = Math.sqrt(rand()) * 1.1;
        const turn = rand() * Math.PI * 2;
        const sp = size * (SPARK.speed[0] + (SPARK.speed[1] - SPARK.speed[0]) * rand());
        const dx = n.x + (a.x * Math.cos(turn) + b.x * Math.sin(turn)) * spread;
        const dy = n.y + (a.y * Math.cos(turn) + b.y * Math.sin(turn)) * spread;
        const dz = n.z + (a.z * Math.cos(turn) + b.z * Math.sin(turn)) * spread;
        const l = Math.hypot(dx, dy, dz) || 1;
        vel[i * 3] = (dx / l) * sp;
        vel[i * 3 + 1] = (dy / l) * sp;
        vel[i * 3 + 2] = (dz / l) * sp;
        pos[i * 3] = point.x;
        pos[i * 3 + 1] = point.y;
        pos[i * 3 + 2] = point.z;
        age[i] = 0;
        life[i] = SPARK.life[0] + (SPARK.life[1] - SPARK.life[0]) * rand();
        width[i] = size * (0.006 + 0.006 * rand());
      }
    },
    glows(into = []) {
      for (const f of flashes) {
        const l = flashLight(f.size, f.age, f.shield);
        if (l) into.push({ at: f.at, colour: f.colour, strength: l.strength, reach: l.reach });
      }
      // the bolts nearest the eye
      near.length = 0;
      for (const bolt of bolts()) {
        const at = bolt?.at;
        if (!at) continue;
        const d = (at.x - eye.x) ** 2 + (at.y - eye.y) ** 2 + (at.z - eye.z) ** 2;
        if (near.length < cost.bolts) near.push({ bolt, d });
        else {
          let far = 0;
          for (let j = 1; j < near.length; j++) if (near[j].d > near[far].d) far = j;
          if (d < near[far].d) near[far] = { bolt, d };
        }
      }
      near.forEach(({ bolt }, j) => {
        const c = (boltLights[j] ??= { at: { x: 0, y: 0, z: 0 }, colour: [0, 0, 0], strength: BOLT.strength, reach: BOLT.reach });
        c.at.x = bolt.at.x;
        c.at.y = bolt.at.y;
        c.at.z = bolt.at.z;
        unitColour(bolt.colour, c.colour);
        into.push(c);
      });
      return into;
    },
    update(dt, camera) {
      if (camera) parent.worldToLocal(camera.getWorldPosition(eye));
      for (const f of flashes) f.age += dt;
      while (flashes.length && flashes[0].age >= FLASH.life) flashes.shift();
      live = 0;
      const H = headAttr.array;
      const T = tailAttr.array;
      const C = heatAttr.array;
      const slow = Math.exp(-SPARK.drag * dt);
      for (let i = 0; i < N; i++) {
        if (life[i] < 0) continue;
        age[i] += dt;
        if (age[i] >= life[i]) {
          life[i] = -1;
          continue;
        }
        for (let c = 0; c < 3; c++) {
          vel[i * 3 + c] *= slow;
          pos[i * 3 + c] += vel[i * 3 + c] * dt;
        }
        const j = live++;
        // its trail: where it was SPARK.length ago at the speed it has now
        for (let c = 0; c < 3; c++) {
          const e = c === 0 ? eye.x : c === 1 ? eye.y : eye.z;
          H[j * 3 + c] = pos[i * 3 + c] - e;
          T[j * 3 + c] = pos[i * 3 + c] - vel[i * 3 + c] * SPARK.length - e;
        }
        sparkHeat(age[i] / life[i], heat);
        C[j * 4] = heat[0];
        C[j * 4 + 1] = heat[1];
        C[j * 4 + 2] = heat[2];
        C[j * 4 + 3] = width[i];
      }
      mesh.position.copy(eye);
      mesh.visible = live > 0;
      geo.instanceCount = live;
      if (live) {
        headAttr.needsUpdate = true;
        tailAttr.needsUpdate = true;
        heatAttr.needsUpdate = true;
      }
      return live > 0 || flashes.length > 0;
    },
    clear() {
      life.fill(-1);
      flashes.length = 0;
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
