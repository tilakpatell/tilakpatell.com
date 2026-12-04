// explosions.js on the node renderer: the same fireballs, sparks and rings,
// pooled the same way, with the same names, flags and uniforms (uniform
// nodes under the GLSL’s names: each blast’s `u`, which update() writes),
// so a 'nodes' world bursts what a classic one does. explosionPlan is
// explosions.js’s, copied: importing it would bring its GLSL into a 'nodes'
// world’s closure. The noise its fire billows with is noiseNodes’ (noiseGlsl’s
// fbm as nodes, seeded by uSeed).
//
// explosionPlan(size, tint, t) → { fire: { radius, colour, hot, alpha, glow, erode }, shards, ring }
// createExplosions({ parent, small, pool }) → { burst(at, size, tint),
//   update(dt), setMode('full' | 'pop'), active, meshes, dispose }

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { Fn, abs, attribute, cameraProjectionMatrix, clamp, exp, float, length, max, min, mix, modelViewMatrix, positionGeometry, smoothstep, sqrt, uniform, varyingProperty, vec3, vec4 } from 'three/tsl';
import { instanceMatrixOf } from './hookNodes';
import { noiseWith } from './noiseNodes';

const LIFE = 1.4; // seconds
const SWELL = 0.4; // to its full size
const SHARDS = 24; // a blast’s
const STREAK = 0.14; // a spark’s length: this many seconds of its flight
const SPARK_HOT = [7, 4.2, 1.6]; // (in whites: over the bloom’s line, so each has its own glow)
const SPARK_COLD = [0.9, 0.16, 0.04];
const AHEAD = new THREE.Vector3(0, 0, 1);
const WHITE = [1, 0.97, 0.9];
const ORANGE = [1, 0.48, 0.12];
const SMOKE = [0.2, 0.18, 0.17];
const GLOW = 4; // its fire at its hottest, in whites: well over the bloom’s line (universe/look.js: 1.7)
const PAD = 1.7; // the quad over the fireball’s own radius: room for its lumps, its flash and its streak

const mix3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function explosionPlan(size, tint = null, t = 0) {
  // swells fast and keeps a little growth as it burns out
  const swell = 1 - (1 - Math.min(1, t / SWELL)) ** 3;
  // (2.2 times its size across: a fighter’s is a few of your ships wide)
  const radius = 1.1 * size * swell * (1 + 0.15 * smooth(SWELL, LIFE, t));
  // white, to orange (a third of the way to its tint) by 0.45 s, to smoke by 1.4 s
  const hot = tint ? mix3(ORANGE, tint, 0.35) : ORANGE;
  const colour = t < 0.45 ? mix3(WHITE, hot, smooth(0.05, 0.45, t)) : mix3(hot, SMOKE, smooth(0.45, LIFE, t));
  const alpha = t >= LIFE ? 0 : 1 - smooth(0.6, LIFE, t);
  // how far past white its fire is drawn (the bloom’s to spread), gone as it
  // turns to smoke; and how far the smoke has been eaten away, rim first
  const glow = GLOW * (1 - smooth(0.05, 1.0, t));
  const erode = smooth(0.2, LIFE, t);
  return { fire: { radius, colour, hot, alpha, glow, erode }, shards: size < 0.1 ? 0 : SHARDS, ring: size > 0.3 };
}

// (its colour is premultiplied in the shader already, as the GLSL’s: the
// flag is for the blend alone, so the node material’s own multiply is off)
const keepPremultiplied = (m) => {
  m.setupPremultipliedAlpha = (builder, out) => out;
  return m;
};

