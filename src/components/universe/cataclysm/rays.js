// What a planet power looks like while it's on, and what a broken world
// leaves flying (play.js sets them every frame, from the act and from
// cosmos.js):
//
// - the vaporiser's beam: green, white at its core, flowing from the cruiser's
//   nose to the world's face, where it boils (a small flare at the nose,
//   sized to the ship, never the world);
// - the magnet's arcs: four jumping ribbons of yellow-white current from
//   the RV to the world, and a glow round the world they hold;
// - the Force's hold: a blue shimmer round the world Luke has;
// - a world's heat: its face cracking orange, then white, as it heats (a
//   gas giant's bands burning), in its own group so it turns with it;
// - the payload: a blue-white point and its trail;
// - the shards: hot rock flying, each its own lump, glowing and cooling.
//
// createRays(parent, { tier }) → { beam(o | null), arcs(o | null), hold(o | null), heat(list), payload(o | null),
//   shards(list), update(dt, camera, sunAt), clear(), dispose() }
//   beam({ from, to, r, k }) · arcs({ from, to, r, k }) (points the parent's) · hold({ group, r, k }) · heat([{ id, group, r, heat, gas }])
//   payload({ at, trail: [[x, y, z]…] }) · shards(cosmos.js's shards(): { id, pos, r, life, seed })

import * as THREE from 'three';
import { NOISE_GLSL, SURF_VERT, createRibbon, rockGeometry, rockMaterial, spotTexture } from './glow';

const ARCS = 4;
const ARC_POINTS = 22;
const TRAIL = 28;
const SHARDS = 28;
const HEATS = 4;
const SHARD_LIFE = 150; // (cosmos.js's: a shard cools over its first SHARD_COOL seconds)
const SHARD_COOL = 30;

const BEAM_VERT = `
uniform float uR0;
uniform float uR1;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
void main() {
  vUv = uv;
  float w = mix(uR0, uR1, uv.y);
  vec3 p = vec3(position.x * w, position.y, position.z * w);
  vN = normalize(normalMatrix * vec3(position.x, 0.0, position.z));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const BEAM_FRAG = `
