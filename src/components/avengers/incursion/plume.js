// The fireball on the face that will touch: puffs of fire that cool into
// black smoke as they rise, slow and heavy, out of the far Earth's crust where
// it meets the other (the research: an orange-amber plume on the limb first,
// growing into a fireball with black smoke and rock). Each puff is a lump of
// noise round a sphere, instanced; the scene hands it the far Earth's centre,
// the line to the near one and how much is burning.
//
// effect: volumes of fire and smoke, not things: a puff is never a stand-in for a solid.
//
//   createPlume(count) → { mesh, update({ centre, axis, fire, t, camera }) , dispose() }

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { Fn, cameraPosition, dot, float, instancedBufferAttribute, max, mix, mx_fractal_noise_float, normalLocal, normalWorld, normalize, positionLocal, positionWorld, pow, smoothstep, uniform, vec3, vec4 } from 'three/tsl';

const LIFE = [7, 12]; // seconds a puff lives: slower than real time, as an incursion is shown
const rand = (i, k) => {
  const x = Math.sin(i * 91.7 + k * 47.3) * 24634.6345;
  return x - Math.floor(x);
};

function plumeMaterial(heat, fade, seed, uTime, uSource) {
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  // billows: the sphere pushed out by noise that turns over slowly
  material.positionNode = Fn(() => {
    const n = normalize(positionLocal);
    const lump = mx_fractal_noise_float(n.mul(1.1).add(vec3(seed.mul(13.1), uTime.mul(0.04), seed.mul(5.3))), 3).mul(0.16);
    return n.mul(lump.add(1));
  })();
  material.colorNode = Fn(() => {
    const V = normalize(cameraPosition.sub(positionWorld));
    const facing = max(dot(normalWorld, V), 0).toVar();
    const grain = mx_fractal_noise_float(normalLocal.mul(4).add(vec3(seed.mul(7.7), uTime.mul(0.08), 0)), 4).mul(0.5).add(0.5).toVar();
    // a billow: soft at its edge, dense in its middle, lumpy
    const body = smoothstep(0.0, 0.5, facing).mul(grain.mul(0.9).add(0.35));
    // lit from the contact: its side toward the fire bright, its far side in its own shadow
    const toFire = normalize(uSource.sub(positionWorld));
    const lit = max(dot(normalWorld, toFire), 0).mul(0.8).add(0.2).toVar();
    // the fire: incandescent vapour, white-yellow at the heart, orange, dull red at its edge
    const heart = pow(facing, 2).mul(heat).mul(lit.add(0.3));
    const flame = mix(mix(vec3(0.8, 0.1, 0.01), vec3(2.8, 1.0, 0.15), smoothstep(0.1, 0.5, heart.add(grain.mul(0.25)))), vec3(5, 3.6, 2), smoothstep(0.5, 0.9, heart));
    // the smoke: black at its core, its fire-facing side lit warm
    const core = smoothstep(0.2, 0.8, facing).mul(grain.mul(0.6).add(0.4));
    const smoke = vec3(0.01, 0.009, 0.009).add(vec3(0.9, 0.3, 0.06).mul(lit.mul(lit)).mul(heat.mul(1.2).add(0.06)).mul(core.oneMinus()));
    const col = mix(smoke, flame, smoothstep(0.3, 0.75, heat));
    const a = body.mul(fade).mul(mix(float(0.97), float(0.85), heat));
    return vec4(col, a);
  })();
  return material;
}

