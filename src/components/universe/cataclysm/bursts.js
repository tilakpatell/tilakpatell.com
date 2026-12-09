// What a blow to a world looks like, once: the planet powers' and the
// physics' bursts (cosmos.js's events, play.js's hand). Each is a few parts
// out of one slot, made once and reused, so a burst costs a few draws while
// it plays and nothing after:
//
// - impact: a flash where it hit, a shock front that runs round the world's
//   face from there, a fireball (crashBits.js's billowing puffs), the dust
//   thrown up in the world's colour and rock thrown out that arcs back down
//   onto it, glowing and cooling as it falls. It rides the world it hit
//   (in its group, so a loose world carries it on), and is sized in its radii.
// - shatter: a world broken: a flash, a shock wave out from it, a ring out
//   along its middle, a fireball and a cloud from its heart, its rock flung
//   out in a shell, great chunks of it drifting apart and glowing along their
//   breaks as they cool, and embers (sparks.js) thrown from its heart.
// - vapour: a world boiled away: a flash, a shock wave, a shell of glowing
//   gas that swells and cools slowly to smoke, a ring, a fireball, molten
//   rock and a storm of embers.
// (and an impact sprays sparks off the face where it hit)
// - swallow: a star taking a world (or a shard): a flare off its face, a
//   wave across it and a ring of plasma thrown up.
//
// createBursts(parent, { tier }) → { impact(o), shatter(o), vapour(o), swallow(o), update(dt, camera, sunAt) → busy, clear(), dispose() }
//   points are parent's (the map's); o.group: the struck body's group, if it's built (the burst rides it)
//   impact({ group?, centre, n, r, size, fam, colour, big })   centre: the world's middle; n: the way out to where it hit
//   shatter({ centre, r, fam, colour, vel }) · vapour({ centre, r, fam, colour, vel, nova }) · swallow({ starAt, starR, n, r, shard })
//   (vapour's flash and ring are the vaporiser beam's green; with nova, a world boiled by a star's blast, a star's gold)
//   sunAt(centre) → the star's place, for the rock's light (or null)

import * as THREE from 'three';
import { createPuffs, puffTexture, softRing } from '../crashBits';
import { NOISE_GLSL, SURF_VERT, createRocks, spotTexture } from './glow';
import { createSparks } from './sparks';

const FIRE = 14;
const DUST = 16;
const ROCKS = 36;

// the shock front: a thin bright ring running out over the face from where it hit, a glow at its heart
const SHOCK_FRAG = `
uniform vec3 uDir;
uniform float uAge;
uniform vec3 uColour;
uniform float uReach;
uniform float uHeart;
varying vec3 vP;
${NOISE_GLSL}
void main() {
  vec3 p = normalize(vP);
  float ang = acos(clamp(dot(p, uDir), -1.0, 1.0));
  // (its front ragged, as a real one is torn by the ground it runs over; a fainter one after it)
  float rag = (fbm3(p * 6.0 + uDir * 3.0) - 0.5) * 0.18 * min(1.0, uAge * 2.0);
  float front = uReach * (1.0 - exp(-uAge * 1.5)) + rag;
  float w = 0.018 + min(uAge, 1.5) * 0.028;
  float r = (ang - front) / w;
  float r2 = (ang - front * 0.78) / (w * 1.6);
  float ring = (exp(-r * r) + exp(-r2 * r2) * 0.3) * exp(-uAge * 1.3);
  float wake = (1.0 - smoothstep(0.0, front + 0.001, ang)) * exp(-uAge * 1.6) * (0.02 + 0.08 * smoothstep(0.45, 0.8, fbm3(p * 9.0 - uDir)));
  float heart = exp(-ang * ang / (0.004 + uAge * 0.01)) * exp(-uAge * 0.9) * uHeart;
  vec3 col = uColour * (ring + wake) + vec3(3.2, 1.7, 0.7) * heart;
  gl_FragColor = vec4(col, 1.0);
}`;

