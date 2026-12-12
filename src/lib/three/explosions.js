// What burns: a ship shot down goes up in a fireball that swells to 2.2
// times its size across, cools from
// white through orange to smoke and is gone in 1.4 s, with sparks of it
// flung out and, for anything bigger than a fighter, a ring of
// light running out. Pooled: a few blasts made once and reused, so a fight
// costs a fireball draw a blast and one draw each for all the sparks and all
// the rings while they play, and nothing after. On a weak device or when the
// pace has stepped down (`pop`), nothing bursts (the scene's own pop does).
//
// The fireball is drawn as a ball, not a disc: each pixel of its quad is a
// point on the sphere facing the eye, and the billows are five octaves of
// noise wrapped round it and churning outwards, cut to a hard edge that eats
// in from the rim as it burns out, so it breaks up into tufts of smoke
// rather than fading as one soft circle. Its fire is drawn hotter than white
// (`glow`: the scene's bloom makes the light round it, nothing is drawn
// blurred to fake one), with a flash and a lens streak in its first tenth of
// a second. The sparks are streaks along the way they fly, as long as they
// are fast.
//
// explosionPlan(size, tint, t) → { fire: { radius, colour: [r, g, b], hot: [r, g, b], alpha, glow, erode },
//   shards, ring }: what a blast `size` across (map units) looks like `t`
//   seconds in; `tint` ([r, g, b] or null) colours its fire a little. Pure.
// createExplosions({ parent, small, pool }) → { burst(at, size, tint),
//   update(dt), setMode('full' | 'pop'), active, glows(into), dispose }:
//   `glows` is what each live blast lights round it ({ at, size, colour,
//   strength }: its fire's colour and how far past white it burns, fading
//   as it turns to smoke), for a light of its own (lib/three/light/lightPool.js)

import * as THREE from 'three';
import { NOISE } from './noiseGlsl';

const LIFE = 1.4; // seconds
const SWELL = 0.4; // to its full size
const SHARDS = 24; // a blast's
const STREAK = 0.14; // a spark's length: this many seconds of its flight
const SPARK_HOT = [7, 4.2, 1.6]; // (in whites: over the bloom's line, so each has its own glow)
const SPARK_COLD = [0.9, 0.16, 0.04];
const AHEAD = new THREE.Vector3(0, 0, 1);
const WHITE = [1, 0.97, 0.9];
const ORANGE = [1, 0.48, 0.12];
const SMOKE = [0.2, 0.18, 0.17];
const GLOW = 4; // its fire at its hottest, in whites: well over the bloom's line (universe/look.js: 1.7)
const PAD = 1.7; // the quad over the fireball's own radius: room for its lumps, its flash and its streak

const mix3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function explosionPlan(size, tint = null, t = 0) {
  // swells fast and keeps a little growth as it burns out
  const swell = 1 - (1 - Math.min(1, t / SWELL)) ** 3;
  // (2.2 times its size across: a fighter's is a few of your ships wide)
  const radius = 1.1 * size * swell * (1 + 0.15 * smooth(SWELL, LIFE, t));
  // white, to orange (a third of the way to its tint) by 0.45 s, to smoke by 1.4 s
  const hot = tint ? mix3(ORANGE, tint, 0.35) : ORANGE;
  const colour = t < 0.45 ? mix3(WHITE, hot, smooth(0.05, 0.45, t)) : mix3(hot, SMOKE, smooth(0.45, LIFE, t));
  const alpha = t >= LIFE ? 0 : 1 - smooth(0.6, LIFE, t);
  // how far past white its fire is drawn (the bloom's to spread), gone as it
  // turns to smoke; and how far the smoke has been eaten away, rim first
  const glow = GLOW * (1 - smooth(0.05, 1.0, t));
  const erode = smooth(0.2, LIFE, t);
  return { fire: { radius, colour, hot, alpha, glow, erode }, shards: size < 0.1 ? 0 : SHARDS, ring: size > 0.3 };
}

