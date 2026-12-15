// Lightning round the ship: each flash the forecast strikes (forecastLocal.js's
// localStrikes, the same instant for every pilot) drawn as it is seen. A
// ground flash is a branched channel from the cloud base to the ground,
// a few return strokes 30–90 ms apart down one channel, often a continuing current after, (Rakov and Uman,
// Lightning: Physics and Effects, 2003: 3–5 strokes a flash, a median gap
// near 60 ms), each a white-violet line of light far brighter than the
// sun-lit day, fading over a few tens of ms; an in-cloud flash shows no
// channel but lights the cloud from inside. Both light the land and the
// air: a point light at the channel for the ground, and a flash value the
// sky and the falling rain read (`flash`, 0..1).
//
//   channelOf(seed, top, bottom) → the channel's points (pure, tested): a jagged
//     path with branches, from a hash, so every pilot sees the same bolt
//   strokesOf(seed) → [{ at (s after the flash's start), power 0..1 }] (pure, tested)
//   createLightning(root) → { update(t, flashes, { place(east, north) → [x, ground, z], cloudBase, pixel, sun }) → flash 0..1, dispose() }

import * as THREE from 'three';
import { hash, unit } from '../../../lib/space/weatherCells';

export function strokesOf(seed) {
  const n = 2 + Math.floor(unit(hash(seed, 11)) * 4); // 2–5 strokes
  const out = [{ at: 0, power: 1 }];
  let at = 0;
  for (let i = 1; i < n; i++) {
    at += 0.03 + 0.06 * unit(hash(seed, 12, i));
    out.push({ at, power: 0.45 + 0.4 * unit(hash(seed, 13, i)) });
  }
  return out;
}

// A channel: steps of 30–60 m that turn by up to ±35° about the way down
// (the stepped leader's tortuous path), with branches that end in air.
export function channelOf(seed, top, bottom) {
  const lines = [];
  const walk = (from, to, steps, salt, branchy) => {
    const pts = [from];
    let p = from;
    for (let i = 1; i <= steps; i++) {
      const k = i / steps;
      const aim = [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k, from[2] + (to[2] - from[2]) * k];
      const span = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) / steps;
      const j = (c) => (unit(hash(seed, salt, i, c)) * 2 - 1) * span * 0.6 * (1 - k * 0.5);
      p = i === steps ? to : [aim[0] + j(1), aim[1] + j(2) * 0.3, aim[2] + j(3)];
      pts.push(p);
      if (branchy && i < steps - 2 && unit(hash(seed, salt, i, 9)) < 0.22) {
        const len = (0.15 + 0.3 * unit(hash(seed, salt, i, 10))) * (from[1] - to[1]);
        const a = unit(hash(seed, salt, i, 11)) * Math.PI * 2;
        const end = [p[0] + Math.cos(a) * len * 0.6, p[1] - len, p[2] + Math.sin(a) * len * 0.6];
        walk(p, end, 4 + Math.floor(len / 120), salt * 7 + i, false);
      }
    }
    lines.push(pts);
  };
  const height = Math.max(1, top[1] - bottom[1]);
  walk(top, bottom, Math.max(8, Math.round(height / 45)), 1, true);
  return lines;
}

const VERT = /* glsl */ `
attribute vec3 aOther;
attribute float aSide;
uniform float uWidth, uPixel;
varying float vEdge;
void main() {
  vec3 a = (viewMatrix * vec4(position, 1.0)).xyz;
  vec3 b = (viewMatrix * vec4(aOther, 1.0)).xyz;
  vec3 dir = normalize(b - a + vec3(1e-6));
  vec3 side = normalize(cross(dir, normalize(a)) + vec3(1e-6));
  // a channel a few cm across in air lit round it: a core of a pixel or two, a halo several wide
  float w = max(uWidth * 8.0, -a.z * uPixel * 9.0);
  gl_Position = projectionMatrix * vec4(a + side * w * aSide, 1.0);
  vEdge = aSide;
}`;
const FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uPower;
varying float vEdge;
void main() {
  float core = exp(-vEdge * vEdge * 60.0) + 0.12 * exp(-vEdge * vEdge * 4.0);
  gl_FragColor = vec4(uColor * uPower * core, 1.0); // (added: AdditiveBlending weighs by alpha)
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function ribbon(lines) {
  const pos = [],
    other = [],
    side = [],
    index = [];
  for (const pts of lines)
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i],
        b = pts[i + 1],
        base = pos.length / 3;
      for (const [p, q, s] of [[a, b, -1], [a, b, 1], [b, a, 1], [b, a, -1]]) {
        pos.push(...p);
        other.push(...q);
        side.push(s);
      }
      index.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aOther', new THREE.Float32BufferAttribute(other, 3));
  g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1));
  g.setIndex(index);
  return g;
}

