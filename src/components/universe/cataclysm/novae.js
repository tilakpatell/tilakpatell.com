// What a star blown looks like (cosmos.js's nova, suns.js's blast, play.js's
// hand). The site's own supernova (universe/supernova.js) is a far thing
// seen across the sky; this one is near, with its worlds round it:
//
// - the flash: the star gone white and swelling, gone in a few seconds;
// - the shock front: a shell of hot gas (the Meshy-drawn plasma,
//   textures/universe/nova-plasma.webp, made to tile) as big as the physics'
//   front is (stars.js's frontAt), so the worlds it reaches break as it
//   passes over them, bright at its rim, cooling from blue-white through
//   gold to red as it runs out, and fading at its reach; inside it from the
//   ship, it washes past;
// - a ring of it along the system's plane, as the shell's edge-on rim;
// - the remnant, left for good: a cloud of torn filaments (the Meshy-drawn
//   remnant, textures/universe/nova-remnant.webp) swelling over a minute
//   where the star was, with a white dwarf at its heart, or for a
//   supernova a pulsar, blinking. Drawn for the nearest stars gone, from
//   cosmos.js's records, so a star blown on an earlier visit is a remnant
//   when you come back.
//
// On the map's classic WebGL renderer, GLSL, additive, colours past 1 bloom.
//
// createNovae(parent, { tier }) → { blow(o), update(dt, camera, suns, clock) → busy, dispose() }
//   blow({ id, at, r, colour, super }): a star blown now (cosmos.js's nova event)
//   suns: cosmos.js's star records (suns()): each blown one's remnant drawn, and a live blast's front
//   clock: cosmos.js's seconds (a remnant's age is clock − its goneAt)

import * as THREE from 'three';
import { softRing } from '../crashBits';
import { loadTexture, variant } from '../../../lib/three/textures';
import { frontAt } from './stars';
import { spotTexture } from './glow';

const PLASMA = '/textures/universe/nova-plasma.webp';
const REMNANT = '/textures/universe/nova-remnant.webp';
const MOST = 2; // (blasts drawn at once: the older gives way)
const REMNANTS = 3; // (the nearest stars gone, drawn)
const SEEN = 80000; // (a remnant further than this isn't drawn)
const FLASH_LIFE = 5;
const FADE_FROM = 0.75; // (the shell fades out over the last quarter of its run)

