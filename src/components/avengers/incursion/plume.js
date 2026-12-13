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

function plumeMaterial(heat, fade, seed, uTime) {
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  // billows: the sphere pushed out by noise that turns over slowly
  material.positionNode = Fn(() => {
    const n = normalize(positionLocal);
    const lump = mx_fractal_noise_float(n.mul(1.4).add(vec3(seed.mul(13.1), uTime.mul(0.05), seed.mul(5.3))), 3).mul(0.32);
    return n.mul(lump.add(1));
  })();
  material.colorNode = Fn(() => {
    const V = normalize(cameraPosition.sub(positionWorld));
    const facing = max(dot(normalWorld, V), 0).toVar();
    const grain = mx_fractal_noise_float(normalLocal.mul(5).add(vec3(seed.mul(7.7), uTime.mul(0.11), 0)), 3).mul(0.5).add(0.5).toVar();
    // soft at its edge, denser in the middle
    const body = pow(facing, 1.6).mul(grain.mul(0.7).add(0.4));
    // the fire: white-yellow at the heart, orange, dull red at its edge
    const heart = pow(facing, 2.5).mul(heat);
    const flame = mix(mix(vec3(0.7, 0.08, 0.01), vec3(2.6, 0.9, 0.12), smoothstep(0.15, 0.6, heart.add(grain.mul(0.3)))), vec3(4.5, 3.2, 1.6), smoothstep(0.55, 0.95, heart));
    // the smoke: near black, lit a little from under by the fire it came out of
    const smoke = vec3(0.012, 0.011, 0.011).add(vec3(0.6, 0.18, 0.03).mul(heat.mul(1.4).add(0.02)).mul(grain.oneMinus()));
    const col = mix(smoke, flame, smoothstep(0.35, 0.8, heat));
    const a = body.mul(fade).mul(mix(float(0.85), float(0.7), heat));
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
  const material = plumeMaterial(instancedBufferAttribute(heat), instancedBufferAttribute(fade), instancedBufferAttribute(seeds), uTime);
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
    size: 0.06 + rand(i, 8) ** 1.5 * 0.16,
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
  const update = ({ centre, axis, fire, t, camera }) => {
    uTime.value = t;
    mesh.visible = fire > 0.002;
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
      // that way laid flat to the camera: the far Earth's edge as it is seen
      out.addScaledVector(view, -out.dot(view)).normalize();
      // from the limb (90° round from the touch) in toward the touch as the fire grows
      const round = Math.PI / 2 - (0.35 + pf.from * 0.5) * fire;
      d.copy(axis).multiplyScalar(Math.cos(round)).addScaledVector(out, Math.sin(round)).normalize();
      p.copy(centre).addScaledVector(d, 1.0);
      // billowing out past the edge, toward the camera a little, back from the other
      p.addScaledVector(out, u * pf.rise * (0.4 + 0.9 * fire));
      p.addScaledVector(view, u * 0.15);
      p.addScaledVector(axis, -u * 0.1);
      const size = pf.size * (0.5 + 1.8 * Math.sqrt(u)) * (0.45 + 0.85 * fire) * on;
      q.setFromAxisAngle(d, pf.ring + u);
      s.set(size, size * 0.85, size);
      m.compose(p, q, s);
      mesh.setMatrixAt(k, m);
      heat.array[k] = Math.max(0, 1 - u * 2.6) ** 1.2 * (0.65 + 0.35 * fire);
      fade.array[k] = Math.min(1, u * 10) * (1 - u) ** 1.3;
      k += 1;
    }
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