uniform float uT;
uniform float uK;
uniform float uLen;
uniform vec3 uColour;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
${NOISE_GLSL}
void main() {
  float f = abs(dot(normalize(vN), normalize(vV)));
  float flow = noise3(vec3(vUv.x * 6.0, vUv.y * uLen * 0.08 - uT * 9.0, uT));
  float core = pow(f, 7.0) * 3.5;
  float glow = pow(f, 1.6) * (0.55 + 0.9 * flow);
  vec3 col = (vec3(1.0) * core + uColour * glow) * uK;
  gl_FragColor = vec4(col, 1.0);
}`;
const ARC_FRAG = `
uniform vec3 uColour;
uniform float uK;
varying float vSide;
varying float vAlong;
void main() {
  float c = exp(-vSide * vSide * 5.0);
  float core = exp(-vSide * vSide * 40.0);
  float ends = smoothstep(0.0, 0.06, vAlong) * smoothstep(1.0, 0.94, vAlong);
  gl_FragColor = vec4((uColour * c + vec3(1.6) * core) * uK * ends, 1.0);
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
const TRAIL_FRAG = `
uniform vec3 uColour;
varying float vSide;
varying float vAlong;
void main() {
  float c = exp(-vSide * vSide * 4.0) * vAlong * vAlong;
  gl_FragColor = vec4(uColour * c, 1.0);
}`;
// the Force's hold: a blue shimmer, brightest at the rim, rippling
const HOLD_FRAG = `
uniform float uT;
uniform float uK;
varying vec3 vP;
varying vec3 vN;
varying vec3 vV;
${NOISE_GLSL}
void main() {
  float rim = 1.0 - abs(dot(normalize(vN), normalize(vV)));
  float ripple = 0.5 + 0.5 * sin(fbm3(vP * 3.0 + vec3(uT * 0.6)) * 12.0 - uT * 3.0);
  float a = (rim * rim * 1.4 + ripple * 0.12) * uK;
  gl_FragColor = vec4(vec3(0.35, 0.75, 2.2) * a, 1.0);
}`;
// a world's heat: its face cracked, glowing through, orange to white with the heat; a giant's bands burning
const HEAT_FRAG = `
uniform float uT;
uniform float uHeat;
uniform float uGas;
varying vec3 vP;
varying vec3 vN;
varying vec3 vV;
${NOISE_GLSL}
void main() {
  vec3 p = normalize(vP);
  float h = uHeat;
  // (cracks: where the noise crosses its middle, wider as it heats)
  float n = fbm3(p * 5.0 + vec3(0.0, uT * 0.05, 0.0));
  float crack = 1.0 - smoothstep(0.0, 0.025 + h * 0.06, abs(n - 0.5));
  float bands = fbm3(vec3(p.x * 2.0, p.y * 14.0 + uT * 0.4, p.z * 2.0));
  float burn = mix(crack, smoothstep(0.45, 0.8, bands), uGas);
  float rim = 1.0 - abs(dot(normalize(vN), normalize(vV)));
  vec3 hot = mix(vec3(1.2, 0.18, 0.02), vec3(3.6, 2.6, 1.4), smoothstep(0.55, 1.0, h));
  float a = h * h * (burn * 2.2 + 0.25 + rim * rim * 1.2 * h);
  gl_FragColor = vec4(hot * a, 1.0);
}`;

const add = (mat) => {
  mat.blending = THREE.AdditiveBlending;
  mat.depthWrite = false;
  mat.transparent = true;
  mat.toneMapped = false;
  return mat;
};
const Y = new THREE.Vector3(0, 1, 0);
const v = new THREE.Vector3();
const w = new THREE.Vector3();
const u = new THREE.Vector3();
const eye = new THREE.Vector3();
const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const s3 = new THREE.Vector3();

export function createRays(parent, { tier = 'mid' } = {}) {
  const low = tier === 'low';
  const group = new THREE.Group();
  group.name = 'cataclysm-rays';
  parent.add(group);
  const spot = spotTexture();
  const sphere = new THREE.SphereGeometry(1, 64, 40);
  let time = 0;

  // ── the beam ──
  const beamGeo = new THREE.CylinderGeometry(1, 1, 1, 20, 24, true).translate(0, 0.5, 0);
  const beamMat = add(new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uK: { value: 0 }, uLen: { value: 1 }, uR0: { value: 0.1 }, uR1: { value: 1 }, uColour: { value: new THREE.Color(0.45, 2.4, 0.5) } }, vertexShader: BEAM_VERT, fragmentShader: BEAM_FRAG, side: THREE.DoubleSide }));
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.frustumCulled = false;
  const sprite = (colour) => new THREE.Sprite(add(new THREE.SpriteMaterial({ map: spot, color: colour })));
  const muzzle = sprite(new THREE.Color(1.2, 3, 1.1));
  const boil = sprite(new THREE.Color(2.4, 3.2, 1.4));
  // ── the arcs ──
  const arcMats = [];
  const arcs = Array.from({ length: ARCS }, () => {
    const mat = add(new THREE.ShaderMaterial({ uniforms: { uColour: { value: new THREE.Color(2.2, 1.7, 0.4) }, uK: { value: 0 } }, vertexShader: RIBBON_VERT, fragmentShader: ARC_FRAG, side: THREE.DoubleSide }));
    arcMats.push(mat);
    return { ribbon: createRibbon(ARC_POINTS, mat), seed: Math.random() * 100, pts: Array.from({ length: ARC_POINTS }, () => [0, 0, 0]), next: 0 };
  });
  const field = sprite(new THREE.Color(1.6, 1.3, 0.35));
  // ── the hold ──
  const holdMat = add(new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uK: { value: 0 } }, vertexShader: SURF_VERT, fragmentShader: HOLD_FRAG }));
  const holdShell = new THREE.Mesh(sphere, holdMat);
  // ── the heat ──
  const heats = Array.from({ length: HEATS }, () => {
    const mat = add(new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uHeat: { value: 0 }, uGas: { value: 0 } }, vertexShader: SURF_VERT, fragmentShader: HEAT_FRAG }));
    return { id: null, mesh: new THREE.Mesh(sphere, mat), mat };
  });
  // ── the payload ──
  const payloadDot = sprite(new THREE.Color(2.2, 3, 4));
  const trailMat = add(new THREE.ShaderMaterial({ uniforms: { uColour: { value: new THREE.Color(0.9, 1.5, 2.6) } }, vertexShader: RIBBON_VERT, fragmentShader: TRAIL_FRAG, side: THREE.DoubleSide }));
  const trail = createRibbon(TRAIL, trailMat);
  // ── the shards ──
  const shardMat = rockMaterial();
  const shardGeo = rockGeometry(low ? 1 : 2).clone();
  const shardHeat = new THREE.InstancedBufferAttribute(new Float32Array(SHARDS), 1);
  shardGeo.setAttribute('aHeat', shardHeat);
  const shardMesh = new THREE.InstancedMesh(shardGeo, shardMat, SHARDS);
  shardMesh.frustumCulled = false;
  const shardGlows = Array.from({ length: SHARDS }, () => sprite(new THREE.Color(3, 1.4, 0.5)));

  for (const o of [beam, muzzle, boil, field, payloadDot, trail.mesh, shardMesh, ...shardGlows, ...arcs.map((a) => a.ribbon.mesh)]) {
    o.visible = false;
    group.add(o);
  }
  holdShell.visible = false;

  const toV = (p) => w.set(p[0], p[1], p[2]);
  let shardList = [];
  let sunAtFn = null;

  return {
    beam(o) {
      if (!o) {
        beam.visible = muzzle.visible = boil.visible = false;
        return;
      }
      const from = v.set(o.from[0], o.from[1], o.from[2]);
      const to = toV(o.to);
      const d = to.clone().sub(from);
      const len = d.length();
      beam.position.copy(from);
      beam.quaternion.setFromUnitVectors(Y, d.normalize());
      beam.scale.set(1, len, 1);
      beamMat.uniforms.uR0.value = 0.05;
      beamMat.uniforms.uR1.value = Math.max(0.6, o.r * 0.05);
      beamMat.uniforms.uLen.value = len;
      beamMat.uniforms.uK.value = o.k;
      muzzle.position.copy(from);
      muzzle.scale.setScalar(0.7 + 0.2 * Math.sin(time * 40));
      muzzle.material.opacity = o.k;
      boil.position.copy(to);
      boil.scale.setScalar(o.r * (0.35 + 0.08 * Math.sin(time * 23)) * (0.6 + 0.6 * (o.heat ?? 0)));
      boil.material.opacity = o.k;
      beam.visible = muzzle.visible = boil.visible = o.k > 0.01;
    },
    arcs(o) {
      if (!o) {
        for (const a of arcs) a.ribbon.mesh.visible = false;
        field.visible = false;
        return;
      }
      for (const a of arcs) {
        a.from = o.from;
        a.to = o.to;
        a.r = o.r;
        a.k = o.k;
        a.ribbon.mesh.visible = o.k > 0.01;
      }
      field.position.set(o.centre[0], o.centre[1], o.centre[2]);
      field.scale.setScalar(o.r * 3.2);
      field.material.opacity = 0.35 * o.k;
      field.visible = o.k > 0.01;
    },
    hold(o) {
      if (!o) {
        holdShell.visible = false;
        holdShell.removeFromParent();
        return;
      }
      if (holdShell.parent !== o.group) o.group.add(holdShell);
      holdShell.scale.setScalar(o.r * 1.14);
      holdMat.uniforms.uK.value = o.k;
      holdShell.visible = true;
    },
    // the worlds hot now, the hottest first: a shell each, in its own group
    heat(list) {
      for (const h of heats) h.used = false;
      for (const o of list.slice(0, HEATS)) {
        let h = heats.find((x) => x.id === o.id) ?? heats.find((x) => !x.used && !list.some((y) => y.id === x.id));
        if (!h) continue;
        h.used = true;
        h.id = o.id;
        if (h.mesh.parent !== o.group) o.group.add(h.mesh);
        h.mesh.scale.setScalar(o.r * 1.006);
        h.mat.uniforms.uHeat.value = o.heat;
        h.mat.uniforms.uGas.value = o.gas ? 1 : 0;
        h.mesh.visible = o.heat > 0.02;
      }
      for (const h of heats) {
        if (h.used) continue;
        h.id = null;
        h.mesh.visible = false;
        h.mesh.removeFromParent();
      }
    },
    payload(o) {
      if (!o) {
        payloadDot.visible = trail.mesh.visible = false;
        return;
      }
      payloadDot.position.set(o.at[0], o.at[1], o.at[2]);
      payloadDot.scale.setScalar(1.6 + 0.4 * Math.sin(time * 30));
      payloadDot.visible = true;
      trail.mesh.visible = o.trail.length > 1;
      trail.points = o.trail;
    },
    shards(list) {
      shardList = list;
    },
    update(dt, camera, sunAt = null) {
      time += dt;
      sunAtFn = sunAt;
      beamMat.uniforms.uT.value = time;
      holdMat.uniforms.uT.value = time;
      for (const h of heats) h.mat.uniforms.uT.value = time;
      parent.updateWorldMatrix(true, false);
      // the eye in the parent's frame, for the ribbons to face it
      eye.setFromMatrixPosition(camera.matrixWorld);
      parent.worldToLocal(eye);
      // the arcs: each a jagged line from the RV to the world, jumping a few times a second
      for (const a of arcs) {
        if (!a.ribbon.mesh.visible) continue;
        a.next -= dt;
        if (a.next <= 0) {
          a.next = 0.05 + Math.random() * 0.08;
          const from = v.set(a.from[0], a.from[1], a.from[2]);
          const to = w.set(a.to[0], a.to[1], a.to[2]);
          const d = to.clone().sub(from);
          const len = d.length();
          d.normalize();
          u.crossVectors(d, Y);
          if (u.lengthSq() < 1e-6) u.set(1, 0, 0);
          u.normalize();
          const side2 = new THREE.Vector3().crossVectors(d, u);
          const sway = len * 0.08;
          const phase = Math.random() * 6.28;
          for (let i = 0; i < ARC_POINTS; i++) {
            const t = i / (ARC_POINTS - 1);
            const env = Math.sin(t * Math.PI);
            const jag = (Math.random() - 0.5) * len * 0.035 * env;
            const bow = Math.sin(t * Math.PI) * sway * Math.sin(phase + a.seed);
            const ox = u.x * (bow + jag) + side2.x * (Math.random() - 0.5) * len * 0.03 * env;
            const oy = u.y * (bow + jag) + side2.y * (Math.random() - 0.5) * len * 0.03 * env;
            const oz = u.z * (bow + jag) + side2.z * (Math.random() - 0.5) * len * 0.03 * env;
            a.pts[i][0] = from.x + (to.x - from.x) * t + ox;
            a.pts[i][1] = from.y + (to.y - from.y) * t + oy;
            a.pts[i][2] = from.z + (to.z - from.z) * t + oz;
          }
          a.flick = 0.6 + Math.random() * 0.6;
        }
        const r = a.r;
        a.ribbon.set(a.pts, (i) => 0.08 + (i / (ARC_POINTS - 1)) * Math.max(0.4, r * 0.025), eye);
        a.ribbon.mesh.material.uniforms.uK.value = a.k * a.flick;
      }
      if (trail.mesh.visible && trail.points) trail.set(trail.points, (i) => 0.05 + (i / (TRAIL - 1)) * 0.6, eye);
      // the shards: where the physics has them, tumbling, cooling over their first half-minute
      let n = 0;
      for (const sh of shardList) {
        if (n >= SHARDS) break;
        const age = SHARD_LIFE - sh.life;
        const heat = Math.max(0.05, 1 - age / SHARD_COOL);
        const spin = (sh.seed % 1000) / 1000;
        q.setFromAxisAngle(u.set(Math.sin(spin * 9), Math.cos(spin * 7), Math.sin(spin * 5)).normalize(), age * (0.4 + spin));
        shardMesh.setMatrixAt(n, m4.compose(v.set(sh.pos[0], sh.pos[1], sh.pos[2]), q, s3.setScalar(sh.r * 2)));
        shardHeat.array[n] = heat;
        const g = shardGlows[n];
        g.position.copy(v);
        g.scale.setScalar(sh.r * (3 + 5 * heat));
        g.material.opacity = 0.25 + 0.75 * heat;
        g.visible = true;
        n++;
      }
      for (let i = n; i < SHARDS; i++) {
        shardMesh.setMatrixAt(i, m4.makeScale(0, 0, 0));
        shardGlows[i].visible = false;
      }
      shardMesh.count = SHARDS;
      shardMesh.visible = n > 0;
      shardMesh.instanceMatrix.needsUpdate = true;
      shardHeat.needsUpdate = true;
      if (n && sunAtFn) {
        const first = shardList[0];
        const sun = sunAtFn(first.pos);
        if (sun) shardMat.uniforms.uSun.value.set(sun[0] - first.pos[0], sun[1] - first.pos[1], sun[2] - first.pos[2]).normalize().transformDirection(parent.matrixWorld);
      }
      return beam.visible || field.visible || holdShell.visible || payloadDot.visible || n > 0 || heats.some((h) => h.mesh.visible);
    },
    clear() {
      this.beam(null);
      this.arcs(null);
      this.hold(null);
      this.heat([]);
      this.payload(null);
      shardList = [];
    },
    dispose() {
      this.clear();
      group.removeFromParent();
      sphere.dispose();
      beamGeo.dispose();
      beamMat.dispose();
      for (const m of arcMats) m.dispose();
      for (const a of arcs) a.ribbon.dispose();
      holdMat.dispose();
      for (const h of heats) h.mat.dispose();
      trail.dispose();
      trailMat.dispose();
      shardGeo.dispose();
      shardMat.dispose();
      for (const o of [muzzle, boil, field, payloadDot, ...shardGlows]) o.material.dispose();
    },
  };
}