// a world boiled away: a shell of glowing gas, bright at its rim, swelling and cooling to smoke
const VAPOUR_FRAG = `
uniform float uAge;
uniform float uLife;
uniform vec3 uHot;
uniform vec3 uCool;
varying vec3 vP;
varying vec3 vN;
varying vec3 vV;
${NOISE_GLSL}
void main() {
  float t = clamp(uAge / uLife, 0.0, 1.0);
  float f = abs(dot(normalize(vN), normalize(vV)));
  float rim = 1.0 - f;
  float n = fbm3(vP * 3.4 + vec3(0.0, uAge * 0.35, uAge * 0.2));
  float lace = smoothstep(0.32, 0.8, n);
  // (in clouds, not an even fill; brightest just inside its edge and gone at the edge itself: gas has no
  // outline, and its sphere's sides don't show)
  float a = (0.035 + rim * rim * 1.3) * (0.12 + lace * 1.6) * (1.0 - t) * (1.0 - t) * smoothstep(0.0, 0.3, f);
  vec3 col = mix(uHot, uCool, smoothstep(0.0, 0.55, t));
  gl_FragColor = vec4(col * a, 1.0);
}`;

// the shock wave: a thin bright skin racing out, brightest at its rim, laced
const WAVE_FRAG = `
uniform float uK;
uniform vec3 uColour;
varying vec3 vP;
varying vec3 vN;
varying vec3 vV;
${NOISE_GLSL}
void main() {
  float f = abs(dot(normalize(vN), normalize(vV)));
  float rim = pow(1.0 - f, 4.0) * smoothstep(0.0, 0.16, f);
  float lace = 0.55 + 0.45 * fbm3(vP * 4.0);
  gl_FragColor = vec4(uColour * (rim * 2.4 + 0.03) * lace * uK, 1.0);
}`;

const HOT = new THREE.Color(3.2, 1.8, 0.8);
const ROCK = new THREE.Color(0.42, 0.37, 0.33);
const WHITE = new THREE.Color(4, 3.6, 3);
const v = new THREE.Vector3();
const q = new THREE.Quaternion();
const qi = new THREE.Quaternion();
const m4 = new THREE.Matrix4();
const s3 = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const rand = (a, b) => a + Math.random() * (b - a);
const randomDir = (out) => {
  const u = rand(-1, 1);
  const a = rand(0, Math.PI * 2);
  const s = Math.sqrt(1 - u * u);
  return out.set(s * Math.cos(a), u, s * Math.sin(a));
};