// The channel's light: far brighter than anything sunlit; in scene light, tens of suns.
const GLOW = 60;

export function createLightning(root) {
  const group = new THREE.Group();
  group.name = 'lightning';
  root.add(group);
  const light = new THREE.PointLight(0xdfe4ff, 0, 0, 2);
  light.visible = false;
  group.add(light);
  const bolts = new Map(); // id → { mesh, strokes, start }
  let flash = 0;
  return {
    group,
    update(t, flashes, { place, cloudBase = 1500, pixel = 0.001, sun = 3 } = {}) {
      flash = 0;
      let brightest = null;
      for (const f of flashes) {
        const age = t - f.t;
        if (age < 0 || age > 0.6) continue;
        const seed = hash(Math.round(f.t * 1000), Math.round(f.east), Math.round(f.north));
        let power = 0;
        const strokes = strokesOf(seed);
        for (const s of strokes) {
          const d = age - s.at;
          if (d >= 0) power = Math.max(power, s.power * Math.exp(-d / 0.025));
        }
        // a continuing current after the last stroke in about half of ground flashes: a dimmer glow
        // down the channel for a tenth of a second or more (Rakov and Uman, ch. 4)
        const last = strokes[strokes.length - 1].at;
        if (f.kind.includes('ground') && unit(hash(seed, 14)) < 0.5 && age >= last) power = Math.max(power, 0.3 * Math.exp(-(age - last) / 0.15));
        const distance = Math.max(200, f.distance);
        const seen = power * Math.min(1, (3000 / distance) ** 2);
        flash = Math.max(flash, (f.kind.includes('ground') ? 1 : 0.6) * seen);
        if (!brightest || power > brightest.power) brightest = { f, power };
        if (!f.kind.includes('ground') || !place) continue;
        const id = `${f.t}:${f.east}:${f.north}`;
        let bolt = bolts.get(id);
        if (!bolt) {
          const g = place(f.east, f.north);
          const lines = channelOf(seed, [g[0], g[1] + cloudBase, g[2]], g);
          const material = new THREE.ShaderMaterial({
            vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending,
            uniforms: { uColor: { value: new THREE.Color(0.86, 0.88, 1).multiplyScalar(GLOW) }, uPower: { value: 0 }, uWidth: { value: 0.6 }, uPixel: { value: pixel } },
          });
          const mesh = new THREE.Mesh(ribbon(lines), material);
          mesh.frustumCulled = false;
          mesh.renderOrder = 6;
          group.add(mesh);
          bolt = { mesh, ground: g };
          bolts.set(id, bolt);
        }
        bolt.mesh.material.uniforms.uPower.value = power;
        bolt.mesh.material.uniforms.uPixel.value = pixel;
        bolt.seen = true;
      }
      for (const [id, b] of bolts) {
        if (!b.seen) {
          b.mesh.removeFromParent();
          b.mesh.geometry.dispose();
          b.mesh.material.dispose();
          bolts.delete(id);
        }
        b.seen = false;
      }
      // the land lit by the channel, or the cloud's underside by an in-cloud flash
      if (brightest && place && brightest.power > 0.01) {
        const g = place(brightest.f.east, brightest.f.north);
        const up = brightest.f.kind.includes('ground') ? cloudBase * 0.4 : cloudBase;
        light.position.set(g[0], g[1] + up, g[2]);
        // (as bright on the land under it as the sun is, at its height: then falling off as 1/d²)
        light.intensity = 3 * sun * up * up * brightest.power;
        light.visible = true;
      } else {
        light.visible = false;
        light.intensity = 0;
      }
      return flash;
    },
    get flash() {
      return flash;
    },
    get bolts() {
      return bolts.size;
    },
    dispose() {
      for (const b of bolts.values()) {
        b.mesh.geometry.dispose();
        b.mesh.material.dispose();
      }
      bolts.clear();
      group.removeFromParent();
    },
  };
}