// the fireball: a quad facing the camera, drawn as the ball’s near side
// (octaves: the billows’ finest are left off on a small screen, the GLSL’s OCT)
function fireMaterial(u, octaves) {
  const material = keepPremultiplied(new MeshBasicNodeMaterial({ lights: false, transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.NormalBlending, toneMapped: false, fog: false }));
  const vUv = varyingProperty('vec2', 'vFireUv');
  material.vertexNode = Fn(() => {
    vUv.assign(positionGeometry.xy);
    const mv = modelViewMatrix.mul(vec4(0, 0, 0, 1));
    return cameraProjectionMatrix.mul(vec4(mv.xy.add(positionGeometry.xy.mul(u.uRadius)), mv.z, mv.w));
  })();
  const { fbm } = noiseWith(u.uSeed);
  const out = Fn(() => {
    const p = vUv.mul(PAD).toVar(); // (the fireball’s own radius is 1)
    const d = length(p).toVar();
    // the point of the ball this pixel sees: the noise wraps it, so the
    // billows foreshorten toward the limb as a ball’s do
    const z = sqrt(max(0, float(1).sub(min(d.mul(d), 1)))).toVar();
    // churning outwards from the middle as it ages
    const q = vec3(p, z)
      .mul(float(2.1).sub(u.uAge.mul(0.5)))
      .add(vec3(0, 0, u.uAge.mul(2.2)))
      .toVar();
    const warp = fbm(q.mul(0.8).add(3.1), float(2)).toVar();
    const big = fbm(q.add(warp.mul(0.7)), float(3)).toVar();
    const fine = fbm(q.mul(3.4).add(warp.mul(1.6)).add(11), float(octaves)).toVar();
    // its body: a lumpy ball, eaten away from the rim and through its thin
    // places as it burns out, cut hard
    const body = d.oneMinus().add(big.mul(0.7)).add(fine.mul(0.25));
    const cut = u.uErode.mul(d.mul(0.8).add(0.5)).sub(fine.mul(0.7).add(big.mul(0.3)).mul(u.uErode));
    const dens = body.sub(cut);
    // (hard while it burns, wispier as it thins to smoke)
    const a = smoothstep(0, mix(0.06, 0.26, u.uErode), dens).mul(u.uAlpha).toVar();
    // how hot this bit is: the thick middle and the creases between billows,
    // cooler toward the rim and as the whole of it cools
    const heatNow = clamp(u.uGlow.div(GLOW), 0, 1).toVar();
    const temp = clamp(heatNow.mul(float(1.1).sub(d.mul(0.6))).add(fine.mul(1.5)).add(big.mul(0.5)).sub(heatNow.oneMinus().mul(0.5)), 0, 1).toVar();
    // soot, dull red, orange (the plan’s colour, so a tint shows), yellow, white
    const fire = mix(vec3(0.45, 0.05, 0.01), u.uHot, smoothstep(0.2, 0.5, temp)).toVar();
    fire.assign(mix(fire, vec3(1.0, 0.82, 0.42), smoothstep(0.5, 0.8, temp)));
    fire.assign(mix(fire, vec3(1.0, 0.97, 0.9), smoothstep(0.8, 1.0, temp)));
    fire.mulAssign(u.uGlow.mul(temp).mul(temp).mul(temp).add(1));
    // the smoke its cool billows are, lit by the ball’s own shape and darker in its folds
    const smoke = mix(u.uHot.mul(vec3(0.6, 0.45, 0.4)), mix(u.uColour, vec3(0.2, 0.18, 0.17), 0.6), heatNow.mul(heatNow).oneMinus()).mul(
      z
        .mul(0.1)
        .add(0.16)
        .add(big.mul(0.5).add(0.5).mul(0.25))
        .add(fine.mul(0.5).add(0.5).mul(0.5)),
    );
    const burning = smoothstep(0.12, 0.45, temp).toVar();
    const col = mix(smoke, fire, burning);
    // the flash as it goes: a white heart and a streak across the lens
    const flash = smoothstep(0, 0.12, u.uAge).oneMinus().toVar();
    flash.mulAssign(flash);
    const heart = exp(d.mul(d).mul(-7)).mul(6);
    const streak = exp(abs(p.y).mul(-60))
      .mul(exp(abs(p.x).mul(-1.7)))
      .mul(6);
    const light = heart.add(streak).mul(flash).mul(mix(vec3(1), u.uHot, 0.3));
    // (fire lights more than it hides: what’s behind shows through its glow)
    return vec4(col.mul(a).add(light), a.mul(mix(0.96, 0.78, burning.mul(heatNow))));
  })();
  material.colorNode = out.rgb;
  material.opacityNode = out.a;
  material.maskNode = length(vUv).lessThanEqual(1); // (the quad’s own edge: PAD of the fireball’s radius)
  material.uniforms = u;
  return material;
}