export function createBursts(parent, { tier = 'mid' } = {}) {
  const low = tier === 'low';
  const shared = {
    spot: spotTexture(),
    puff: puffTexture(),
    sphere: new THREE.SphereGeometry(1, 64, 40),
    ring: softRing(0.72, 1, 128),
    quad: new THREE.PlaneGeometry(1, 1),
  };
  const slots = [];
  const most = low ? 3 : 6;
  const embers = createSparks(parent, { most: low ? 200 : 600, tint: [3.4, 2.4, 1.2] });
  const rocksMost = low ? 14 : ROCKS;

  const makeSlot = () => {
    const group = new THREE.Group();
    group.visible = false;
    group.name = 'cataclysm-burst';
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: shared.spot, color: HOT.clone(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
    const shockMat = new THREE.ShaderMaterial({
      uniforms: { uDir: { value: new THREE.Vector3(0, 1, 0) }, uAge: { value: 0 }, uColour: { value: new THREE.Color() }, uReach: { value: 1 }, uHeart: { value: 1 } },
      vertexShader: SURF_VERT,
      fragmentShader: SHOCK_FRAG,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      toneMapped: false,
    });
    const shock = new THREE.Mesh(shared.sphere, shockMat);
    const vapourMat = new THREE.ShaderMaterial({
      uniforms: { uAge: { value: 0 }, uLife: { value: 6 }, uHot: { value: new THREE.Color() }, uCool: { value: new THREE.Color() } },
      vertexShader: SURF_VERT,
      fragmentShader: VAPOUR_FRAG,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      toneMapped: false,
    });
    const shell = new THREE.Mesh(shared.sphere, vapourMat);
    const waveMat = new THREE.ShaderMaterial({ uniforms: { uK: { value: 0 }, uColour: { value: new THREE.Color() } }, vertexShader: SURF_VERT, fragmentShader: WAVE_FRAG, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false });
    const wave = new THREE.Mesh(shared.sphere, waveMat);
    const ringMat = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, side: THREE.DoubleSide, toneMapped: false });
    const ring = new THREE.Mesh(shared.ring, ringMat);
    const puffMat = () => new THREE.MeshBasicMaterial({ map: shared.puff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false });
    const fireMesh = new THREE.InstancedMesh(shared.quad, puffMat(), FIRE);
    const dustMesh = new THREE.InstancedMesh(shared.quad, puffMat(), DUST);
    for (const m of [fireMesh, dustMesh]) m.frustumCulled = false;
    const stones = createRocks(rocksMost, { tier });
    const rocks = stones.mesh;
    for (const o of [flash, shock, shell, wave, ring, fireMesh, dustMesh, rocks]) {
      o.visible = false;
      group.add(o);
    }
    return {
      group,
      flash,
      shock,
      shell,
      wave,
      ring,
      rocks,
      stones,
      heat: stones.heat,
      rockMat: stones.material,
      fire: createPuffs(fireMesh, { kind: 'fire' }),
      dust: createPuffs(dustMesh, { kind: 'dust' }),
      bits: Array.from({ length: rocksMost }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), axis: new THREE.Vector3(), sq: new THREE.Vector3(1, 1, 1), ang: 0, spin: 0, s: 0, heat: 0, cool: 0.35, live: false })),
      kind: null,
      age: 0,
      life: 0,
      r: 1,
      drift: new THREE.Vector3(),
      fall: 0, // (the pull back onto the world, in its radii a second², for an impact's rock)
      flashSize: 1,
      ringSize: 1,
      shellFrom: 1,
      shellTo: 1,
      waveTo: 1,
      ringN: new THREE.Vector3(0, 1, 0),
      owner: null,
      centre: new THREE.Vector3(),
    };
  };

  // a slot to play in: a free one, or the oldest
  const take = () => {
    let s = slots.find((o) => !o.kind);
    if (!s && slots.length < most) slots.push((s = makeSlot()));
    if (!s) s = slots.reduce((a, b) => (b.age / b.life > a.age / a.life ? b : a));
    reset(s);
    return s;
  };
  const reset = (s) => {
    s.kind = null;
    s.age = 0;
    s.fall = 0;
    s.drift.set(0, 0, 0);
    s.fire.clear();
    s.dust.clear();
    for (const b of s.bits) b.live = false;
    for (const o of [s.flash, s.shock, s.shell, s.wave, s.ring, s.rocks]) o.visible = false;
    s.group.removeFromParent();
    s.group.visible = false;
    s.owner = null;
    s.rockMat.uniforms.uRock.value.copy(ROCK);
  };
  // where the slot plays: in the struck body's group, if it's built (then its points are the body's own), else in the map at `centre`
  const place = (s, group, centre) => {
    s.owner = group ?? null;
    if (group) {
      group.add(s.group);
      s.group.position.set(0, 0, 0);
      s.group.quaternion.identity();
    } else {
      parent.add(s.group);
      s.group.position.set(centre[0], centre[1], centre[2]);
      s.group.quaternion.identity();
    }
    s.centre.set(centre[0], centre[1], centre[2]);
    s.group.visible = true;
  };
  // a way in the map turned into the slot's own frame
  const local = (s, n) => {
    v.set(n[0], n[1], n[2]);
    if (s.owner) v.applyQuaternion(qi.copy(s.owner.quaternion).invert());
    return v.normalize();
  };
  // (big: great chunks, a tenth to a sixth of the world across, slow, cooling slowly along their breaks)
  const throwRocks = (s, count, from, dir, speed, spread, heat0, big = false) => {
    let k = 0;
    for (const b of s.bits) {
      if (k >= count) break;
      if (b.live) continue;
      k++;
      b.live = true;
      b.p.copy(from);
      randomDir(b.v);
      if (dir) b.v.multiplyScalar(spread).add(dir).normalize();
      b.v.multiplyScalar(speed * rand(0.45, 1.35));
      randomDir(b.axis);
      b.ang = rand(0, 6.28);
      b.spin = rand(-3, 3);
      b.s = big ? s.r * rand(0.08, 0.17) : s.r * rand(0.012, 0.05) * (dir ? 1 : 1.8);
      // (no two the same shape: each stretched its own way, a great chunk more than a stone)
      if (big) b.sq.set(rand(0.85, 1.5), rand(0.5, 0.85), rand(0.7, 1.2));
      else b.sq.set(rand(0.75, 1.3), rand(0.55, 1), rand(0.75, 1.2));
      b.heat = heat0 * rand(0.7, 1);
      b.cool = big ? 0.1 : 0.35;
    }
    s.rocks.visible = true;
  };
  // (the rock the world's own, greyed: its colour from far off, stone close to)
  const tintRock = (s, colour) => {
    if (colour) s.rockMat.uniforms.uRock.value.copy(ROCK).lerp(colour, 0.45);
  };
  const showFlash = (s, at, size, colour) => {
    s.flash.position.copy(at);
    s.flash.material.color.copy(colour);
    s.flashSize = size;
    s.flash.visible = true;
  };
  const showWave = (s, size, colour) => {
    s.wave.position.set(0, 0, 0);
    s.wave.scale.setScalar(s.r);
    s.wave.material.uniforms.uColour.value.copy(colour);
    s.waveTo = size;
    s.wave.visible = true;
  };
  // embers from a world's heart (centre: the map's), flung every way, carried on with what it was doing
  const ember = (centre, r, n, vel = null, life = 2.6) => embers.emit({ at: centre, speed: r * 1.3, n: Math.round(n * (low ? 0.4 : 1)), size: r * 0.028, life, drift: vel ? [vel[0] * 0.5, vel[1] * 0.5, vel[2] * 0.5] : null });
  const showRing = (s, at, normal, size, colour) => {
    s.ring.position.copy(at);
    s.ringN.copy(normal);
    s.ring.quaternion.setFromUnitVectors(Z, normal);
    s.ring.material.color.copy(colour);
    s.ringSize = size;
    s.ring.visible = true;
  };

  return {
    impact({ group = null, centre, n, r, size = 0.2, colour = null, big = true }) {
      const s = take();
      s.kind = 'impact';
      s.r = r;
      s.life = big ? 7 : 4;
      place(s, group, centre);
      const dir = local(s, n).clone();
      const at = dir.clone().multiplyScalar(r * 1.002);
      const k = Math.max(0.06, size);
      showFlash(s, at, r * k * (big ? 3 : 2), big ? WHITE : HOT);
      s.shock.scale.setScalar(r * 1.01);
      s.shock.material.uniforms.uDir.value.copy(dir);
      s.shock.material.uniforms.uColour.value.setRGB(2.2, 1.3, 0.7).multiplyScalar(big ? 1 : 0.6);
      s.shock.material.uniforms.uReach.value = Math.min(2.6, 0.5 + k * 5);
      s.shock.material.uniforms.uHeart.value = big ? 1 : 0.5;
      s.shock.visible = true;
      s.fire.emit({ point: at, normal: dir, scale: r * k * 1.4, heat: big ? 1.2 : 0.8 });
      s.dust.emit({ point: at, normal: dir, scale: r * k * 1.6, colour: colour ?? undefined });
      s.fall = 0.45;
      tintRock(s, colour);
      throwRocks(s, Math.round((big ? 1 : 0.4) * rocksMost * Math.min(1, 0.4 + k * 2)), at, dir, r * (0.35 + k), 0.7, 1);
      const nl = Math.hypot(n[0], n[1], n[2]) || 1;
      const way = [n[0] / nl, n[1] / nl, n[2] / nl];
      embers.emit({ at: [centre[0] + way[0] * r, centre[1] + way[1] * r, centre[2] + way[2] * r], dir: way, spread: 0.7, speed: r * (0.4 + k), n: Math.round((big ? 70 : 24) * (low ? 0.4 : 1)), size: r * 0.03, life: 1.6, pull: r * 0.45, centre });
      return s;
    },
    shatter({ centre, r, colour = null, vel = null }) {
      const s = take();
      s.kind = 'shatter';
      s.r = r;
      s.life = 12;
      place(s, null, centre);
      if (vel) s.drift.set(vel[0], vel[1], vel[2]).multiplyScalar(0.5);
      const at = new THREE.Vector3();
      showFlash(s, at, r * 4, WHITE);
      showRing(s, at, randomDir(new THREE.Vector3()), r * 9, new THREE.Color(2.6, 1.6, 0.9));
      s.shell.scale.setScalar(r);
      s.shellFrom = r * 0.9;
      s.shellTo = r * 3.2;
      s.shell.material.uniforms.uLife.value = 5;
      s.shell.material.uniforms.uHot.value.setRGB(3, 1.4, 0.5);
      s.shell.material.uniforms.uCool.value.copy(colour ?? new THREE.Color(0.5, 0.42, 0.36)).multiplyScalar(0.5);
      s.shell.visible = true;
      s.fire.emit({ point: at, normal: UP, scale: r * 1.5, heat: 1.4 });
      s.dust.emit({ point: at, normal: UP, scale: r * 1.4, colour: colour ?? undefined });
      tintRock(s, colour);
      throwRocks(s, Math.round(rocksMost * 0.75), at, null, r * 0.9, 1, 1);
      throwRocks(s, low ? 4 : 9, at, null, r * 0.28, 1, 1, true);
      showWave(s, r * 6, new THREE.Color(3, 2, 1.2));
      ember(centre, r, 180, vel);
      return s;
    },
    vapour({ centre, r, fam = 'rock', colour = null, vel = null, nova = false }) {
      const s = take();
      s.kind = 'vapour';
      s.r = r;
      s.life = 11;
      place(s, null, centre);
      if (vel) s.drift.set(vel[0], vel[1], vel[2]).multiplyScalar(0.5);
      const at = new THREE.Vector3();
      showFlash(s, at, r * 4.2, nova ? new THREE.Color(4, 3.3, 2.4) : new THREE.Color(3, 4, 2.6));
      showRing(s, at, UP, r * 11, nova ? new THREE.Color(3, 1.7, 0.6) : fam === 'gas' ? new THREE.Color(2.4, 1.8, 1.2) : new THREE.Color(1.6, 3.2, 1.2));
      s.shell.scale.setScalar(r);
      s.shellFrom = r * 1.02;
      s.shellTo = r * 4.6; // (short of where the vaporiser holds off it, about six radii out: the ship watches it from outside)
      s.shell.material.uniforms.uLife.value = 10;
      s.shell.material.uniforms.uHot.value.setRGB(3.4, 2.4, 1.2);
      s.shell.material.uniforms.uCool.value.copy(colour ?? new THREE.Color(0.6, 0.5, 0.4)).multiplyScalar(fam === 'gas' ? 0.9 : 0.4);
      s.shell.visible = true;
      s.fire.emit({ point: at, normal: UP, scale: r * 1.3, heat: 1.3 });
      tintRock(s, colour);
      throwRocks(s, Math.round(rocksMost * 0.6), at, null, r * 0.6, 1, 0.8);
      showWave(s, r * 7.5, nova ? new THREE.Color(3.4, 2.2, 1) : new THREE.Color(2.2, 3.4, 1.6));
      ember(centre, r, 220, vel, 3.2);
      return s;
    },
    swallow({ starAt, starR, n, r, shard = false }) {
      const s = take();
      s.kind = 'swallow';
      s.r = shard ? r * 6 : starR;
      s.life = shard ? 3 : 7;
      place(s, null, starAt);
      const dir = new THREE.Vector3(n[0], n[1], n[2]).normalize();
      const at = dir.clone().multiplyScalar(starR * 1.01);
      const k = shard ? 0.25 : Math.min(1, 0.45 + r / 90);
      showFlash(s, at, shard ? r * 8 : starR * 0.9 * k, new THREE.Color(4, 3, 1.6));
      s.shock.scale.setScalar(starR * 1.025);
      s.shock.material.uniforms.uDir.value.copy(dir);
      s.shock.material.uniforms.uColour.value.setRGB(3.4, 2.2, 1).multiplyScalar(k);
      s.shock.material.uniforms.uReach.value = shard ? 0.3 : 1.4 * k + 0.3;
      s.shock.material.uniforms.uHeart.value = k;
      s.shock.visible = true;
      if (!shard) showRing(s, at, dir, starR * 0.8 * k, new THREE.Color(3, 2, 0.9));
      s.fire.emit({ point: at, normal: dir, scale: shard ? r * 3 : starR * 0.35 * k, heat: 1.5 });
      return s;
    },
    update(dt, camera, sunAt = null) {
      let busy = embers.update(dt);
      for (const s of slots) {
        if (!s.kind) continue;
        s.age += dt;
        if (s.age >= s.life) {
          reset(s);
          continue;
        }
        busy = true;
        const a = s.age;
        if (!s.owner) s.group.position.addScaledVector(s.drift, dt);
        // the camera's turn in the slot's frame, for the puffs to face it
        s.group.getWorldQuaternion(q).invert().multiply(camera.quaternion);
        s.fire.step(dt, q);
        s.dust.step(dt, q);
        if (s.flash.visible) {
          const k = Math.exp(-a * 3.5);
          s.flash.scale.setScalar(s.flashSize * (0.35 + 1.65 * (1 - Math.exp(-a * 9))));
          s.flash.material.opacity = k;
          if (k < 0.01) s.flash.visible = false;
        }
        if (s.shock.visible) s.shock.material.uniforms.uAge.value = a;
        if (s.wave.visible) {
          s.wave.scale.setScalar(s.r + (s.waveTo - s.r) * (1 - Math.exp(-a * 2.2)));
          s.wave.material.uniforms.uK.value = Math.exp(-a * 1.5);
          if (a > 4) s.wave.visible = false;
        }
        if (s.ring.visible) {
          const t = a / s.life;
          // (a world's ring leant toward the eye, so it's never a line drawn edge-on across the view)
          if (s.kind !== 'swallow') {
            s.group.updateWorldMatrix(true, false);
            const eye = s.group.worldToLocal(v.copy(camera.position)).sub(s.ring.position).normalize();
            const n = s3.copy(s.ringN);
            if (n.dot(eye) < 0) n.negate();
            s.ring.quaternion.setFromUnitVectors(Z, n.addScaledVector(eye, 1.4).normalize());
          }
          s.ring.scale.setScalar(s.ringSize * (0.15 + 0.85 * (1 - Math.exp(-a * 1.4))));
          s.ring.material.opacity = (1 - t) ** 2;
        }
        if (s.shell.visible) {
          const u = s.shell.material.uniforms;
          u.uAge.value = a;
          s.shell.scale.setScalar(s.shellFrom + (s.shellTo - s.shellFrom) * (1 - Math.exp(-a * 0.7)));
          if (a > u.uLife.value) s.shell.visible = false;
        }
        if (s.rocks.visible) {
          // the rock: out, tumbling, cooling; an impact's pulled back onto its world, and gone where it lands
          let any = false;
          for (let i = 0; i < s.bits.length; i++) {
            const b = s.bits[i];
            if (!b.live) {
              s.rocks.setMatrixAt(i, m4.makeScale(0, 0, 0));
              continue;
            }
            if (s.fall > 0) {
              const d = b.p.length() || 1;
              b.v.addScaledVector(b.p, (-s.fall * s.r * dt) / d);
            }
            b.p.addScaledVector(b.v, dt);
            if (s.fall > 0 && b.p.length() < s.r * 0.995 && a > 0.3) b.live = false;
            b.ang += b.spin * dt;
            b.heat = Math.max(0, b.heat - dt * b.cool);
            const fade = Math.min(1, (s.life - a) / 1.5);
            s.rocks.setMatrixAt(i, m4.compose(b.p, q.setFromAxisAngle(b.axis, b.ang), s3.copy(b.sq).multiplyScalar(b.live ? b.s * fade : 0)));
            s.heat.array[i] = b.heat;
            any ||= b.live;
          }
          s.rocks.instanceMatrix.needsUpdate = true;
          s.heat.needsUpdate = true;
          // (lit from its star, in the world's axes)
          const sun = sunAt?.(s.centre);
          if (sun) s.rockMat.uniforms.uSun.value.set(sun[0] - s.centre.x, sun[1] - s.centre.y, sun[2] - s.centre.z).normalize().transformDirection(parent.matrixWorld);
          if (!any) s.rocks.visible = false;
        }
      }
      return busy;
    },
    clear() {
      for (const s of slots) if (s.kind) reset(s);
      embers.clear();
    },
    dispose() {
      for (const s of slots) {
        reset(s);
        for (const o of [s.flash, s.shock, s.shell, s.wave, s.ring]) o.material.dispose();
        s.stones.dispose();
        s.group.traverse((o) => o.isInstancedMesh && o !== s.rocks && o.material.dispose());
      }
      slots.length = 0;
      embers.dispose();
      shared.sphere.dispose();
      shared.ring.dispose();
      shared.quad.dispose();
      shared.puff.dispose();
    },
  };
}