// the fireball: a quad facing the camera, drawn as the ball's near side
const FIRE_VERT = /* glsl */ `
uniform float uRadius;
varying vec2 vUv;
void main() {
  vUv = position.xy;
  vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  mv.xy += position.xy * uRadius;
  gl_Position = projectionMatrix * mv;
}`;
const FIRE_FRAG = /* glsl */ `
uniform vec3 uColour;
uniform vec3 uHot;
uniform float uAlpha;
uniform float uAge;
uniform float uGlow;
uniform float uErode;
${NOISE}
varying vec2 vUv;
void main() {
  vec2 p = vUv * PAD; // (the fireball's own radius is 1)
  float d = length(p);
  if (d > PAD) discard;
  // the point of the ball this pixel sees: the noise wraps it, so the
  // billows foreshorten toward the limb as a ball's do
  float z = sqrt(max(0.0, 1.0 - min(d * d, 1.0)));
  vec3 ball = vec3(p, z);
  // churning outwards from the middle as it ages
  vec3 q = ball * (2.1 - 0.5 * uAge) + vec3(0.0, 0.0, uAge * 2.2);
  float warp = fbm(q * 0.8 + 3.1, 2.0);
  float big = fbm(q + warp * 0.7, 3.0);
  float fine = fbm(q * 3.4 + warp * 1.6 + 11.0, float(OCT));
  // its body: a lumpy ball, eaten away from the rim and through its thin
  // places as it burns out, cut hard
  float body = 1.0 - d + big * 0.7 + fine * 0.25;
  float cut = uErode * (0.5 + 0.8 * d) - (fine * 0.7 + big * 0.3) * uErode;
  float dens = body - cut;
  // (hard while it burns, wispier as it thins to smoke)
  float a = smoothstep(0.0, mix(0.06, 0.26, uErode), dens) * uAlpha;
  // how hot this bit is: the thick middle and the creases between billows,
  // cooler toward the rim and as the whole of it cools
  float heatNow = clamp(uGlow / GLOW, 0.0, 1.0);
  float temp = clamp(heatNow * (1.1 - d * 0.6) + fine * 1.5 + big * 0.5 - (1.0 - heatNow) * 0.5, 0.0, 1.0);
  // soot, dull red, orange (the plan's colour, so a tint shows), yellow, white
  vec3 fire = mix(vec3(0.45, 0.05, 0.01), uHot, smoothstep(0.2, 0.5, temp));
  fire = mix(fire, vec3(1.0, 0.82, 0.42), smoothstep(0.5, 0.8, temp));
  fire = mix(fire, vec3(1.0, 0.97, 0.9), smoothstep(0.8, 1.0, temp));
  fire *= 1.0 + uGlow * temp * temp * temp;
  // the smoke its cool billows are, lit by the ball's own shape and darker in its folds
  vec3 smoke = mix(uHot * vec3(0.6, 0.45, 0.4), mix(uColour, vec3(0.2, 0.18, 0.17), 0.6), 1.0 - heatNow * heatNow) * (0.16 + 0.1 * z + 0.25 * (0.5 + 0.5 * big) + 0.5 * (0.5 + 0.5 * fine));
  float burning = smoothstep(0.12, 0.45, temp);
  vec3 col = mix(smoke, fire, burning);
  // the flash as it goes: a white heart and a streak across the lens
  float flash = (1.0 - smoothstep(0.0, 0.12, uAge));
  flash *= flash;
  float heart = exp(-d * d * 7.0) * 6.0;
  float streak = exp(-abs(p.y) * 60.0) * exp(-abs(p.x) * 1.7) * 6.0;
  vec3 light = (heart + streak) * flash * mix(vec3(1.0), uHot, 0.3);
  // (fire lights more than it hides: what's behind shows through its glow)
  gl_FragColor = vec4(col * a + light, a * mix(0.96, 0.78, burning * heatNow));
}`;

// the rings: a thin ring of light running out in a plane of the blast's own
// (a circle square to the eye every time is a drawing of a shockwave), hot
// at its front edge with a faint wake inside it
const RING_VERT = /* glsl */ `
attribute float aAge;
varying vec2 vUv;
varying float vAge;
varying vec3 vColour;
void main() {
  vUv = position.xy;
  vAge = aAge;
  vColour = instanceColor;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position.xy, 0.0, 1.0);
}`;
const RING_FRAG = /* glsl */ `
varying vec2 vUv;
varying float vAge;
varying vec3 vColour;
void main() {
  float d = length(vUv);
  if (d > 1.0) discard;
  float edge = smoothstep(0.955, 0.982, d) * (1.0 - smoothstep(0.982, 1.0, d));
  float wake = smoothstep(0.35, 0.98, d) * (1.0 - smoothstep(0.98, 1.0, d)) * 0.16;
  // (not till it's out past the fireball: a circle drawn round the ball is a drawing of one)
  float fade = (1.0 - vAge) * (1.0 - vAge) * smoothstep(0.1, 0.3, vAge);
  float a = (edge * 1.8 + wake) * fade;
  gl_FragColor = vec4(vColour * a, 0.0);
}`;

