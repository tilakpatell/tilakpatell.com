// A fold: how a ship that is not Rick's comes into the Curve's space and
// leaves it. The green portal is his alone, so everyone else's drive tears
// its own way in: a point of light that swells where the ship will be, a
// thin ring thrown out from it across the way it flies, and a spike along
// its course, in the drive's own colour. It is light and nothing else
// (added to the picture at more than white, so the lens blooms it as it does
// the sun), and it is gone as soon as the ship is through.
//
// `foldLook` is its shape as numbers, pure and tested; `createFolds` draws a
// pool of them, one quad each, facing along the course.
//
//   FOLD → its numbers
//   foldLook(k) → { core, ring, ringAt, spike }: how bright its point is, how bright and how
//     far out its ring, and how long its spike, at an opening of k (0…1, as a portal's)
//   createFolds(parent) → { begin(t), at(pos, dir, r, k, colour), end(), dispose() }

import * as THREE from 'three';

export const FOLD = Object.freeze({ reach: 2.4, peak: 6, ring: 0.55, spike: 1.6 });

const clamp01 = (x) => Math.min(1, Math.max(0, x));
export function foldLook(k) {
  const open = clamp01(k);
  return {
    core: FOLD.peak * open * open, // (the point: all but dark until it is nearly open)
    ring: FOLD.peak * FOLD.ring * open * (1 - open * 0.5), // (the ring: brightest on the way, thinner once open)
    ringAt: 0.25 + 0.6 * open, // (and thrown outward as it opens, as a share of its reach)
    spike: FOLD.spike * open,
  };
}

const FACE = new THREE.Vector3(0, 0, 1);
const AIM = new THREE.Vector3();

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const FRAG = `
  uniform vec3 uColour;
  uniform float uCore;
  uniform float uRing;
  uniform float uRingAt;
  uniform float uSpike;
  uniform float uTime;
  varying vec2 vUv;
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float d = length(p);
    // the point: light falling off as it does round a small bright thing
    float core = uCore * 0.012 / (d * d + 0.012);
    // the ring: a thin shell of it, its edge shivering as the drive strains
    float a = atan(p.y, p.x);
    float at = uRingAt + 0.012 * sin(a * 9.0 + uTime * 11.0);
    float ring = uRing * exp(-pow((d - at) / 0.035, 2.0));
    // the spikes: four thin ones through the point, as a lens gives a bright light
    float spike = uSpike * (0.0012 / (p.x * p.x + 0.0012) + 0.0012 / (p.y * p.y + 0.0012)) * exp(-d * 3.2) * 0.5;
    float edge = 1.0 - smoothstep(0.82, 1.0, d);
    vec3 light = (uColour * (ring + spike) + mix(uColour, vec3(1.0), 0.7) * core) * edge;
    gl_FragColor = vec4(light, 0.0);
  }`;

export function createFolds(parent) {
  const geo = new THREE.PlaneGeometry(2 * FOLD.reach, 2 * FOLD.reach);
  const pool = [];
  let used = 0;
  let now = 0;
  const make = () => {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uColour: { value: new THREE.Color() }, uCore: { value: 0 }, uRing: { value: 0 }, uRingAt: { value: 0 }, uSpike: { value: 0 }, uTime: { value: 0 } },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'curve-fold';
    mesh.renderOrder = 3;
    parent.add(mesh);
    pool.push(mesh);
    return mesh;
  };
  make().visible = false; // (one ahead, for its shader)
  return {
    begin(t) {
      used = 0;
      now = t;
    },
    at(pos, dir, r, k, colour) {
      if (k <= 0.001) return;
      const mesh = pool[used] ?? make();
      used++;
      const look = foldLook(k);
      const u = mesh.material.uniforms;
      u.uColour.value.set(colour);
      u.uCore.value = look.core;
      u.uRing.value = look.ring;
      u.uRingAt.value = look.ringAt;
      u.uSpike.value = look.spike;
      u.uTime.value = now;
      mesh.visible = true;
      mesh.position.set(pos[0], pos[1], pos[2]);
      mesh.quaternion.setFromUnitVectors(FACE, AIM.set(dir[0], dir[1], dir[2]));
      mesh.scale.setScalar(Math.max(r, 0.001));
    },
    end() {
      for (let i = used; i < pool.length; i++) pool[i].visible = false;
    },
    dispose() {
      for (const mesh of pool) {
        parent.remove(mesh);
        mesh.material.dispose();
      }
      geo.dispose();
      pool.length = 0;
    },
  };
}
