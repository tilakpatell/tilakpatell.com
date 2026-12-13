// The vaporiser's beam (rays.js's beam, played by play.js's act): it lances
// out from the cruiser's nose to the world's face in a fifth of a second,
// thin and white, then swells as it charges. A white-hot core in a green
// sheath, with pulses running down it to the world and two ribbons of
// current twisting round it; a soft halo wider than both. At the nose, a
// flare sized to the ship (never the world: the chase camera sits a ship's
// length behind it) and a short streak across it. Where it hits, a hot spot
// that grows and goes from green-white to white to orange as the world
// heats, a glow round it, and sparks sprayed off the face that arc back down.
//
// createBeam(parent, { spot, sparks, tier }) → { set(o | null), update(dt, eye) → busy, dispose() }
//   o: { from, to, centre, r, k, heat, age } (points the parent's): the nose, the world's face, its middle and
//     radius, 0…1 how strong (its fade in and out), the world's heat, and seconds since it lit
//   spot: the soft-dot texture (glow.js's); sparks: sparks.js's pool for the spray
// Pure, for the tests:
//   lanceAt(age) → 0…1, how far down its length the beam has reached (eased)
//   chargeAt(age) → 0.35…1, how full its width is
//   beamWidths(r, age) → { r0, r1 }: its radius at the nose and at the world
//   helixAt(from, to, t, angle, radius, out) → out: a point `radius` off the line from→to, `t` along it, turned by `angle`

import * as THREE from 'three';
import { LENGTH } from '../scale';
import { NOISE_GLSL, createRibbon } from './glow';

export const LANCE = 0.22; // (s: the beam's reach to the world)
const CHARGE = 0.6; // (s: to full width)
const HELIX_POINTS = 72;
const HELIX_TURNS = 6;
const SPRAY = 70; // (sparks a second off the face at full strength)

const smooth = (x) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};
export const lanceAt = (age) => smooth(age / LANCE);
export const chargeAt = (age) => 0.35 + 0.65 * smooth((age - LANCE * 0.5) / CHARGE);
export function beamWidths(r, age) {
  const c = chargeAt(age);
  return { r0: LENGTH * 0.06 * (0.6 + 0.4 * c), r1: Math.max(0.5, r * 0.04) * c };
}

export function helixAt(from, to, t, angle, radius, out = [0, 0, 0]) {
  const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const len = Math.hypot(d[0], d[1], d[2]) || 1;
  for (let i = 0; i < 3; i++) d[i] /= len;
  // (two ways square to the line: across the up axis, or the x axis for a line straight up)
  let a = [d[2], 0, -d[0]];
  if (Math.hypot(a[0], a[2]) < 1e-6) a = [0, -d[2], d[1]];
  const al = Math.hypot(a[0], a[1], a[2]);
  a = a.map((x) => x / al);
  const b = [d[1] * a[2] - d[2] * a[1], d[2] * a[0] - d[0] * a[2], d[0] * a[1] - d[1] * a[0]];
  const c = Math.cos(angle) * radius;
  const s = Math.sin(angle) * radius;
  for (let i = 0; i < 3; i++) out[i] = from[i] + (to[i] - from[i]) * t + a[i] * c + b[i] * s;
  return out;
}