export function createExplosions({ parent, small = false, pool = 6 } = {}) {
  const n = small ? Math.max(2, Math.floor(pool / 2)) : pool;
  const quad = new THREE.PlaneGeometry(2, 2);
  const blasts = Array.from({ length: n }, (_, i) => {
    const u = { uRadius: { value: 0 }, uColour: { value: new THREE.Color() }, uHot: { value: new THREE.Color() }, uAlpha: { value: 0 }, uAge: { value: 0 }, uGlow: { value: 0 }, uErode: { value: 0 }, uSeed: { value: new THREE.Vector3(i * 13 + 5, i * 7 + 2, i * 3 + 11) } };
    // (the billows' finest octaves are left off on a small screen, where they'd be under a pixel)
    const mat = new THREE.ShaderMaterial({ vertexShader: FIRE_VERT, fragmentShader: FIRE_FRAG, uniforms: u, defines: { PAD: PAD.toFixed(2), GLOW: GLOW.toFixed(1), OCT: small ? 3 : 5 }, transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.NormalBlending, toneMapped: false });
    const mesh = new THREE.Mesh(quad, mat);
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = 6;
    mesh.name = 'blast';
    parent?.add(mesh);
    return { mesh, u, live: false, t: 0, size: 0, tint: null, at: new THREE.Vector3(), tilt: new THREE.Quaternion(), flung: [] };
  });
  // every blast's sparks, one draw: hot bits of hull flung out, each a streak
  // along its own way (a four-sided needle, its long axis z) that shortens as it slows
  // faceted: a spark, a needle of four faces drawn unlit
  const shardGeo = new THREE.OctahedronGeometry(1, 0);
  const shardMat = new THREE.MeshBasicMaterial({ toneMapped: false });
  const shards = new THREE.InstancedMesh(shardGeo, shardMat, SHARDS * n);
  shards.count = 0;
  shards.frustumCulled = false;
  shards.visible = false;
  shards.name = 'blast-shards';
  shards.setColorAt(0, new THREE.Color());
  parent?.add(shards);
  // and every ring, one draw
  const ringGeo = new THREE.PlaneGeometry(2, 2);
  const age = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
  ringGeo.setAttribute('aAge', age);
  const ringMat = new THREE.ShaderMaterial({ vertexShader: RING_VERT, fragmentShader: RING_FRAG, transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
  const rings = new THREE.InstancedMesh(ringGeo, ringMat, n);
  rings.count = 0;
  rings.frustumCulled = false;
  rings.visible = false;
  rings.name = 'blast-rings';
  rings.setColorAt(0, new THREE.Color());
  parent?.add(rings);

  let mode = 'full';
  let next = 0;
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const c = new THREE.Color();
  let rand = 0x9e3779b9;
  const r = () => {
    rand = (rand * 1664525 + 1013904223) >>> 0;
    return rand / 4294967296;
  };

  return {
    // `at` in the parent's space; `size` across, map units; `tint` [r, g, b] or null
    burst(at, size, tint = null) {
      if (mode === 'pop' || !(size > 0)) return;
      const b = blasts[next];
      next = (next + 1) % n;
      Object.assign(b, { live: true, t: 0, size, tint });
      // (its ring's plane, drawn now: leaning any way)
      b.tilt.setFromUnitVectors(AHEAD, p.set(r() - 0.5, r() - 0.5, 0.35 + r() * 0.65).normalize());
      b.at.copy(at);
      b.mesh.position.copy(at);
      // the shards' ways out, spins and sizes, drawn now
      const count = explosionPlan(size, tint, 0).shards;
      b.flung = Array.from({ length: count }, () => {
        const z = r() * 2 - 1;
        const a = r() * Math.PI * 2;
        const k = Math.sqrt(1 - z * z);
        const v = size * (1.4 + r() * 2.2);
        const dir = new THREE.Vector3(Math.cos(a) * k, z, Math.sin(a) * k);
        // (which way it points, worked out once: a spark flies straight)
        return { v: [dir.x * v, dir.y * v, dir.z * v], q: new THREE.Quaternion().setFromUnitVectors(AHEAD, dir), speed: v, s: size * (0.012 + r() * 0.014), heat: 0.6 + r() * 0.8 };
      });
    },
    setMode(m) {
      mode = m === 'pop' ? 'pop' : 'full';
      if (mode === 'pop') for (const b of blasts) b.live = false;
    },
    get active() {
      return blasts.filter((b) => b.live).length;
    },
    glows(into = []) {
      into.length = 0;
      for (const b of blasts) {
        if (!b.live) continue;
        const { fire } = explosionPlan(b.size, b.tint, b.t);
        into.push({ at: b.at, size: b.size, colour: fire.colour, strength: fire.glow * fire.alpha });
      }
      return into;
    },
    update(dt) {
      let ns = 0;
      let nr = 0;
      for (const b of blasts) {
        if (b.live) b.t += dt;
        if (b.live && b.t >= LIFE) b.live = false;
        b.mesh.visible = b.live;
        if (!b.live) continue;
        const plan = explosionPlan(b.size, b.tint, b.t);
        b.u.uRadius.value = plan.fire.radius * PAD;
        b.u.uColour.value.setRGB(...plan.fire.colour);
        b.u.uHot.value.setRGB(...plan.fire.hot);
        b.u.uAlpha.value = plan.fire.alpha;
        b.u.uAge.value = b.t / LIFE;
        b.u.uGlow.value = plan.fire.glow;
        b.u.uErode.value = plan.fire.erode;
        // the sparks: out and slowing, each as long as it's fast, cooling
        // from past white to a dull red and thinning to nothing
        const k = b.t / LIFE;
        const out = (1 - Math.exp(-b.t * 2.2)) / 2.2;
        const slow = Math.exp(-b.t * 2.2);
        const cool = smooth(0, 0.75, k);
        const thin = 1 - smooth(0.45, 1, k);
        for (const f of b.flung) {
          p.set(b.at.x + f.v[0] * out, b.at.y + f.v[1] * out, b.at.z + f.v[2] * out);
          s.set(f.s * thin, f.s * thin, Math.max(f.s, f.speed * slow * STREAK) * thin);
          shards.setMatrixAt(ns, m4.compose(p, f.q, s));
          shards.setColorAt(ns, c.setRGB(...mix3(SPARK_HOT, SPARK_COLD, cool)).multiplyScalar(f.heat));
          ns++;
        }
        if (plan.ring) {
          const rr = b.size * 3.5 * (1 - (1 - Math.min(1, b.t / 0.9)) ** 2);
          q.copy(b.tilt);
          rings.setMatrixAt(nr, m4.compose(b.at, q, s.setScalar(Math.max(1e-4, rr))));
          rings.setColorAt(nr, c.setRGB(...mix3([1, 0.85, 0.6], b.tint ?? [1, 0.6, 0.3], 0.4)));
          age.array[nr] = Math.min(1, b.t / 0.9);
          nr++;
        }
      }
      shards.count = ns;
      shards.visible = ns > 0;
      shards.instanceMatrix.needsUpdate = true;
      if (shards.instanceColor) shards.instanceColor.needsUpdate = true;
      rings.count = nr;
      rings.visible = nr > 0;
      rings.instanceMatrix.needsUpdate = true;
      if (rings.instanceColor) rings.instanceColor.needsUpdate = true;
      age.needsUpdate = true;
    },
    // for the warm-up: every blast's, shard's and ring's shader made before
    // the first fight (they're hidden until then)
    get meshes() {
      return [...blasts.map((b) => b.mesh), shards, rings];
    },
    dispose() {
      for (const b of blasts) {
        b.mesh.removeFromParent();
        b.mesh.material.dispose();
      }
      quad.dispose();
      shards.removeFromParent();
      shardGeo.dispose();
      shardMat.dispose();
      shards.dispose();
      rings.removeFromParent();
      ringGeo.dispose();
      ringMat.dispose();
      rings.dispose();
    },
  };
}
