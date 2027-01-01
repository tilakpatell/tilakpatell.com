// Two things that give the space between the places some depth.
//
// The asteroid belt, in the gap between the stations' ring and the planets:
// rocks of three lumpy shapes (each a ball pushed about by noise, so no two
// faces match) and, one in forty, a bigger cratered boulder, in a band
// that's thicker in the middle and thins at its edges, greys and browns
// with a few darker and a few rustier, pitted stone up close (lib/three/rock),
// turning slowly round the sun. Each shape is one instanced draw.
//
// The dust: specks drifting in a box that rides with the camera, so they
// stream past while you fly (and you can feel how fast you're going), fading
// in from the box's edges so it never shows. One draw, moved on the GPU.
//
// Beside the rocks, under the same group, a belt's small bodies and the home
// belt's dust (beltFines.js), and the home belt's rocks are drawn smaller
// far off (beltFines.js's FAR).
//
// createBelt({ small, band, seed, tones, scale, spin, count, tier, detail }) → { group, rocks, hide(i), show(i), update(t, viewProjection?, focalPixels?), dispose() }
// beltRocks({ small, band, seed, scale, count }) → where each of its rocks is (pure), none through another (beltSow.js)
// rock(seed, { craters }) → a lumpy rock's geometry, about a unit across
//   (lib/three/rock; meteors.js uses it too)
// createDust({ small }) → { points, update(cameraInParent, amount, dpr, sun) } (sun: the way to the key star, flightDust.js)

import * as THREE from 'three';
import { drawBelt } from './beltCells';
import { beltSurfaces } from './beltDetail';
import { createBeltDust, createFines, farSmaller } from './beltFines';
import { HERO_DEAL, heroMaterial, heroSteps, loadHero } from './heroRocks';
import { DUST_BOX, flightDust } from './flightDust';
import { HOME_BAND } from './layout';
import { apart } from './beltSow';
import { rng, rock as shape, rockMaterial } from '../../lib/three/rock';
import { smoothRock } from '../../lib/three/stone';
import { PHASE, PHASE_GLSL } from '../../lib/three/phase';
import { atPriority } from '../../lib/assetLoad';
import { upgradeInstancedRocks } from '../../astra/planets/asteroidArchetypes';
import { afterForeground } from './startAhead';

export const rock = (seed, options) => smoothRock(shape(seed, options));

// one rock in this many is a boulder: twice the size, cratered
const BOULDER = 40;

// The kinds a belt's middle holds, each at its measured colour and albedo (the Bus–DeMeo mean spectra through the
// eye's curves, at the type's geometric albedo: docs/superpowers/specs/2026-12-14-asteroids-design.md): two stony (S,
// Sq), two carbon-dark (C, Ch), a metal-bearing X and a K. An asteroid is nearly grey, and the dark kinds are a
// quarter as bright as the stony: the orange-browns these were are no rock's colour.
export const TONES = ['#898277', '#454443', '#969084', '#434342', '#514f4d', '#726e67'];

// Where each rock of a ring is, as plain numbers, so the belt's mesh and the
// ship's collider (rockHits.js) read the same rocks. `band`: where it goes
// ({ inner, outer, height, grow }: the home belt, layout.js's HOME_BAND, unless another
// ring is wanted: the rim at the edge of the map, RIM; `grow` how much bigger its
// rocks are against the ship, scale.js's ROCK_SCALE, and `count` / grow² of them); `scale`: how many
// times bigger than the belt's rocks (the rim's are seen from thousands of
// units off). The draws from the seeded random are in the order they always
// were, so the belt looks as it did.
// → [{ x, y, z, sx, sy, sz, rx, ry, rz, shape, tone, tint, r }]: r, how near
// the ship's way must come to it (a little inside its biggest side: the
// rocks are lumpy)
export function beltRocks({ small = false, band = HOME_BAND, seed = 1977, scale = 1, count = 3200, tones = TONES.length } = {}) {
  const rand = rng(seed);
  // (a band whose rocks have grown, the home belt's, sows the square of it
  // fewer: the sky they cover and how often a way across meets one as before)
  const grow = band.grow ?? 1;
  const N = Math.round((small ? count * 0.375 : count) / (grow * grow));
  const counts = [Math.ceil(N * 0.4), Math.ceil(N * 0.35), Math.floor(N * 0.25)];
  const rocks = [];
  counts.forEach((n, shape) => {
    for (let i = 0; i < n; i++) {
      // across the band: most in the middle, a few toward its edges
      const across = (rand() + rand() + rand()) / 3 - 0.5;
      const r = (band.inner + band.outer) / 2 + across * (band.outer - band.inner);
      const a = rand() * Math.PI * 2;
      const y = (rand() - 0.5) * band.height * (1 - Math.abs(across) * 1.4);
      // mostly small, now and then a big one
      const size = (0.15 + rand() ** 4 * 1.9) * scale * grow;
      const sx = size;
      const sy = size * (0.7 + rand() * 0.6);
      const sz = size * (0.8 + rand() * 0.4);
      const rx = rand() * 6.3;
      const ry = rand() * 6.3;
      const rz = rand() * 6.3;
      const tone = Math.floor(rand() * tones);
      const tint = 0.75 + rand() * 0.45;
      rocks.push({ x: Math.cos(a) * r, y, z: Math.sin(a) * r, sx, sy, sz, rx, ry, rz, shape, tone, tint, r: Math.max(sx, sy, sz) * 0.9 });
    }
  });
  // one in each forty a boulder, picked by a draw of its own (so every other
  // rock is where it always was)
  const pick = rng(seed ^ 0xb01d);
  for (let b = 0; b + BOULDER <= rocks.length; b += BOULDER) {
    const o = rocks[b + Math.floor(pick() * BOULDER)];
    o.shape = 3;
    o.sx *= 2;
    o.sy *= 2;
    o.sz *= 2;
    o.r = Math.max(o.sx, o.sy, o.sz) * 0.9;
  }
  // and none through another (beltSow.js)
  return apart(rocks, { band });
}

