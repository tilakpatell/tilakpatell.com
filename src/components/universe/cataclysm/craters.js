// The craters on the generated worlds (cosmos.js keeps them: where on the
// world, when, how big): a decal each, a cap of sphere just over the face,
// in the world's own group so it turns with the world. Its place on the
// world is the way out to the hit at the moment of it, turned back by the
// world's own spin then (lib/space/spin.js, on the shared clock), so a
// crater stays where it was made however long ago, through a reload too.
//
// A rock world's: a bowl, darker, a bright rim and rays of thrown rock past
// it, lit from its star; its floor glows molten and cools over half a
// minute. A gas giant's: a dark bruise in its clouds, its edge swirled, that
// the clouds close over in four minutes.
//
// createCraters() → { sync(bodies, cosmos, sunWay), count(), dispose() }
//   bodies: the expanse's built bodies (near.js's bodies()), each { row, body, family, spin, normal, gone, system }
//   sunWay(body) → the way to its star in its group's parent's frame ([x, y, z], unit), or null

import * as THREE from 'three';
import { spinAngle, spinQuat } from '../../../lib/space/spin';
import { NOISE_GLSL } from './glow';

const CAPS = [0.25, 0.5, 1, 1.6]; // (radians: the cap a crater's rays fit in)
const RAYS = 2.6; // (its rays out to this many of its own radii)
const COOL = 10; // (seconds: a floor's glow falls by e in this)
const HEAL = 240; // (seconds a giant's bruise takes to close)

const VERT = `
varying vec3 vP;
void main() {
  vP = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const FRAG = `
