// The RV's galley bench, worked (the rules are lib/aboard/galley.js's): a steel pressure pot on the hob, turned on a
// lathe, its lid's gauge facing the aisle with the needle on the pressure, the gas ring glowing blue under it while it
// heats, and steam off its valve: a few dozen soft points stepped here (a PointsMaterial, nothing of GLSL's own), warm
// under the coach's lamps. The pot stands on whatever is under it at the hob (the galley's model, or the shapes that
// stand in for it): found by a ray down once it is hung in the build.
//
//   HOB: [x, z] the pot's place on the counter, in the coach's frame (rvPlan.js's)
//   createRvBench() → { root, settle(build), frame(dt, clock, galley, steam, hob), at() → the pot's middle, dispose() }
//     galley: lib/aboard/galley.js's state; steam, hob: its steamOf and hobOf, 0…1
import * as THREE from 'three';
import { GALLEY } from '../../../lib/aboard/galley';

export const HOB = Object.freeze([0.84, 2.42]);
const TOP = 0.9; // the counter's height where the ray finds none (the stand-in counter's)
const SWEEP = (Math.PI * 3) / 2; // the gauge's needle, end to end
const STEAM = 36;

const v2 = (pts) => pts.map(([r, y]) => new THREE.Vector2(r, y));

export function createRvBench() {
  const root = new THREE.Group();
  root.name = 'rv-bench';
  root.position.set(HOB[0], TOP, HOB[1]);
  const made = [];
  const keep = (x) => (made.push(x), x);
  const steel = keep(new THREE.MeshStandardMaterial({ color: 0xd3d6d8, metalness: 1, roughness: 0.3 }));
  const black = keep(new THREE.MeshStandardMaterial({ color: 0x141414, metalness: 0, roughness: 0.55 }));
  const mesh = (g, m, x = 0, y = 0, z = 0) => {
    const o = new THREE.Mesh(keep(g), m);
    o.position.set(x, y, z);
    o.castShadow = o.receiveShadow = true;
    root.add(o);
    return o;
  };
  // the pot, its lid, its valve and its long handle
  mesh(new THREE.LatheGeometry(v2([[0, 0.004], [0.108, 0.004], [0.117, 0.01], [0.12, 0.024], [0.12, 0.128], [0.124, 0.136], [0.121, 0.14]]), 48), steel);
  mesh(new THREE.LatheGeometry(v2([[0.126, 0.138], [0.118, 0.146], [0.09, 0.156], [0.04, 0.162], [0, 0.163]]), 48), steel);
  mesh(new THREE.CylinderGeometry(0.011, 0.014, 0.03, 16), black, 0, 0.178, 0);
  const handle = mesh(new THREE.CapsuleGeometry(0.014, 0.15, 6, 16), black, 0.2, 0.13, 0);
  handle.rotation.z = Math.PI / 2;
  // the gauge on the lid's rim, facing the aisle (−x): its case, its face, its needle
  const gauge = new THREE.Group();
  gauge.position.set(-0.07, 0.19, 0.035);
  gauge.rotation.set(0, -Math.PI / 2, 0);
  root.add(gauge);
  const ring = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.034, 0.034, 0.016, 32).rotateX(Math.PI / 2)), steel);
  gauge.add(ring);
  const stem = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.006, 0.006, 0.05, 12)), steel);
  stem.position.set(0, -0.03, -0.01);
  gauge.add(stem);
  const face = new THREE.Mesh(keep(new THREE.CircleGeometry(0.029, 48)), keep(new THREE.MeshStandardMaterial({ map: dialFace(), roughness: 0.35, metalness: 0 })));
  face.position.z = 0.0085;
  gauge.add(face);
  const needle = new THREE.Mesh(keep(new THREE.BoxGeometry(0.0018, 0.024, 0.0012).translate(0, 0.009, 0)), keep(new THREE.MeshStandardMaterial({ color: 0xb01010, roughness: 0.4 })));
  needle.position.z = 0.0098;
  gauge.add(needle);
  // the gas ring under it, blue while it burns
  const flame = keep(new THREE.MeshStandardMaterial({ color: 0x050505, emissive: 0x2f6bff, emissiveIntensity: 0 }));
  const burner = mesh(new THREE.TorusGeometry(0.126, 0.005, 10, 64).rotateX(Math.PI / 2), flame, 0, 0.003, 0);
  burner.castShadow = false;

  // the steam: points that rise, spread and fade off the valve
  const pos = new Float32Array(STEAM * 3);
  const life = new Float32Array(STEAM).fill(1);
  const vel = new Float32Array(STEAM * 3);
  const g = keep(new THREE.BufferGeometry());
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  const steamMat = keep(new THREE.PointsMaterial({ color: 0xfff2e4, size: 0.07, map: puff(), transparent: true, opacity: 0, depthWrite: false, sizeAttenuation: true }));
  const steam = new THREE.Points(g, steamMat);
  steam.frustumCulled = false;
  root.add(steam);
  let spawn = 0;
  let seed = 11;
  const rnd = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296);

  return {
    root,
    // (stood on what is under it: the ray from under the overhead cabinets, down onto the counter)
    settle(build) {
      const ray = new THREE.Raycaster(new THREE.Vector3(HOB[0], 1.45, HOB[1]), new THREE.Vector3(0, -1, 0), 0, 1.2);
      const was = root.parent;
      root.removeFromParent();
      build.updateMatrixWorld(true);
      const hit = ray.intersectObject(build, true).find((h) => h.object.visible && h.point.y > 0.6 && h.point.y < 1.2);
      root.position.y = hit ? hit.point.y : TOP;
      was?.add(root);
    },
    at: (out = new THREE.Vector3()) => out.set(HOB[0], root.position.y + 0.1, HOB[1]),
    frame(dt, clock, st, puffs = 0, hob = 0) {
      const p = st?.pressure ?? 0;
      needle.rotation.z = SWEEP / 2 - SWEEP * p + (st?.phase === 'heating' ? 0.012 * Math.sin(clock * 40) : 0);
      flame.emissiveIntensity = hob * (2.6 + 0.4 * Math.sin(clock * 17));
      // (new puffs as much as there is steam, each a second or two of life)
      spawn += puffs * dt * 60;
      for (let i = 0; i < STEAM; i++) {
        const k = i * 3;
        if (life[i] >= 1 && spawn >= 1) {
          spawn -= 1;
          life[i] = 0;
          pos[k] = (rnd() - 0.5) * 0.01;
          pos[k + 1] = 0.19;
          pos[k + 2] = (rnd() - 0.5) * 0.01;
          vel[k] = (rnd() - 0.5) * 0.06;
          vel[k + 1] = 0.22 + 0.2 * rnd();
          vel[k + 2] = (rnd() - 0.5) * 0.06;
        }
        if (life[i] < 1) {
          life[i] = Math.min(1, life[i] + dt / 1.6);
          pos[k] += vel[k] * dt;
          pos[k + 1] += vel[k + 1] * dt;
          pos[k + 2] += vel[k + 2] * dt;
          vel[k] *= 1 + dt * 0.6;
          vel[k + 2] *= 1 + dt * 0.6;
        } else pos[k + 1] = -10;
      }
      spawn = Math.min(spawn, 4);
      g.attributes.position.needsUpdate = true;
      steamMat.opacity = Math.min(0.55, 0.12 + puffs * 0.6) * (puffs > 0.01 || life.some((l) => l < 1) ? 1 : 0);
      steamMat.size = 0.06 + 0.05 * puffs;
    },
    dispose() {
      root.removeFromParent();
      for (const x of made) {
        x.map?.dispose?.();
        x.dispose?.();
      }
    },
  };
}

// (the gauge's face: white, its marks, the green band where the pot is let off and the red past the valve)
function dialFace() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  if (!x) return null;
  x.fillStyle = '#f2efe6';
  x.fillRect(0, 0, 128, 128);
  const arc = (from, to, colour, w = 12) => {
    x.strokeStyle = colour;
    x.lineWidth = w;
    x.beginPath();
    x.arc(64, 64, 46, -Math.PI / 2 - SWEEP / 2 + SWEEP * from, -Math.PI / 2 - SWEEP / 2 + SWEEP * to);
    x.stroke();
  };
  arc(GALLEY.band[0], GALLEY.band[1], '#2f9e4a');
  arc(GALLEY.blow - 0.04, 1, '#c8281e');
  x.strokeStyle = '#222';
  x.lineWidth = 2;
  for (let i = 0; i <= 10; i++) {
    const a = -Math.PI / 2 - SWEEP / 2 + (SWEEP * i) / 10;
    x.beginPath();
    x.moveTo(64 + Math.cos(a) * 52, 64 + Math.sin(a) * 52);
    x.lineTo(64 + Math.cos(a) * 60, 64 + Math.sin(a) * 60);
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// (a puff's soft round edge)
function puff() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  if (!x) return null;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