// `tones`: its rocks' colours; `spin`: radians a second round the sun.
// hide(i) and show(i) take one of `rocks` out of the ring and put it back
// (one the ship has smashed)
// (an airless rock in a belt is lit by its sun alone: the sky's glow, which the map's environment carries for the
// ships' metal, is no light on stone a sunlit asteroid's night side shows; at rockMaterial's 0.4 it laid a pale
// pink sheen on the lit side and lifted the night side off black. One hard sun, a hard terminator, as the
// photographs of Eros, Itokawa and Bennu show them)
export const BELT_ENV = 0;
const airless = (m) => {
  m.envMapIntensity = BELT_ENV;
  return m;
};

// (`prepare(root)`: called with the belt's group as each step of its hero rocks is worn, for the scene to compile
// their shaders before they are drawn)
// (`rocks`: a list already sown, in beltRocks's shape, for a field laid elsewhere: mainBeltDraw.js's rocks round the
// ship in the main belt, which wear the hero rocks as the home belt did (`heroes`) and have no fines of their own)
export function createBelt({ small = false, band = HOME_BAND, seed = 1977, tones = TONES, scale = 1, spin = 0.006, count = 3200, tier = 'high', detail = tier, rocks: sown = null, heroes = band === HOME_BAND, prepare = null } = {}) {
  const rocks = sown ?? beltRocks({ small, band, seed, scale, count, tones: tones.length });
  const mat = airless(rockMaterial({ tier }));
  mat.flatShading = false;
  mat.vertexColors = true;
  // (the home belt alone is seen whole from across its system: the rim is met from inside it)
  const home = band === HOME_BAND;
  if (home) farSmaller(mat, band);
  const { coarse, fine } = beltSurfaces(rock, seed);
  const belt = drawBelt(rocks, coarse, fine, mat, tones, spin, small || tier === 'low' ? 16 : 24);
  // what a belt is mostly made of: its small bodies and, the home belt's, its dust (beltFines.js)
  // (under the first shape's batch, as its close rocks are: the group's own children stay the four shapes, which
  // beltCells.js and the node renderer's twin count; a batch with nothing to draw is hidden only when no arc of
  // the belt is in view)
  const extras = sown ? [] : [createFines({ band, seed, scale, tones, tier, small })];
  if (home) extras.push(createBeltDust({ band }));
  if (extras.length) belt.group.children[0].add(...extras);
  // and its rocks as baked hero rocks (heroRocks.js), four bodies, measured and generated, dealt across its
  // shapes, once the files are in: the close rocks on the level's rung, the far on the last. rock.js's
  // regolith (craters at every scale, boulders) goes over them; the noise's pits, cracks and grit do not.
  // In two steps (heroSteps): the lowest rung and the far one first, 1.2 MB for the four, so the stand-in shapes
  // are gone in a second or so on any line; then the level's own rung, worn over them when it comes (Ultra's is
  // 25 MB). Each step is all four or none, so the belt never wears two rungs at once.
  let gone = false;
  let cancelDeferred = null;
  if (heroes) {
    const ids = [...new Set(HERO_DEAL)];
    const made = new Map();
    const far = () => {
      const m = airless(rockMaterial({ tier }));
      m.flatShading = false;
      if (home) farSmaller(m, band);
      return m;
    };
    const step = (level, withFar, priority) =>
      atPriority(priority, () => Promise.all(ids.map((id) => loadHero(id, { detail: level, far: withFar })))).then((loaded) => {
        if (gone || loaded.some((hero) => !hero)) return false;
        const dealt = HERO_DEAL.map((id) => loaded[ids.indexOf(id)]);
        belt.wear(
          dealt.map((hero) => {
            if (!made.has(hero)) made.set(hero, { ...hero, material: airless(heroMaterial(hero)) });
            return made.get(hero);
          }),
          withFar ? far : null,
        );
        // (their shaders made now, while the belt is out of view, not in the frame the ship first sees them)
        try {
          prepare?.(belt.group)?.catch?.(() => {});
        } catch {
          // (the scene not ready to compile yet: they are made as they are first drawn, as before)
        }
        return true;
      });
    const [first, then] = heroSteps(detail);
    cancelDeferred = afterForeground(() => {
      if (gone) return;
      step(first, true, -1).then((worn) => !gone && worn && then && step(then, false, -2));
    }, { priority: -1 });
  } else {
    // (each shape's far batch and its close batch the same baked rock, the close on its finest rung: the shape
    // doesn't change as the ship nears it; the fines and the dust under the first batch are left as they are)
    const entries = belt.group.children.filter((c) => c.isInstancedMesh).flatMap((mesh, i) => [
      { mesh, variant: i, coarse: tier === 'low' || small, vertexColors: true },
      ...mesh.children.filter((c) => c.isInstancedMesh && c.name.startsWith('close belt rock')).map((close) => ({ mesh: close, variant: i, coarse: false, vertexColors: true })),
    ]);
    cancelDeferred = afterForeground(() => {
      if (!gone) upgradeInstancedRocks(entries, { isDisposed: () => gone });
    }, { priority: -1 });
  }
  const dispose = belt.dispose;
  belt.dispose = () => {
    gone = true;
    cancelDeferred?.();
    for (const o of extras) {
      o.geometry.dispose();
      o.material.dispose();
    }
    dispose();
  };
  return belt;
}