export function createPlume(count) {
  const heat = new THREE.InstancedBufferAttribute(new Float32Array(count), 1);
  const fade = new THREE.InstancedBufferAttribute(new Float32Array(count), 1);
  const seeds = new THREE.InstancedBufferAttribute(Float32Array.from({ length: count }, (_, i) => rand(i, 1)), 1);
  for (const a of [heat, fade]) a.setUsage(THREE.DynamicDrawUsage);
  const uTime = uniform(0);
  const uSource = uniform(new THREE.Vector3());
  const material = plumeMaterial(instancedBufferAttribute(heat), instancedBufferAttribute(fade), instancedBufferAttribute(seeds), uTime, uSource);
  // effect: a puff of fire or smoke, a volume (round, so it billows rather than facets)
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 28, 18), material, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  mesh.count = 0;

  const puffs = Array.from({ length: count }, (_, i) => ({
    at: rand(i, 2), // when it shows: under the fire's share
    life: LIFE[0] + rand(i, 3) * (LIFE[1] - LIFE[0]),
    start: rand(i, 4),
    ring: rand(i, 5) * Math.PI * 2, // round the contact
    from: 0.45 + rand(i, 6) * 0.4, // how far round from the touch (radians on the sphere)
    rise: 0.3 + rand(i, 7) * 0.7,
    size: 0.05 + rand(i, 8) ** 1.5 * 0.12,
  }));
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const d = new THREE.Vector3();
  const s = new THREE.Vector3();
  const a1 = new THREE.Vector3();
  const a2 = new THREE.Vector3();
  const view = new THREE.Vector3();
  const out = new THREE.Vector3();

  // `centre`: the burning Earth's; `axis`: the way to the other; `fire` 0 … 1.
  // Each puff leaves the crust at the far Earth's edge as the camera sees it,
  // on the side toward the near one (its limb first, the touch once they
  // meet), and billows out past it against the sky: first on the upper limb
  // alone, then all round.
  // `meet`: the contact ring's radius (0 apart); `mid`: its centre
  const order = Array.from({ length: count }, (_, i) => i);
  const far = new Float32Array(count);
  const mats = new Float32Array(count * 16);
  const hs = new Float32Array(count);
  const fs = new Float32Array(count);
  const sortBack = (k, eye) => {
    for (let i = 0; i < k; i += 1) {
      mesh.getMatrixAt(i, m);
      far[i] = p.setFromMatrixPosition(m).distanceToSquared(eye);
      m.toArray(mats, i * 16);
      hs[i] = heat.array[i];
      fs[i] = fade.array[i];
      order[i] = i;
    }
    const sorted = order.slice(0, k).sort((a, b) => far[b] - far[a]);
    sorted.forEach((j, i) => {
      m.fromArray(mats, j * 16);
      mesh.setMatrixAt(i, m);
      heat.array[i] = hs[j];
      fade.array[i] = fs[j];
    });
  };

  const update = ({ centre, axis, fire, t, camera, meet = 0, mid = null }) => {
    uTime.value = t;
    if (mid) uSource.value.copy(mid);
    // (before they meet there are no flames: the limb's amber arc is the air's, ./nodes.js)
    mesh.visible = fire > 0.002 && meet > 0.05 && Boolean(mid);
    if (!mesh.visible) return;
    view.copy(camera.position).sub(centre).normalize();
    // the plane between them, and in it the way that is up and to the far Earth's side
    a1.set(-0.55, 1, 0.1);
    a1.addScaledVector(axis, -axis.dot(a1)).normalize();
    a2.copy(axis).cross(a1).normalize();
    let k = 0;
    for (let i = 0; i < count; i += 1) {
      const pf = puffs[i];
      const on = Math.min(1, Math.max(0, (fire - pf.at) * 5));
      if (on <= 0) continue;
      const age = (((t + pf.start * pf.life) % pf.life) + pf.life) % pf.life;
      const u = age / pf.life;
      const ring = (pf.ring - Math.PI) * Math.min(1, 0.22 + fire * 0.85);
      out.copy(a1).multiplyScalar(Math.cos(ring)).addScaledVector(a2, Math.sin(ring));
      // before the touch, that way laid flat to the camera: the far Earth's edge as it is seen;
      // after it, kept in the plane between the two, so a puff never goes back into either crust
      if (!(meet > 0.05 && mid)) out.addScaledVector(view, -out.dot(view)).normalize();
      // from the limb (90° round from the touch) in toward the touch as the fire grows
      // (compact at the first touch, a fireball as the ring widens)
      const size = pf.size * (0.5 + 1.8 * Math.sqrt(u)) * (0.45 + 0.85 * fire) * on * (meet > 0.05 ? 0.5 + 0.5 * Math.min(1, meet / 0.6) : 1);
      if (meet > 0.05 && mid) {
        // born at the contact ring, where the two meet, clear of both crusts: a puff half buried
        // in the ground shows only a crescent hugging the limb
        d.copy(out);
        p.copy(mid).addScaledVector(out, meet + size * 0.9 + 0.04);
      } else {
        const round = Math.PI / 2 - (0.35 + pf.from * 0.5) * fire;
        d.copy(axis).multiplyScalar(Math.cos(round)).addScaledVector(out, Math.sin(round)).normalize();
        p.copy(centre).addScaledVector(d, 1.0 + size * 0.7);
      }
      // billowing out past the edge, toward the camera a little, back from the other
      p.addScaledVector(out, u * pf.rise * (0.4 + 0.9 * fire));
      p.addScaledVector(view, u * 0.15);
      if (!(meet > 0.05 && mid)) p.addScaledVector(axis, -u * 0.1);
      q.setFromAxisAngle(d, pf.ring + u);
      s.set(size, size * 0.85, size);
      m.compose(p, q, s);
      mesh.setMatrixAt(k, m);
      // fire only as it is born at the ring; most of a puff's life is black smoke that hides what is behind it
      heat.array[k] = Math.max(0, 1 - u * 5) ** 1.1 * (0.7 + 0.3 * fire);
      fade.array[k] = Math.min(1, u * 10) * (1 - u) ** 1.3;
      k += 1;
    }
    // back to front, so the near smoke covers the fire behind it (blended, not added)
    sortBack(k, camera.position);
    mesh.count = k;
    mesh.instanceMatrix.needsUpdate = true;
    heat.needsUpdate = true;
    fade.needsUpdate = true;
  };

  return {
    mesh,
    update,
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}