// a sphere's surface, with its texture coordinates (the plasma wraps it) and the way to the eye
const SHELL_VERT = `
varying vec3 vN;
varying vec3 vV;
varying vec2 vUv;
void main() {
  vUv = uv;
  vN = normalize(normalMatrix * normal);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
// the front: the plasma, twice over at two scales drifting apart, laced; bright at the rim, faint face-on
const SHELL_FRAG = `
uniform sampler2D uMap;
uniform float uAge;
uniform float uK;
uniform vec3 uColour;
varying vec3 vN;
varying vec3 vV;
varying vec2 vUv;
void main() {
  float facing = abs(dot(normalize(vN), normalize(vV)));
  // (bright just inside its edge, gone at the edge: its texture squeezed there, and its sphere's sides, don't show)
  float rim = pow(1.0 - facing, 2.2) * smoothstep(0.0, 0.28, facing);
  vec2 uv = vUv * vec2(4.0, 2.0);
  float a1 = texture2D(uMap, uv + vec2(uAge * 0.011, uAge * 0.007)).r;
  float a2 = texture2D(uMap, uv * 1.9 - vec2(uAge * 0.017, -uAge * 0.005)).r;
  float lace = smoothstep(0.3, 0.95, a1 * 0.7 + a2 * 0.55);
  float a = (0.05 + rim * 1.5) * (0.25 + lace * 1.6);
  gl_FragColor = vec4(uColour * a * uK, 1.0);
}`;

const WHITE = new THREE.Color(5, 4.8, 4.4);
const HOT = new THREE.Color(2.2, 2.4, 3.0);
const GOLD = new THREE.Color(2.6, 1.5, 0.5);
const RED = new THREE.Color(1.3, 0.3, 0.12);
const UP = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const camAt = new THREE.Vector3();

// (a blank until a picture comes, so the shell's sampler is never empty)
const blank = () => {
  const t = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
};

export function createNovae(parent, { tier = 'mid' } = {}) {
  const low = tier === 'low';
  const sphere = new THREE.SphereGeometry(1, low ? 40 : 64, low ? 24 : 40);
  const ringGeo = softRing(0.86, 1, 160);
  const spot = spotTexture();
  const placeholder = blank();
  const maps = { plasma: null, remnant: null, asked: false };
  // the two pictures, asked for the first time a star is blown or a remnant is near (a smaller copy on the low tier)
  const ask = () => {
    if (maps.asked) return;
    maps.asked = true;
    loadTexture(variant(PLASMA, '-sm', low), { color: false, wrap: THREE.RepeatWrapping })
      .then((t) => {
        maps.plasma = t;
        for (const s of slots) s.shell.material.uniforms.uMap.value = t;
      })
      .catch(() => {});
    loadTexture(variant(REMNANT, '-sm', low), { color: true })
      .then((t) => {
        maps.remnant = t;
        for (const r of remnants) for (const c of r.clouds) c.material.map = t;
      })
      .catch(() => {});
  };

  const additive = { blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false };
  const slots = Array.from({ length: MOST }, () => {
    const group = new THREE.Group();
    group.name = 'cataclysm-nova';
    group.visible = false;
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: spot, color: WHITE.clone(), ...additive }));
    const shell = new THREE.Mesh(sphere, new THREE.ShaderMaterial({ uniforms: { uMap: { value: placeholder }, uAge: { value: 0 }, uK: { value: 0 }, uColour: { value: new THREE.Color() } }, vertexShader: SHELL_VERT, fragmentShader: SHELL_FRAG, side: THREE.DoubleSide, ...additive }));
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(), side: THREE.DoubleSide, ...additive }));
    ring.quaternion.setFromUnitVectors(Z, UP);
    for (const o of [flash, shell, ring]) {
      o.frustumCulled = false;
      o.renderOrder = 6;
      group.add(o);
    }
    parent.add(group);
    return { group, flash, shell, ring, id: null, age: -1, r: 1, big: false, colour: new THREE.Color() };
  });

  // a remnant: three clouds of the picture, each turned and sized its own way, and a star at its heart
  const remnants = Array.from({ length: REMNANTS }, () => {
    const group = new THREE.Group();
    group.name = 'cataclysm-remnant';
    group.visible = false;
    const clouds = [0, 1, 2].map((i) => {
      const c = new THREE.Sprite(new THREE.SpriteMaterial({ map: maps.remnant, color: new THREE.Color(), rotation: i * 2.1, opacity: 0, ...additive }));
      c.frustumCulled = false;
      c.renderOrder = 5;
      group.add(c);
      return c;
    });
    const heart = new THREE.Sprite(new THREE.SpriteMaterial({ map: spot, color: new THREE.Color(), ...additive }));
    heart.frustumCulled = false;
    heart.renderOrder = 6;
    group.add(heart);
    parent.add(group);
    return { group, clouds, heart, id: null };
  });
  const tint = new THREE.Color();
  const near = [];

  return {
    blow({ id, at, r, colour = '#ffffff', super: big = false }) {
      ask();
      const s = slots.reduce((a, b) => (a.age < 0 ? a : b.age < 0 ? b : a.age > b.age ? a : b)); // (a free one, or the oldest)
      s.id = id;
      s.age = 0;
      s.r = r;
      s.big = big;
      s.colour.set(colour);
      s.group.position.set(at[0], at[1], at[2]);
      s.group.visible = true;
      s.flash.visible = true;
      s.shell.visible = false;
      s.ring.visible = false;
    },
    update(dt, camera, suns = [], clock = 0) {
      let busy = false;
      const byId = new Map();
      for (const sun of suns) byId.set(sun.id, sun);
      for (const s of slots) {
        if (s.age < 0) continue;
        s.age += dt;
        const blast = byId.get(s.id)?.blast ?? null;
        const flashK = Math.exp(-s.age * (s.big ? 0.8 : 1.3));
        if (!blast && s.age > FLASH_LIFE) {
          s.age = -1;
          s.group.visible = false;
          continue;
        }
        busy = true;
        // the flash: white, swelling fast, then gone
        s.flash.visible = flashK > 0.01;
        s.flash.scale.setScalar(s.r * (s.big ? 46 : 20) * (0.4 + 0.6 * (1 - Math.exp(-s.age * 6))));
        s.flash.material.opacity = flashK;
        // the front, where the physics has it: cooling as it runs, fading at its reach
        if (blast) {
          const front = Math.max(s.r, frontAt(blast, blast.age));
          const run = front / blast.reach;
          const fade = run < FADE_FROM ? 1 : Math.max(0, 1 - (run - FADE_FROM) / (1 - FADE_FROM));
          const u = s.shell.material.uniforms;
          tint.copy(HOT).lerp(s.colour, 0.25).lerp(GOLD, Math.min(1, run * 1.6)).lerp(RED, Math.max(0, run - 0.55) * 1.8);
          u.uColour.value.copy(tint);
          u.uAge.value = s.age;
          u.uK.value = fade * Math.min(1, s.age * 4) * (s.big ? 1.3 : 1);
          s.shell.scale.setScalar(front);
          s.shell.visible = true;
          s.ring.scale.setScalar(front * 1.02);
          s.ring.material.color.copy(tint).multiplyScalar(0.8 * fade);
          s.ring.visible = true;
        } else {
          s.shell.visible = false;
          s.ring.visible = false;
        }
      }
      // the remnants of the nearest stars gone, swelling over a minute, the newest brightest
      parent.worldToLocal(camAt.copy(camera.position));
      near.length = 0;
      for (const sun of suns) {
        if (sun.mode !== 'gone' || !sun.at) continue;
        const d = Math.hypot(sun.at[0] - camAt.x, sun.at[1] - camAt.y, sun.at[2] - camAt.z);
        if (d < SEEN) near.push({ sun, d });
      }
      near.sort((a, b) => a.d - b.d);
      if (near.length) ask();
      for (let i = 0; i < remnants.length; i++) {
        const rem = remnants[i];
        const o = near[i]?.sun ?? null;
        rem.group.visible = Boolean(o && maps.remnant);
        if (!rem.group.visible) continue;
        const age = Math.max(0, clock - o.goneAt);
        const grow = 1 - Math.exp(-age / 14);
        const size = o.r * (o.super ? 18 : 8) * (0.15 + 0.85 * grow);
        rem.group.position.set(o.at[0], o.at[1], o.at[2]);
        tint.set(o.colour).lerp(GOLD, 0.25);
        rem.clouds.forEach((c, k) => {
          c.scale.setScalar(size * (1 - k * 0.18));
          c.material.rotation = k * 2.1 + age * 0.004 * (k % 2 ? -1 : 1);
          c.material.color.copy(tint).multiplyScalar((o.super ? 1.6 : 1.1) * (1 - k * 0.2));
          c.material.opacity = Math.min(1, age / 3) * (0.55 + 0.45 * Math.exp(-age / 90));
        });
        // (a pulsar blinks; a white dwarf only glows)
        const blink = o.super ? 0.55 + 0.45 * Math.max(0, Math.sin(clock * 9)) : 1;
        rem.heart.scale.setScalar(o.r * (o.super ? 0.9 : 0.6));
        rem.heart.material.color.setRGB(2.2, 2.6, 3.2).multiplyScalar(blink * Math.min(1, age / 4));
        if (age < 60) busy = true;
      }
      return busy;
    },
    dispose() {
      for (const s of slots) {
        s.group.removeFromParent();
        s.flash.material.dispose();
        s.shell.material.dispose();
        s.ring.material.dispose();
      }
      for (const r of remnants) {
        r.group.removeFromParent();
        for (const c of r.clouds) c.material.dispose();
        r.heart.material.dispose();
      }
      sphere.dispose();
      ringGeo.dispose();
      placeholder.dispose();
    },
  };
}