// the rings: a thin ring of light running out in a plane of the blast’s own,
// hot at its front edge with a faint wake inside it
function ringMaterial() {
  const material = keepPremultiplied(new MeshBasicNodeMaterial({ lights: false, transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, fog: false }));
  const vUv = varyingProperty('vec2', 'vRingUv');
  const vAge = varyingProperty('float', 'vRingAge');
  material.vertexNode = Fn((builder) => {
    vUv.assign(positionGeometry.xy);
    vAge.assign(attribute('aAge', 'float'));
    const im = instanceMatrixOf(builder);
    const at = vec4(positionGeometry.xy, 0, 1);
    return cameraProjectionMatrix.mul(modelViewMatrix).mul(im ? im.mul(at) : at);
  })();
  const d = length(vUv);
  const edge = smoothstep(0.955, 0.982, d).mul(smoothstep(0.982, 1, d).oneMinus());
  const wake = smoothstep(0.35, 0.98, d).mul(smoothstep(0.98, 1, d).oneMinus()).mul(0.16);
  // (not till it’s out past the fireball: a circle drawn round the ball is a drawing of one)
  const fade = vAge.oneMinus().mul(vAge.oneMinus()).mul(smoothstep(0.1, 0.3, vAge));
  const a = edge.mul(1.8).add(wake).mul(fade);
  // (the ring’s colour, the GLSL’s instanceColor, is three’s to put on: a
  // node material multiplies its colour by an instanced mesh’s
  // instanceColor itself, so multiplying by it here too drew the ring in
  // its colour squared, 9 % of its pixels off the GLSL’s)
  material.colorNode = vec3(a);
  // (light alone: it adds to what is behind it and hides none of it)
  material.opacityNode = float(0);
  material.maskNode = d.lessThanEqual(1);
  return material;
}


export function createExplosions({ parent, small = false, pool = 6 } = {}) {
  const n = small ? Math.max(2, Math.floor(pool / 2)) : pool;
  const quad = new THREE.PlaneGeometry(2, 2);
  const blasts = Array.from({ length: n }, (_, i) => {
    const u = { uRadius: uniform(0), uColour: uniform(new THREE.Color()), uHot: uniform(new THREE.Color()), uAlpha: uniform(0), uAge: uniform(0), uGlow: uniform(0), uErode: uniform(0), uSeed: uniform(new THREE.Vector3(i * 13 + 5, i * 7 + 2, i * 3 + 11)) };
    const mat = fireMaterial(u, small ? 3 : 5);
    const mesh = new THREE.Mesh(quad, mat);
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = 6;
    mesh.name = 'blast';
    parent?.add(mesh);
    return { mesh, u, live: false, t: 0, size: 0, tint: null, at: new THREE.Vector3(), tilt: new THREE.Quaternion(), flung: [] };
  });
  // every blast’s sparks, one draw: hot bits of hull flung out, each a streak
  // along its own way (a four-sided needle, its long axis z) that shortens as it slows
  const shardGeo = new THREE.OctahedronGeometry(1, 0);
  const shardMat = new MeshBasicNodeMaterial({ lights: false, toneMapped: false });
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
  const ringMat = ringMaterial();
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
    // `at` in the parent’s space; `size` across, map units; `tint` [r, g, b] or null
    burst(at, size, tint = null) {
      if (mode === 'pop' || !(size > 0)) return;
      const b = blasts[next];
      next = (next + 1) % n;
      Object.assign(b, { live: true, t: 0, size, tint });
      // (its ring’s plane, drawn now: leaning any way)
      b.tilt.setFromUnitVectors(AHEAD, p.set(r() - 0.5, r() - 0.5, 0.35 + r() * 0.65).normalize());
      b.at.copy(at);
      b.mesh.position.copy(at);
      // the sparks’ ways out and sizes, drawn now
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
        // the sparks: out and slowing, each as long as it’s fast, cooling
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
    // for the warm-up: every blast’s, spark’s and ring’s shader made before
    // the first fight (they’re hidden until then)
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
