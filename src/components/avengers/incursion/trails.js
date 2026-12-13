// The worlds firing on each other across the gap, at middle distances (the
// comics' last incursion and the film's frame both have it): smoke trails on
// arcs from one Earth's near face to the other's, a bright head running down
// each, and a small orange glow where it lands. Trails and glows only:
// nothing that fires them is drawn.
//
// effect: trails of smoke and points of light, not things.
//
//   createTrails(count) → { group, update({ near, far, axis, on, t }), dispose() }

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { Fn, cameraPosition, cross, float, fract, instancedBufferAttribute, max, mix, normalize, positionLocal, smoothstep, uniform, uv, vec3, vec4 } from 'three/tsl';

const rand = (i, k) => {
  const x = Math.sin(i * 63.1 + k * 17.9) * 15731.743;
  return x - Math.floor(x);
};
const RATE = 0.09; // runs a second: a shot takes about eleven seconds to cross

export function createTrails(count) {
  const attr = (n) => new THREE.InstancedBufferAttribute(new Float32Array(count * n), n).setUsage(THREE.DynamicDrawUsage);
  const aFrom = attr(3);
  const aBend = attr(3);
  const aTo = attr(3);
  const aPhase = new THREE.InstancedBufferAttribute(Float32Array.from({ length: count }, (_, i) => rand(i, 1)), 1);
  const uTime = uniform(0);
  const uOn = uniform(0);
  const P0 = instancedBufferAttribute(aFrom);
  const P1 = instancedBufferAttribute(aBend);
  const P2 = instancedBufferAttribute(aTo);
  const phase = instancedBufferAttribute(aPhase);
  // where the shot's head is along its arc, 0 … 1 and a little past (the landing)
  const head = fract(uTime.mul(RATE).add(phase)).mul(1.25);

  // a ribbon down the arc, turned to the camera
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  material.positionNode = Fn(() => {
    const u = positionLocal.x.add(0.5);
    const a = P0.mul(u.oneMinus().mul(u.oneMinus())).add(P1.mul(u.oneMinus().mul(u).mul(2))).add(P2.mul(u.mul(u)));
    const tan = normalize(P1.sub(P0).mul(u.oneMinus()).add(P2.sub(P1).mul(u)));
    const side = normalize(cross(tan, cameraPosition.sub(a)));
    // thicker behind the head, where the smoke has spread
    const behind = max(head.sub(u), 0);
    return a.add(side.mul(positionLocal.y).mul(float(0.009).add(behind.mul(0.024))));
  })();
  material.colorNode = Fn(() => {
    const u = uv().x;
    const across = uv().y.sub(0.5).abs().mul(2);
    const behind = head.sub(u);
    const trail = smoothstep(0, 0.02, behind).mul(smoothstep(0.55, 0.05, behind)).mul(smoothstep(1, 0.2, across));
    const spark = smoothstep(0.03, 0, behind.abs()).mul(smoothstep(1, 0, across));
    const col = mix(vec3(0.55, 0.55, 0.58), vec3(3, 1.4, 0.4), spark);
    // gone once it has landed
    const live = smoothstep(1.2, 1.0, head);
    return vec4(col, max(trail.mul(0.65), spark).mul(live).mul(uOn));
  })();
  // effect: the trails' ribbons
  const ribbon = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1, 96, 1), material, count);
  ribbon.frustumCulled = false;
  ribbon.renderOrder = 5;

  // the landings: a glow that flares as a head arrives
  const glowMat = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  glowMat.colorNode = Fn(() => {
    const flare = smoothstep(0.98, 1.02, head).mul(smoothstep(1.24, 1.03, head));
    return vec4(vec3(3, 1.1, 0.25).mul(flare).mul(uOn), 1);
  })();
  // effect: a point of light where a shot lands
  const glows = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 12), glowMat, count);
  glows.frustumCulled = false;
  glows.renderOrder = 6;

  const group = new THREE.Group();
  group.add(ribbon, glows);
  const shots = Array.from({ length: count }, (_, i) => ({
    back: rand(i, 2) < 0.5, // which way it flies
    ja: [rand(i, 3) - 0.5, rand(i, 4) - 0.5, rand(i, 5) - 0.5],
    jb: [rand(i, 6) - 0.5, rand(i, 7) - 0.5, rand(i, 8) - 0.5],
    arc: 0.25 + rand(i, 9) * 0.9,
    tilt: rand(i, 10) * Math.PI * 2,
  }));
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const out = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const m = new THREE.Matrix4();

  const update = ({ near, far, axis, on, t }) => {
    uTime.value = t;
    uOn.value = on;
    group.visible = on > 0.002;
    if (!group.visible) return;
    e1.set(0, 1, 0).cross(axis).normalize();
    e2.copy(axis).cross(e1).normalize();
    shots.forEach((s, i) => {
      // from a point on one near face to one on the other's, bowed out to the side
      a.copy(axis).add(out.set(...s.ja).multiplyScalar(1.3)).normalize().add(near);
      b.copy(axis).negate().add(out.set(...s.jb).multiplyScalar(1.3)).normalize().add(far);
      if (s.back) [a.x, a.y, a.z, b.x, b.y, b.z] = [b.x, b.y, b.z, a.x, a.y, a.z];
      mid.copy(a).add(b).multiplyScalar(0.5);
      out.copy(e1).multiplyScalar(Math.cos(s.tilt)).addScaledVector(e2, Math.sin(s.tilt));
      mid.addScaledVector(out, s.arc * a.distanceTo(b) * 0.5);
      aFrom.setXYZ(i, a.x, a.y, a.z);
      aBend.setXYZ(i, mid.x, mid.y, mid.z);
      aTo.setXYZ(i, b.x, b.y, b.z);
      m.makeScale(0.03, 0.03, 0.03).setPosition(b);
      glows.setMatrixAt(i, m);
    });
    for (const x of [aFrom, aBend, aTo]) x.needsUpdate = true;
    glows.instanceMatrix.needsUpdate = true;
  };

  return {
    group,
    update,
    dispose() {
      ribbon.geometry.dispose();
      glows.geometry.dispose();
      material.dispose();
      glowMat.dispose();
    },
  };
}
