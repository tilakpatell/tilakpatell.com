// What a planet power looks like while it's on, and what a broken world
// leaves flying (play.js sets them every frame, from the act and from
// cosmos.js):
//
// - the vaporiser's beam (beam.js): lanced out from the cruiser's nose, a
//   white core in a green sheath with pulses and twisting current, a hot spot
//   on the world's face spraying sparks (sparks.js);
// - the magnet's arcs: four jumping bolts of yellow-white current from the
//   RV to the world, forked (each split again and again, and a branch off
//   it), sparks where they touch, a glow round the world they hold and one at
//   the RV;
// - the Force's hold: a blue shimmer round the world Luke has, a swirl
//   running round it, and motes lifting off its face and falling back;
// - a world's heat: its face cracking orange, then white, as it heats (a
//   gas giant's bands burning), spreading out from where the beam hits it
//   (or the side that faced a star blown), a molten pool there, and at the
//   last the whole world swelling white before it goes; in its own group so
//   it turns with it;
// - the payload: a blue-white point with a flare across it, shedding sparks,
//   and its trail, a hot core in a soft one;
// - the shards: hot rock flying, each its own lump, glowing and cooling.
//
// createRays(parent, { tier }) → { beam(o | null), arcs(o | null), hold(o | null), heat(list), payload(o | null),
//   shards(list), update(dt, camera, sunAt), clear(), dispose() }
//   beam({ from, to, centre, r, k, heat, age }) · arcs({ from, to, r, k }) (points the parent's) · hold({ group, r, k })
//   heat([{ id, group, r, heat, gas, hit }]): hit, where the heat comes from (a point the parent's), or none for all over
//   payload({ at, trail: [[x, y, z]…] }) · shards(cosmos.js's shards(): { id, pos, r, life, seed })

import * as THREE from 'three';
import { LENGTH } from '../scale';
import { createBeam } from './beam';
import { NOISE_GLSL, SURF_VERT, createRibbon, createRocks, spotTexture } from './glow';
import { createSparks } from './sparks';