const BEAM_VERT = `
uniform float uR0;
uniform float uR1;
uniform float uLen;
uniform float uT;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
void main() {
  vUv = uv;
  // (a little ripple in its width, running down it)
  float w = mix(uR0, uR1, uv.y) * (1.0 + 0.12 * sin(uv.y * uLen * 0.35 - uT * 30.0));
  vec3 p = vec3(position.x * w, position.y, position.z * w);
  vN = normalize(normalMatrix * vec3(position.x, 0.0, position.z));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
// the core in its sheath: white where it faces the eye, green round it; pulses down it; drawn only as far as it has reached
const BEAM_FRAG = `
uniform float uT;
uniform float uK;
uniform float uLen;
uniform float uReach;
uniform float uHot;
uniform float uHalo;
uniform vec3 uColour;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
${NOISE_GLSL}
void main() {
  if (vUv.y > uReach) discard;
  float f = abs(dot(normalize(vN), normalize(vV)));
  float along = vUv.y * uLen;
  float flow = noise3(vec3(vUv.x * 6.0, along * 0.08 - uT * 9.0, uT));
  float pulse = pow(0.5 + 0.5 * sin(along * 0.06 - uT * 16.0), 8.0);
  float head = exp(-pow((uReach - vUv.y) * uLen * 0.05, 2.0)) * step(uReach, 0.999);
  vec3 sheath = mix(uColour, vec3(3.2, 1.9, 0.7), uHot * vUv.y * 0.6);
  vec3 col;
  if (uHalo > 0.5) {
    col = sheath * pow(f, 1.4) * (0.22 + 0.35 * pulse + 0.15 * flow);
  } else {
    float core = pow(f, 7.0) * (3.2 + 2.0 * pulse);
    float glow = pow(f, 1.6) * (0.5 + 0.8 * flow + 1.2 * pulse);
    col = vec3(1.0) * core + sheath * glow;
  }
  col += vec3(3.0, 3.6, 2.6) * head * 3.0;
  gl_FragColor = vec4(col * uK, 1.0);
}`;
// a ribbon of current round it: a bright thread, dashes running down it
const HELIX_FRAG = `
uniform vec3 uColour;
uniform float uK;
uniform float uT;
varying float vSide;
varying float vAlong;
void main() {
  float c = exp(-vSide * vSide * 6.0);
  float core = exp(-vSide * vSide * 40.0);
  float dash = 0.35 + 0.65 * smoothstep(0.3, 0.9, fract(vAlong * 14.0 - uT * 2.4));
  float ends = smoothstep(0.0, 0.08, vAlong) * smoothstep(1.0, 0.9, vAlong);
  gl_FragColor = vec4((uColour * c + vec3(1.8) * core) * dash * ends * uK, 1.0);
}`;
const RIBBON_VERT = `
attribute float aSide;
attribute float aAlong;
varying float vSide;
varying float vAlong;
void main() {
  vSide = aSide;
  vAlong = aAlong;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const add = (mat) => Object.assign(mat, { blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false });
const Y = new THREE.Vector3(0, 1, 0);
const GREEN = new THREE.Color(0.45, 2.4, 0.5);
const SPOT_COOL = new THREE.Color(2.2, 3.6, 1.6);
const SPOT_HOT = new THREE.Color(4.2, 3.4, 2.2);
const SPOT_BURN = new THREE.Color(4, 1.9, 0.6);

export function createBeam(parent, { spot = null, sparks = null, tier = 'mid' } = {}) {
  const low = tier === 'low';
  const group = new THREE.Group();
  group.name = 'cataclysm-beam';
  parent.add(group);
  const geo = new THREE.CylinderGeometry(1, 1, 1, low ? 20 : 36, 24, true).translate(0, 0.5, 0);
  const uniforms = (halo) => ({ uT: { value: 0 }, uK: { value: 0 }, uLen: { value: 1 }, uR0: { value: 0.01 }, uR1: { value: 1 }, uReach: { value: 0 }, uHot: { value: 0 }, uHalo: { value: halo ? 1 : 0 }, uColour: { value: GREEN.clone() } });
  const coreMat = add(new THREE.ShaderMaterial({ uniforms: uniforms(false), vertexShader: BEAM_VERT, fragmentShader: BEAM_FRAG, side: THREE.DoubleSide }));
  const haloMat = add(new THREE.ShaderMaterial({ uniforms: uniforms(true), vertexShader: BEAM_VERT, fragmentShader: BEAM_FRAG, side: THREE.DoubleSide }));
  const core = new THREE.Mesh(geo, coreMat);
  const halo = new THREE.Mesh(geo, haloMat);
  const helixMat = add(new THREE.ShaderMaterial({ uniforms: { uColour: { value: new THREE.Color(0.9, 2.8, 1) }, uK: { value: 0 }, uT: { value: 0 } }, vertexShader: RIBBON_VERT, fragmentShader: HELIX_FRAG, side: THREE.DoubleSide }));
  const helices = (low ? [0] : [0, Math.PI]).map((phase) => ({ phase, ribbon: createRibbon(HELIX_POINTS, helixMat), pts: Array.from({ length: HELIX_POINTS }, () => [0, 0, 0]) }));
  const sprite = (colour) => new THREE.Sprite(add(new THREE.SpriteMaterial({ map: spot, color: colour })));
  const muzzle = sprite(new THREE.Color(1.6, 3.2, 1.4));
  const streak = sprite(new THREE.Color(1.2, 2.6, 1.1));
  const hot = sprite(SPOT_COOL.clone());
  const glow = sprite(new THREE.Color(1.2, 2, 0.8));
  const parts = [core, halo, muzzle, streak, hot, glow, ...helices.map((h) => h.ribbon.mesh)];
  for (const o of parts) {
    o.frustumCulled = false;
    o.renderOrder = 6;
    o.visible = false;
    group.add(o);
  }
  let o = null;
  let time = 0;
  let debt = 0;
  const v = new THREE.Vector3();
  const d = new THREE.Vector3();

  const hide = () => {
    for (const p of parts) p.visible = false;
  };

  return {
    set(next) {
      o = next && next.k > 0.01 ? next : null;
      if (!o) hide();
    },
    update(dt, eye) {
      time += dt;
      if (!o) return false;
      const age = o.age ?? 1;
      const reach = lanceAt(age);
      const { r0, r1 } = beamWidths(o.r, age);
      const from = v.set(o.from[0], o.from[1], o.from[2]);
      d.set(o.to[0] - o.from[0], o.to[1] - o.from[1], o.to[2] - o.from[2]);
      const len = d.length() || 1;
      d.divideScalar(len);
      const heat = Math.min(1, o.heat ?? 0);
      for (const [mesh, k] of [
        [core, 1],
        [halo, 3.2],
      ]) {
        mesh.position.copy(from);
        mesh.quaternion.setFromUnitVectors(Y, d);
        mesh.scale.set(1, len, 1);
        const u = mesh.material.uniforms;
        u.uT.value = time;
        u.uK.value = o.k;
        u.uLen.value = len;
        u.uR0.value = r0 * k;
        u.uR1.value = r1 * k;
        u.uReach.value = reach;
        u.uHot.value = heat;
        mesh.visible = true;
      }
      // (the current round it, once it has reached the world)
      helixMat.uniforms.uT.value = time;
      helixMat.uniforms.uK.value = o.k * smooth((age - LANCE) / 0.3) * 0.9;
      for (const h of helices) {
        h.ribbon.mesh.visible = helixMat.uniforms.uK.value > 0.01;
        if (!h.ribbon.mesh.visible) continue;
        for (let i = 0; i < HELIX_POINTS; i++) {
          const t = i / (HELIX_POINTS - 1);
          const rad = (r0 + (r1 - r0) * t) * 2.4;
          helixAt(o.from, o.to, t, h.phase + t * HELIX_TURNS * Math.PI * 2 - time * 7, rad, h.pts[i]);
        }
        h.ribbon.set(h.pts, (i) => (r0 + (r1 - r0) * (i / (HELIX_POINTS - 1))) * 0.55, eye);
      }
      // the flare at the nose, the ship's size, and its streak
      const flick = 0.85 + 0.15 * Math.sin(time * 47) * Math.sin(time * 13);
      muzzle.position.copy(from);
      muzzle.scale.setScalar(LENGTH * 0.42 * flick * chargeAt(age));
      muzzle.material.opacity = o.k;
      streak.position.copy(from);
      streak.scale.set(LENGTH * 1.8 * chargeAt(age), LENGTH * 0.08, 1);
      streak.material.opacity = 0.7 * o.k;
      muzzle.visible = streak.visible = true;
      // where it hits: once it has reached; brighter as the world heats, and a flash as it lands
      const landed = reach >= 1;
      hot.visible = glow.visible = landed;
      if (landed) {
        const land = Math.exp(-Math.max(0, age - LANCE) * 5);
        const n = [o.to[0] - o.centre[0], o.to[1] - o.centre[1], o.to[2] - o.centre[2]];
        const nl = Math.hypot(n[0], n[1], n[2]) || 1;
        for (let i = 0; i < 3; i++) n[i] /= nl;
        hot.position.set(o.to[0] + n[0] * o.r * 0.02, o.to[1] + n[1] * o.r * 0.02, o.to[2] + n[2] * o.r * 0.02);
        hot.scale.setScalar(o.r * (0.22 + 0.4 * heat + 0.6 * land) * flick);
        hot.material.color.copy(SPOT_COOL).lerp(SPOT_HOT, Math.min(1, heat * 1.6)).lerp(SPOT_BURN, Math.max(0, heat - 0.6) * 1.5);
        hot.material.opacity = o.k;
        glow.position.copy(hot.position);
        glow.scale.setScalar(o.r * (0.7 + 1.3 * heat + land));
        glow.material.color.copy(hot.material.color).multiplyScalar(0.35);
        glow.material.opacity = o.k;
        // the spray off the face, arcing back down
        debt += dt * SPRAY * (low ? 0.4 : 1) * o.k * (0.5 + heat);
        const count = Math.floor(debt);
        if (count > 0 && sparks) {
          debt -= count;
          sparks.emit({ at: [hot.position.x, hot.position.y, hot.position.z], dir: n, spread: 0.85, speed: o.r * 0.9, n: count, size: o.r * 0.032, life: 1.1, pull: o.r * 1.1, centre: o.centre });
        }
      }
      return true;
    },
    dispose() {
      group.removeFromParent();
      geo.dispose();
      coreMat.dispose();
      haloMat.dispose();
      helixMat.dispose();
      for (const h of helices) h.ribbon.dispose();
      for (const s of [muzzle, streak, hot, glow]) s.material.dispose();
    },
  };
}