const DUST_VERT = `
uniform vec3 uCam;
uniform float uBox;
uniform float uDpr;
attribute float aSize;
varying float vFade;
varying vec3 vDir;
void main() {
  // each speck's place in a box round the camera, wrapping as it moves
  vec3 p = mod(position - uCam + uBox * 0.5, uBox) - uBox * 0.5;
  vDir = p;
  vFade = 1.0 - smoothstep(uBox * 0.28, uBox * 0.5, length(p));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = clamp(aSize * uDpr * (6.0 / -mv.z), 1.0, 3.0 * uDpr);
  gl_Position = projectionMatrix * mv;
}`;

// (brighter looking towards the key star, dimmer with it behind: lib/three/phase.js; uSun the way to
// it, as long as its light is strong here (to 1), or nothing for none, which is as even as it was)
const DUST_FRAG = `
uniform float uAmount;
uniform vec3 uSun;
varying float vFade;
varying vec3 vDir;
${PHASE_GLSL}
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = (1.0 - smoothstep(0.15, 0.5, d)) * vFade * uAmount;
  float c = dot(vDir / max(length(vDir), 1e-4), uSun);
  a *= phaseLift(c, ${PHASE.dust.g.toFixed(2)}, ${PHASE.dust.weight.toFixed(2)} * length(uSun));
  gl_FragColor = vec4(vec3(0.75, 0.82, 1.0) * a * 0.6, 1.0);
}`;

export function createDust({ small = false } = {}) {
  const rand = rng(42);
  const N = small ? 320 : 800;
  const pos = new Float32Array(N * 3);
  const size = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    pos.set([(rand() - 0.5) * DUST_BOX, (rand() - 0.5) * DUST_BOX * 0.6, (rand() - 0.5) * DUST_BOX], i * 3);
    size[i] = 0.6 + rand() * 1.4;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    vertexShader: DUST_VERT,
    fragmentShader: DUST_FRAG,
    uniforms: { uCam: { value: new THREE.Vector3() }, uBox: { value: DUST_BOX }, uDpr: { value: 1 }, uAmount: { value: 0 }, uSun: { value: new THREE.Vector3() } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(g, mat);
  return flightDust(points);
}