const ARCS = 4;
const ARC_POINTS = 33; // (2⁵ + 1: a bolt split in halves five times)
const FORK_POINTS = 9; // (2³ + 1)
const TRAIL = 28;
const SHARDS = 28;
const HEATS = 4;
const SHARD_LIFE = 150; // (cosmos.js's: a shard cools over its first SHARD_COOL seconds)
const SHARD_COOL = 30;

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
  float s2 = vSide * vSide;
  float c = exp(-s2 * 4.0) * vAlong * vAlong + exp(-s2 * 40.0) * pow(vAlong, 5.0) * 1.6;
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
  // (a swirl running round it: the noise turned about its axis as time goes)
  float c = cos(uT * 0.7);
  float s = sin(uT * 0.7);
  vec3 q = vec3(vP.x * c - vP.z * s, vP.y, vP.x * s + vP.z * c);
  float swirl = smoothstep(0.52, 0.8, fbm3(q * vec3(2.0, 6.0, 2.0)));
  float a = (rim * rim * 1.4 + ripple * 0.1 + swirl * (0.12 + rim * 0.7)) * uK * smoothstep(0.0, 0.25, 1.0 - rim);
  gl_FragColor = vec4(vec3(0.35, 0.75, 2.2) * a + vec3(0.9, 1.3, 2.4) * swirl * rim * rim * uK * 0.5 * smoothstep(0.0, 0.25, 1.0 - rim), 1.0);
}`;
// a world's heat: its face cracked, glowing through, orange to white with the heat; a giant's bands burning
// (uHit: where the heat comes from, in the world's own axes, uHitK 1 when there is one: the heat spreads from
// there over the face as it rises, a molten pool at its heart; at the last, the whole world white and throbbing)
const HEAT_FRAG = `
uniform float uT;
uniform float uHeat;
uniform float uGas;
uniform vec3 uHit;
uniform float uHitK;
varying vec3 vP;
varying vec3 vN;
varying vec3 vV;
${NOISE_GLSL}
void main() {
  vec3 p = normalize(vP);
  float h = uHeat;
  float ang = acos(clamp(dot(p, normalize(uHit)), -1.0, 1.0));
  float reach = mix(3.3, 0.35 + h * 3.2, uHitK);
  float edge = fbm3(p * 3.0 + vec3(uT * 0.1)) * 0.6;
  float near = 1.0 - smoothstep(reach * 0.55, reach + edge, ang);
  float pool = exp(-ang * ang / (0.012 + h * 0.06)) * uHitK;
  // (cracks: where the noise crosses its middle, wider as it heats and nearer the hit)
  float n = fbm3(p * 5.0 + vec3(0.0, uT * 0.05, 0.0));
  float crack = 1.0 - smoothstep(0.0, 0.025 + h * 0.06 + pool * 0.08, abs(n - 0.5));
  float bands = fbm3(vec3(p.x * 2.0, p.y * 14.0 + uT * 0.4, p.z * 2.0));
  float burn = mix(crack, smoothstep(0.45, 0.8, bands), uGas);
  float rim = 1.0 - abs(dot(normalize(vN), normalize(vV)));
  vec3 hot = mix(vec3(1.2, 0.18, 0.02), vec3(3.6, 2.6, 1.4), smoothstep(0.55, 1.0, h));
  float a = h * h * (burn * 2.2 + 0.25) * near + rim * rim * 1.2 * h * h * h;
  float crit = smoothstep(0.86, 1.0, h) * (0.75 + 0.25 * sin(uT * 28.0));
  vec3 col = hot * a + vec3(4.0, 3.2, 2.2) * pool * (0.4 + 1.6 * h) * (0.8 + 0.2 * sin(uT * 37.0 + n * 9.0));
  col += vec3(3.6, 3.2, 2.7) * crit * (0.35 + 0.9 * rim);
  gl_FragColor = vec4(col, 1.0);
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
const c3 = new THREE.Vector3();
// (a bolt between two points, its middle pushed off the line, then each half's, and so on: lightning's shape;
// env(t) how far it may stray `t` along, 0…1: the magnet's held straight near the RV, where the camera is close)
function bolt(pts, from, to, rough, side1, side2, env = () => 1) {
  const n = pts.length - 1;
  for (let j = 0; j < 3; j++) {
    pts[0][j] = from[j];
    pts[n][j] = to[j];
  }
  for (let step = n; step > 1; step >>= 1) {
    const amp = rough * (step / n);
    for (let i = step >> 1; i < n; i += step) {
      const a = pts[i - (step >> 1)];
      const b = pts[i + (step >> 1)];
      const k = amp * env(i / n);
      const x = (Math.random() - 0.5) * k;
      const y = (Math.random() - 0.5) * k;
      for (let j = 0; j < 3; j++) pts[i][j] = (a[j] + b[j]) / 2 + side1[j] * x + side2[j] * y;
    }
  }
}

export function createRays(parent, { tier = 'mid' } = {}) {
  const low = tier === 'low';
  const group = new THREE.Group();
  group.name = 'cataclysm-rays';
  parent.add(group);
  const spot = spotTexture();
  const sphere = new THREE.SphereGeometry(1, 64, 40);
  let time = 0;

  // ── the beam, and the sparks it sprays ──
  const sparks = createSparks(group, { most: low ? 90 : 220, tint: [1, 3.2, 1.2] });
  const zaps = createSparks(group, { most: low ? 60 : 160, tint: [3.2, 2.8, 0.9] }); // (the magnet's, where its arcs touch)
  const motes = createSparks(group, { most: low ? 70 : 200, tint: [1.4, 2.4, 4.2] }); // (the Force's, and the payload's)
  let moteDebt = 0;
  const beamFx = createBeam(group, { spot, sparks, tier });
  let beamOn = false;
  const sprite = (colour) => new THREE.Sprite(add(new THREE.SpriteMaterial({ map: spot, color: colour })));
  // ── the arcs ──
  const arcMats = [];
  const arcs = Array.from({ length: ARCS }, () => {
    const mat = add(new THREE.ShaderMaterial({ uniforms: { uColour: { value: new THREE.Color(2.2, 1.7, 0.4) }, uK: { value: 0 } }, vertexShader: RIBBON_VERT, fragmentShader: ARC_FRAG, side: THREE.DoubleSide }));
    arcMats.push(mat);
    return { ribbon: createRibbon(ARC_POINTS, mat), fork: createRibbon(FORK_POINTS, mat), seed: Math.random() * 100, pts: Array.from({ length: ARC_POINTS }, () => [0, 0, 0]), forkPts: Array.from({ length: FORK_POINTS }, () => [0, 0, 0]), next: 0, flick: 1 };
  });
  const field = sprite(new THREE.Color(1.6, 1.3, 0.35));
  const plug = sprite(new THREE.Color(1.6, 1.35, 0.5)); // (the arcs' root, at the RV)
  // ── the hold ──
  const holdMat = add(new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uK: { value: 0 } }, vertexShader: SURF_VERT, fragmentShader: HOLD_FRAG }));
  const holdShell = new THREE.Mesh(sphere, holdMat);
  // ── the heat ──
  const heats = Array.from({ length: HEATS }, () => {
    const mat = add(new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uHeat: { value: 0 }, uGas: { value: 0 }, uHit: { value: new THREE.Vector3(0, 1, 0) }, uHitK: { value: 0 } }, vertexShader: SURF_VERT, fragmentShader: HEAT_FRAG }));
    return { id: null, mesh: new THREE.Mesh(sphere, mat), mat, fresh: true };
  });
  // ── the payload ──
  const payloadDot = sprite(new THREE.Color(2.2, 3, 4));
  const payloadFlare = sprite(new THREE.Color(1.1, 1.8, 3.2));
  const payloadHalo = sprite(new THREE.Color(0.5, 0.9, 1.8));
  const trailMat = add(new THREE.ShaderMaterial({ uniforms: { uColour: { value: new THREE.Color(0.9, 1.5, 2.6) } }, vertexShader: RIBBON_VERT, fragmentShader: TRAIL_FRAG, side: THREE.DoubleSide }));
  const trail = createRibbon(TRAIL, trailMat);
  // ── the shards ──
  const shardRocks = createRocks(SHARDS, { tier });
  const shardMesh = shardRocks.mesh;
  const shardMat = shardRocks.material;
  const shardGlows = Array.from({ length: SHARDS }, () => sprite(new THREE.Color(3, 1.4, 0.5)));

  for (const o of [field, plug, payloadDot, payloadFlare, payloadHalo, trail.mesh, shardMesh, ...shardGlows, ...arcs.flatMap((a) => [a.ribbon.mesh, a.fork.mesh])]) {
    o.visible = false;
    group.add(o);
  }
  holdShell.visible = false;

  let shardList = [];
  let shownShards = 0;
  let sunAtFn = null;
  let held = null; // (the Force's: { group, r, k })

  return {
    beam(o) {
      beamFx.set(o);
    },
    arcs(o) {
      if (!o) {
        for (const a of arcs) a.ribbon.mesh.visible = a.fork.mesh.visible = false;
        field.visible = plug.visible = false;
        return;
      }
      for (const a of arcs) {
        a.from = o.from;
        a.to = o.to;
        a.centre = o.centre;
        a.r = o.r;
        a.k = o.k;
        a.ribbon.mesh.visible = a.fork.mesh.visible = o.k > 0.01;
      }
      field.position.set(o.centre[0], o.centre[1], o.centre[2]);
      field.scale.setScalar(o.r * 2.6);
      field.material.opacity = 0.2 * o.k;
      field.visible = o.k > 0.01;
      plug.position.set(o.from[0], o.from[1], o.from[2]);
      plug.material.opacity = 0.7 * o.k;
      plug.visible = o.k > 0.01;
    },
    hold(o) {
      if (!o) {
        holdShell.visible = false;
        holdShell.removeFromParent();
        held = null;
        return;
      }
      held = o;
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
        if (h.id !== o.id) h.fresh = true;
        h.id = o.id;
        if (h.mesh.parent !== o.group) o.group.add(h.mesh);
        // (where it's heated from, in the world's own axes; kept once the beam is off, so the heat stays where it was)
        if (o.hit) {
          parent.updateWorldMatrix(true, false);
          o.group.updateWorldMatrix(true, false);
          h.mat.uniforms.uHit.value.copy(o.group.worldToLocal(parent.localToWorld(v.set(o.hit[0], o.hit[1], o.hit[2])))).normalize();
          h.mat.uniforms.uHitK.value = 1;
        } else if (h.fresh) h.mat.uniforms.uHitK.value = 0;
        h.fresh = false;
        // (swelling a little as it goes white, at the last)
        h.mesh.scale.setScalar(o.r * (1.006 + Math.max(0, o.heat - 0.86) * 0.35));
        h.mat.uniforms.uHeat.value = o.heat;
        h.mat.uniforms.uGas.value = o.gas ? 1 : 0;
        h.mesh.visible = o.heat > 0.02;
      }
      for (const h of heats) {
        if (h.used) continue;
        h.id = null;
        h.fresh = true;
        h.mesh.visible = false;
        h.mesh.removeFromParent();
      }
    },
    payload(o) {
      if (!o) {
        payloadDot.visible = payloadFlare.visible = payloadHalo.visible = trail.mesh.visible = false;
        return;
      }
      const flick = 1 + 0.25 * Math.sin(time * 30) * Math.sin(time * 11);
      payloadDot.position.set(o.at[0], o.at[1], o.at[2]);
      payloadDot.scale.setScalar(1.6 * flick);
      payloadFlare.position.copy(payloadDot.position);
      payloadFlare.scale.set(7 * flick, 0.32, 1);
      payloadHalo.position.copy(payloadDot.position);
      payloadHalo.scale.setScalar(5.5);
      payloadDot.visible = payloadFlare.visible = payloadHalo.visible = true;
      // (shedding sparks behind it as it goes)
      const prev = o.trail.length > 1 ? o.trail[o.trail.length - 2] : null;
      if (prev) {
        const back = [prev[0] - o.at[0], prev[1] - o.at[1], prev[2] - o.at[2]];
        const bl = Math.hypot(back[0], back[1], back[2]) || 1;
        motes.emit({ at: o.at, dir: [back[0] / bl, back[1] / bl, back[2] / bl], spread: 0.5, speed: 6, n: low ? 1 : 2, size: 0.12, life: 0.7 });
      }
      trail.mesh.visible = o.trail.length > 1;
      trail.points = o.trail;
    },
    shards(list) {
      shardList = list;
    },
    update(dt, camera, sunAt = null) {
      time += dt;
      sunAtFn = sunAt;
      holdMat.uniforms.uT.value = time;
      for (const h of heats) h.mat.uniforms.uT.value = time;
      parent.updateWorldMatrix(true, false);
      // the eye in the parent's frame, for the ribbons to face it
      eye.setFromMatrixPosition(camera.matrixWorld);
      parent.worldToLocal(eye);
      beamOn = beamFx.update(dt, eye);
      // the Force's motes: lifted off the world's face, falling back as they cool
      if (held && held.k > 0.05) {
        held.group.getWorldPosition(c3);
        parent.worldToLocal(c3);
        const centre = [c3.x, c3.y, c3.z];
        const r = held.r;
        moteDebt += dt * (low ? 18 : 45) * held.k;
        const count = Math.floor(moteDebt);
        if (count > 0) {
          moteDebt -= count;
          for (let k = 0; k < count; k++) {
            const u = Math.random() * 2 - 1;
            const ang = Math.random() * Math.PI * 2;
            const sq = Math.sqrt(1 - u * u);
            const way = [sq * Math.cos(ang), u, sq * Math.sin(ang)];
            motes.emit({ at: [centre[0] + way[0] * r * 1.03, centre[1] + way[1] * r * 1.03, centre[2] + way[2] * r * 1.03], dir: way, spread: 0.6, speed: r * 0.22, n: 1, size: r * 0.011, life: 2.4, pull: r * 0.16, centre });
          }
        }
      }
      const sparking = sparks.update(dt);
      const zapping = zaps.update(dt);
      const moting = motes.update(dt);
      // the arcs: each a forked bolt from the RV to the world, jumping a few times a second, sparks where it lands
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
          // (each lands somewhere its own on the world's near face)
          const spread = a.r * 0.55;
          const land = [to.x + (u.x * (Math.random() - 0.5) + side2.x * (Math.random() - 0.5)) * spread, to.y + (u.y * (Math.random() - 0.5) + side2.y * (Math.random() - 0.5)) * spread, to.z + (u.z * (Math.random() - 0.5) + side2.z * (Math.random() - 0.5)) * spread];
          bolt(a.pts, [from.x, from.y, from.z], land, len * 0.09, u.toArray(), side2.toArray(), (t) => Math.min(1, t * 2.5));
          // (and a fork off it, from somewhere along its way, out to one side)
          const at = a.pts[8 + Math.floor(Math.random() * 16)];
          const off = len * 0.12;
          const end = [at[0] + (land[0] - at[0]) * 0.35 + (u.x * (Math.random() - 0.5) + side2.x * (Math.random() - 0.5)) * off * 2, at[1] + (land[1] - at[1]) * 0.35 + (u.y * (Math.random() - 0.5) + side2.y * (Math.random() - 0.5)) * off * 2, at[2] + (land[2] - at[2]) * 0.35 + (u.z * (Math.random() - 0.5) + side2.z * (Math.random() - 0.5)) * off * 2];
          bolt(a.forkPts, at, end, off * 0.6, u.toArray(), side2.toArray());
          a.flick = 0.6 + Math.random() * 0.6;
          if (a.centre) {
            const n = [land[0] - a.centre[0], land[1] - a.centre[1], land[2] - a.centre[2]];
            const nl = Math.hypot(n[0], n[1], n[2]) || 1;
            zaps.emit({ at: land, dir: [n[0] / nl, n[1] / nl, n[2] / nl], spread: 0.9, speed: a.r * 0.5, n: low ? 2 : 5, size: a.r * 0.014, life: 0.6, pull: a.r * 0.6, centre: a.centre });
          }
        }
        const r = a.r;
        a.ribbon.set(a.pts, (i) => 0.08 + (i / (ARC_POINTS - 1)) * Math.max(0.4, r * 0.025), eye);
        a.fork.set(a.forkPts, (i) => (0.06 + Math.max(0.3, r * 0.015) * 0.5) * (1 - i / FORK_POINTS), eye);
        a.ribbon.mesh.material.uniforms.uK.value = a.k * a.flick;
      }
      // (the ship's size, never the world's: the chase camera sits a ship's length behind it)
      plug.scale.setScalar(LENGTH * 0.22 * (0.85 + 0.3 * Math.random()));
      if (trail.mesh.visible && trail.points) trail.set(trail.points, (i) => 0.05 + (i / (TRAIL - 1)) * 0.6, eye);
      // the shards: where the physics has them, tumbling, cooling over their first half-minute
      let n = 0;
      for (const sh of shardList) {
        if (n >= SHARDS) break;
        const age = SHARD_LIFE - sh.life;
        const heat = Math.max(0.05, 1 - age / SHARD_COOL);
        const spin = (sh.seed % 1000) / 1000;
        q.setFromAxisAngle(u.set(Math.sin(spin * 9), Math.cos(spin * 7), Math.sin(spin * 5)).normalize(), age * (0.4 + spin));
        // (each its own shape: stretched by its seed)
        shardRocks.set(n, m4.compose(v.set(sh.pos[0], sh.pos[1], sh.pos[2]), q, s3.set(sh.r * (1.7 + spin * 0.7), sh.r * (1.2 + ((spin * 7) % 1) * 0.6), sh.r * (1.6 + ((spin * 13) % 1) * 0.5))), heat);
        const g = shardGlows[n];
        g.position.copy(v);
        g.scale.setScalar(sh.r * (3 + 5 * heat));
        g.material.opacity = 0.25 + 0.75 * heat;
        g.visible = true;
        n++;
      }
      // The unused slots started empty. Clear only those vacated this frame.
      for (let i = n; i < shownShards; i++) {
        shardRocks.set(i, m4.makeScale(0, 0, 0));
        shardGlows[i].visible = false;
      }
      shownShards = n;
      shardMesh.visible = n > 0;
      // A commit asks for all three models. Nothing to send on an empty flight.
      if (n) shardRocks.commit();
      if (n && sunAtFn) {
        const first = shardList[0];
        const sun = sunAtFn(first.pos);
        if (sun) shardMat.uniforms.uSun.value.set(sun[0] - first.pos[0], sun[1] - first.pos[1], sun[2] - first.pos[2]).normalize().transformDirection(parent.matrixWorld);
      }
      return beamOn || sparking || zapping || moting || field.visible || holdShell.visible || payloadDot.visible || n > 0 || heats.some((h) => h.mesh.visible);
    },
    clear() {
      this.beam(null);
      this.arcs(null);
      this.hold(null);
      this.heat([]);
      this.payload(null);
      sparks.clear();
      zaps.clear();
      motes.clear();
      shardList = [];
    },
    dispose() {
      this.clear();
      group.removeFromParent();
      sphere.dispose();
      beamFx.dispose();
      sparks.dispose();
      zaps.dispose();
      motes.dispose();
      for (const m of arcMats) m.dispose();
      for (const a of arcs) {
        a.ribbon.dispose();
        a.fork.dispose();
      }
      holdMat.dispose();
      for (const h of heats) h.mat.dispose();
      trail.dispose();
      trailMat.dispose();
      shardRocks.dispose();
      for (const o of [field, plug, payloadDot, payloadFlare, payloadHalo, ...shardGlows]) o.material.dispose();
    },
  };
}