uniform vec3 uSun;
uniform float uSize;
uniform float uHot;
uniform float uGas;
uniform float uFade;
uniform float uSeed;
varying vec3 vP;
${NOISE_GLSL}
void main() {
  vec3 p = normalize(vP);
  float ang = acos(clamp(p.y, -1.0, 1.0));
  float x = ang / uSize;
  if (x > ${RAYS.toFixed(1)}) discard;
  float az = atan(p.z, p.x);
  float wob = (noise3(vec3(cos(az) * 3.0, sin(az) * 3.0, uSeed)) - 0.5) * 0.18;
  float xr = x * (1.0 + wob);
  vec4 outc = vec4(0.0);
  if (uGas > 0.5) {
    // a giant's bruise: dark, its edge drawn round in a swirl, closing as the clouds heal
    float sw = xr + 0.18 * sin(az * 3.0 + xr * 7.0 + uSeed);
    float a = (1.0 - smoothstep(0.55, 1.5, sw)) * 0.78 + exp(-pow((sw - 1.25) / 0.12, 2.0)) * 0.25;
    vec3 col = vec3(0.07, 0.045, 0.035) + vec3(2.6, 0.9, 0.2) * uHot * (1.0 - smoothstep(0.0, 0.9, xr));
    outc = vec4(col, a * uFade);
  } else {
    // a bowl: down in the middle, a rim up at its edge, the rays past it
    float rimD = (xr - 1.0) / 0.17;
    float rim = exp(-rimD * rimD);
    float slope = (xr < 1.0 ? 1.4 * xr : 0.0) - 2.0 * rimD / 0.17 * rim * 0.45;
    vec3 t = vec3(p.y * cos(az), -sin(ang), p.y * sin(az));
    vec3 n = normalize(p - t * slope * 0.35);
    float l = clamp(dot(n, uSun), 0.0, 1.0);
    float lift = smoothstep(-0.15, 0.25, dot(p, uSun)); // (the night side's dark)
    float rays = smoothstep(0.55, 0.9, noise3(vec3(cos(az) * 14.0, sin(az) * 14.0, uSeed + xr * 0.6)));
    float out1 = 1.0 - smoothstep(1.05, ${RAYS.toFixed(1)}, xr);
    float floorK = 1.0 - smoothstep(0.82, 1.0, xr);
    vec3 col = vec3(0.07, 0.06, 0.055) * (0.3 + l) * floorK + vec3(0.62, 0.58, 0.54) * l * rim + vec3(0.5, 0.47, 0.44) * l * rays * out1 * (1.0 - floorK);
    float a = floorK * 0.78 + rim * 0.6 + rays * out1 * 0.35 * (1.0 - floorK);
    col *= lift;
    // (molten: the floor glowing, and cracks through it, cooling)
    float crack = 1.0 - smoothstep(0.0, 0.08, abs(noise3(p * 40.0 / uSize + uSeed) - 0.5));
    float glow = uHot * (floorK * (0.55 + crack * 0.9) + rim * 0.25);
    col += mix(vec3(0.9, 0.12, 0.01), vec3(3.4, 1.7, 0.5), uHot) * glow;
    outc = vec4(col, clamp(max(a, glow), 0.0, 1.0));
  }
  gl_FragColor = outc;
}`;

const qa = [0, 0, 0, 1];
const qt = new THREE.Quaternion();
const qi = new THREE.Quaternion();
const v = new THREE.Vector3();
const Y = new THREE.Vector3(0, 1, 0);

export function createCraters() {
  const caps = CAPS.map((t) => new THREE.SphereGeometry(1, 48, Math.max(6, Math.round(t * 18)), 0, Math.PI * 2, 0, t));
  const held = new Map(); // body (near.js's record) → { holder, made: [{ crater, mesh, mat }] }
  let total = 0;

  const meshFor = (c, b, rec) => {
    const want = c.size * RAYS;
    const k = CAPS.findIndex((t) => t >= want);
    const gas = b.family === 'gas';
    const mat = new THREE.ShaderMaterial({
      uniforms: { uSun: { value: new THREE.Vector3(0, 1, 0) }, uSize: { value: c.size }, uHot: { value: 0 }, uGas: { value: gas ? 1 : 0 }, uFade: { value: 1 }, uSeed: { value: (c.t * 7.13 + c.size * 91) % 17 } },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const mesh = new THREE.Mesh(caps[k < 0 ? CAPS.length - 1 : k], mat);
    mesh.name = 'crater';
    mesh.renderOrder = 2;
    // (its place on the world: the way out to the hit, turned back by the world's spin at the moment of it)
    spinQuat(b.spin, spinAngle(b.spin, c.t), b.normal, qa);
    qt.set(qa[0], qa[1], qa[2], qa[3]).invert();
    v.set(c.n[0], c.n[1], c.n[2]).applyQuaternion(qt).normalize();
    mesh.quaternion.setFromUnitVectors(Y, v);
    mesh.scale.setScalar(rec.r * 1.0025);
    return { crater: c, mesh, mat };
  };

  const drop = (b, h) => {
    for (const m of h.made) m.mat.dispose();
    h.holder.removeFromParent();
    held.delete(b);
  };

  return {
    sync(bodies, cosmos, sunWay) {
      const clock = cosmos.clock();
      const seen = new Set();
      total = 0;
      for (const b of bodies) {
        if (b.gone || !b.body?.group) continue;
        const rec = cosmos.record(b.row.id);
        if (!rec?.craters?.length) continue;
        seen.add(b);
        let h = held.get(b);
        if (!h) {
          const holder = new THREE.Group();
          holder.name = 'craters';
          b.body.group.add(holder);
          held.set(b, (h = { holder, made: [] }));
        }
        // (a crater the record let go of, the oldest past its cap: its decal too)
        for (let i = h.made.length - 1; i >= 0; i--) {
          if (rec.craters.includes(h.made[i].crater)) continue;
          h.made[i].mat.dispose();
          h.made[i].mesh.removeFromParent();
          h.made.splice(i, 1);
        }
        for (const c of rec.craters) {
          if (h.made.some((m) => m.crater === c)) continue;
          const m = meshFor(c, b, rec);
          h.holder.add(m.mesh);
          h.made.push(m);
        }
        // its light: the way to its star in the world's own frame, then in each crater's
        const sun = sunWay(b);
        if (sun) v.set(sun[0], sun[1], sun[2]).applyQuaternion(qi.copy(b.body.group.quaternion).invert());
        for (const m of h.made) {
          const age = clock - m.crater.at;
          const u = m.mat.uniforms;
          // (it opens over its first third of a second)
          u.uSize.value = m.crater.size * Math.min(1, 0.3 + age * 2.1);
          u.uHot.value = Math.exp(-Math.max(0, age) / COOL);
          u.uFade.value = 1 - Math.min(1, Math.max(0, age) / HEAL);
          if (sun) u.uSun.value.copy(v).applyQuaternion(qt.copy(m.mesh.quaternion).invert());
        }
        total += h.made.length;
      }
      for (const [b, h] of held) if (!seen.has(b)) drop(b, h);
    },
    count: () => total,
    dispose() {
      for (const [b, h] of held) drop(b, h);
      for (const g of caps) g.dispose();
    },
  };
}
