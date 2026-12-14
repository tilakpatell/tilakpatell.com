// Rock: one material for every rock on the universe map (the belt, the rim
// at the map's edge, the meteors, deep space's streams), so they read as
// stone up close and not as painted lumps. On `high` and `mid` its surface
// is pitted by 3D noise in the rock's own space (each instance its own
// stretch of it): the pits darker than the instance's colour and a little
// rougher, and the light catching their edges (a bump from the noise's
// slope on the screen, faded out where a pit is under a pixel, so a far
// rock doesn't sparkle). `low` keeps the flat-shaded material it always had.
//
// Close in, finer scales come in over the pits as each grows past a couple
// of pixels: cracks (thin dark lines where a finer noise crosses nought,
// their edges catching the light) and a grit over everything, so a rock
// the ship flies past reads as broken stone, not a blotched lump.
//
// rockMaterial({ tier, scale, stone }) → a MeshStandardMaterial in two tones (the
//   instance's colour and its pits'); `stone`: for stone.js's rocks, flown up to and mined: its
//   layers and the ledges between them, rifts across them, its hollows darker and its grain
//   stronger, each sized to read where a pilot parks, ten to thirty units off (ROCK_STONE)
//   (`scale`: how many pits across a rock a unit wide, times four)
// ROCK_RELIEF: { value: 1 }, every rock's relief at once (the pace's step 3
//   sets it to 0: the light on the pits goes flat, and the cracks and grit with their noise, the
//   pits' colour stays; no shader is made again)
// rockHook(material, { tier, scale }) → the material: the same pits
//   on a rock material of your own, after any hook already on it (deep
//   space's tumbling streams)
// ROCK_FILL: how strongly a rock's far side is lit by what's round it (the space light's fill,
//   lib/three/light/finish.js, `userData.fill`). Every rock is stone, on every tier: no metal in it
//   (metalness 0) and this fill in its shade, so its unlit side reads as dark rock with its shape,
//   not a black hole in the sky (the house look's shade alone gave a belt rock 0.05 of its albedo)
// rock(seed, { craters }) → a lumpy rock's geometry, about a unit across;
//   with `craters`, a boulder: rounder, smooth, eight craters pressed in
// stone(seed, { detail, ice, smooth }) (stone.js's, re-exported here and by rockNodes.js) → a rock to be flown up to (a field's, a lone rock of the lattice, an ice
//   shard): rock()'s lumps with finer ones on them, `detail` steps of the icosphere (3: 320 faces, 7:
//   1,280), its facets small enough to read as broken stone; and its grain in a colour on its corners
//   (lighter on the knuckles, darker in the hollows, bands and flecks through it), which a material
//   with vertexColors shows at no cost in its shader, the low tier's flat one too. `ice` is sharper and
//   its colour runs to white on the ridges. Its colour multiplies the instance's. `smooth`: shaded round, its
//   points shared, for a material whose shader carries the detail (rockHook's, from the mid tier up)
// grained(material) → the material, showing stone()'s grain (vertexColors)

import * as THREE from 'three';
import { AIRLESS, airless, surge } from './airless';
import { NOISE } from './noiseGlsl';

import { fineRockSphere } from './stone';

export { grained, stone } from './stone';

// a deterministic "random", so a rock is the same every visit
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// a lumpy rock: an icosphere with its points pushed in and out by a few
// waves, squashed a little; a boulder (`craters`) is finer, its points
// shared so it's smooth, with eight craters pressed in, each with a rim
export function rock(seed, { craters = false, detail = craters ? 2 : 1 } = {}) {
  const rand = rng(seed);
  let g = detail === 5 ? fineRockSphere() : new THREE.IcosahedronGeometry(1, detail);
  if (craters && !g.index) {
    // (the faces' copies of a point made one, so it shades smooth)
    g.deleteAttribute('normal');
    g.deleteAttribute('uv');
    g = mergeByPosition(g);
  }
  const pos = g.attributes.position;
  const waves = Array.from({ length: 5 }, () => [new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(), 1.5 + rand() * 3.5, rand() * 6, 0.06 + rand() * 0.1]);
  const v = new THREE.Vector3();
  const squash = new THREE.Vector3(1, 0.65 + rand() * 0.3, 0.8 + rand() * 0.25);
  const pits = craters ? Array.from({ length: 8 }, () => [new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(), 0.3 + rand() * 0.3, 0.08 + rand() * 0.07]) : [];
  // the same point on every face that shares it moves the same way
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    let k = 1;
    for (const [dir, f, ph, amp] of waves) k += Math.sin(v.dot(dir) * f + ph) * (craters ? amp * 0.5 : amp);
    if (!craters) k -= Math.max(0, v.dot(waves[0][0]) - 0.6) * 0.5; // a flat, broken side
    for (const [dir, a, depth] of pits) {
      const d = Math.acos(Math.min(1, Math.max(-1, v.dot(dir))));
      if (d < a) k -= depth * (1 - (d / a) ** 2);
      k += depth * 0.35 * Math.exp(-(((d - a) / (0.3 * a)) ** 2)); // its rim
    }
    v.multiplyScalar(k).multiply(craters ? squash.set(1, 0.85, 0.92) : squash);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

// one copy of each point, the faces indexed into them
function mergeByPosition(g) {
  const pos = g.attributes.position;
  const keys = new Map();
  const out = [];
  const index = [];
  for (let i = 0; i < pos.count; i++) {
    const key = `${pos.getX(i).toFixed(5)},${pos.getY(i).toFixed(5)},${pos.getZ(i).toFixed(5)}`;
    let k = keys.get(key);
    if (k === undefined) {
      k = out.length / 3;
      keys.set(key, k);
      out.push(pos.getX(i), pos.getY(i), pos.getZ(i));
    }
    index.push(k);
  }
  g.dispose();
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  m.setIndex(index);
  return m;
}

const VERT_PARS = /* glsl */ `
varying vec3 vRockObj;
varying float vRockSize;`;
// where on the noise: the rock's own space, each instance moved along it
// by where it is, so no two rocks of a shape are pitted the same (but for a
// rock that moves, ROCK_STILL: its pits would slide over it as it drifts)
// (and how big the rock is in the world, so the pits' slope is the same at any size)
const VERT = /* glsl */ `
vRockObj = position;
vRockSize = length(mat3(modelMatrix) * vec3(1.0, 0.0, 0.0));
#ifdef USE_INSTANCING
#ifndef ROCK_STILL
#ifdef ROCK_STONE
// (kept small: a field's rocks sit hundreds of units off their mesh's anchor, and the finest of the
// stone's noise runs at 33 a unit, so its inputs would be in the tens of thousands)
vRockObj += mod(instanceMatrix[3].xyz * 0.37, 61.0);
#else
vRockObj += instanceMatrix[3].xyz * 0.37;
#endif
#endif
vRockSize = length(mat3(modelMatrix) * mat3(instanceMatrix) * vec3(1.0, 0.0, 0.0));
#endif`;

const FRAG_PARS = /* glsl */ `
varying vec3 vRockObj;
varying float vRockSize;
uniform float uRockScale;
uniform float uRockRelief;
${NOISE}
float rockPits(vec3 p) {
  return noise(p * uRockScale) * 0.7 + noise(p * uRockScale * 2.7 + 11.0) * 0.3;
}`;

export const ROCK_RELIEF = { value: 1 };
// (nought since 2026-12-14: one sun and no fill, the owner's rule for the map's one picture. It was 1.2, by
// docs/decisions/2026-12-12-stone-is-lit-in-its-shade-by-what-is-round-it.md, which the airless light below answers:
// a far side is black because nothing lights it, and its shape is read off the lit side's terminator)
export const ROCK_FILL = 0;

export { AIRLESS, airless, surge };

// (the direct light's line alone: the same product a few lines on is the sky's, which has no one direction)
const DIFFUSE_FROM = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution )';
// (the surge at AIRLESS.norm, which airless.js's surge() is over)
const SURGE_AT_NORM = 1 + AIRLESS.b0 / (1 + Math.tan((AIRLESS.norm * Math.PI) / 360) / AIRLESS.h);
const AIRLESS_PARS = /* glsl */ `
float rockAirless(vec3 n, vec3 v, vec3 l) {
  float mu0 = max(dot(n, l), 0.0);
  float mu = max(dot(n, v), 0.0);
  float alpha = acos(clamp(dot(l, v), -1.0, 1.0));
  float L = exp(-degrees(alpha) / ${AIRLESS.limb.toFixed(1)});
  float surface = 2.0 * L / max(mu0 + mu, 1e-4) + (1.0 - L);
  // (held under 4: at a grazing face the term runs away as the two cosines go to nought together)
  return min(surface * (1.0 + ${AIRLESS.b0.toFixed(2)} / (1.0 + tan(min(alpha, 3.1415) * 0.5) / ${AIRLESS.h.toFixed(3)})) / ${SURGE_AT_NORM.toFixed(4)}, 4.0);
}`;

// The airless light on a standard material's shader, on every level: three's direct diffuse times rockAirless, and
// its dielectric sheen down to AIRLESS.specular. The light chunk is written out whole here, so a later hook that
// looks for its include (the space light's Burley diffuse, lib/three/light/finish.js) leaves the rock's diffuse be.
function airlessShader(fragment, chunks = THREE.ShaderChunk) {
  const pars = chunks.lights_physical_pars_fragment;
  const begin = chunks.lights_physical_fragment;
  let out = fragment;
  if (out.includes('#include <lights_physical_pars_fragment>') && pars?.includes(DIFFUSE_FROM)) {
    out = out.replace('#include <lights_physical_pars_fragment>', `${AIRLESS_PARS}\n${pars.replace(DIFFUSE_FROM, `${DIFFUSE_FROM} * rockAirless( geometryNormal, geometryViewDir, directLight.direction )`)}`);
  }
  if (out.includes('#include <lights_physical_fragment>') && begin?.includes('material.specularColor = vec3( 0.04 );')) {
    out = out.replace('#include <lights_physical_fragment>', begin.replace('material.specularColor = vec3( 0.04 );', `material.specularColor = vec3( ${AIRLESS.specular} );`));
  }
  return out;
}

export function rockMaterial({ tier = 'high', scale = 1, stone = false, still = false } = {}) {
  // faceted: the low tier’s cheaper rock keeps its flat faces; rockHook rounds it from the mid tier up
  return rockHook(new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, flatShading: true, envMapIntensity: 0.4 }), { tier, scale, stone, still });
}

// (still: a moving rock, loose cargo: its pits stay on it, not on where it is)

export function rockHook(mat, { tier = 'high', scale = 1, stone = false, still = false } = {}) {
  // (stone, whatever the tier: a dielectric, lit in its shade by the sky and the worlds round it)
  mat.metalness = 0;
  mat.userData.fill = ROCK_FILL;
  // (the light, on every level: low keeps its plain surface, not a different light)
  if (tier === 'low') {
    const lowPrev = Object.hasOwn(mat, 'onBeforeCompile') ? mat.onBeforeCompile : null;
    const lowKey = Object.hasOwn(mat, 'customProgramCacheKey') ? mat.customProgramCacheKey : null;
    mat.onBeforeCompile = (shader, renderer) => {
      lowPrev?.call(mat, shader, renderer);
      shader.fragmentShader = airlessShader(shader.fragmentShader);
    };
    mat.customProgramCacheKey = () => `rock-low${lowKey ? `-${lowKey.call(mat)}` : ''}`;
    return mat;
  }
  // (the pits shade it: its faces needn't be flat to read as rock)
  mat.flatShading = false;
  const u = { uRockScale: { value: 4 * scale }, uSeed: { value: new THREE.Vector3(17, 3, 41) }, uRockRelief: ROCK_RELIEF };
  mat.userData.rock = u;
  const prev = Object.hasOwn(mat, 'onBeforeCompile') ? mat.onBeforeCompile : null;
  const prevKey = Object.hasOwn(mat, 'customProgramCacheKey') ? mat.customProgramCacheKey : null;
  mat.onBeforeCompile = (shader, renderer) => {
    prev?.call(mat, shader, renderer);
    Object.assign(shader.uniforms, u);
    // (where it's drawn from, whatever an earlier hook made of begin_vertex)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${stone ? '\n#define ROCK_STONE' : ''}${still ? '\n#define ROCK_STILL' : ''}${VERT_PARS}`)
      .replace('#include <project_vertex>', `${VERT}\n#include <project_vertex>`);
    shader.fragmentShader = airlessShader(shader.fragmentShader)
      .replace('#include <common>', `#include <common>${stone ? '\n#define ROCK_STONE' : ''}${FRAG_PARS}`)
      // the pits: darker, as far as they're fine enough on the screen to
      // show (none where one's under a pixel)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float rockH = rockPits(vRockObj);
        float rockPx = length(fwidth(vRockObj)) * uRockScale;
        float rockPit = smoothstep(0.05, -0.45, rockH);
        float rockShow = smoothstep(0.6, 0.2, rockPx);
        diffuseColor.rgb *= 1.0 - 0.45 * rockPit * (0.4 + 0.6 * rockShow);
        // finer still, each only once it's a couple of pixels on the screen:
        // cracks (where a finer noise crosses nought: thin dark lines) and grit
        // (the cracks and grit go at the pace's step 3, and their two noises a pixel with them: the pits' colour stays)
        float rockFine = smoothstep(0.6, 0.2, rockPx * 3.1) * uRockRelief;
        float rockGrain = smoothstep(0.6, 0.2, rockPx * 8.3) * uRockRelief;
        float rockN1 = rockFine > 0.0 ? noise(vRockObj * uRockScale * 3.1 + 23.0) : 0.5;
        // (a crack only in patches, never a net over the whole rock; drawn at
        // least a pixel wide by its own slope on the screen, and fainter as
        // it's thinner than that, so it never breaks up into dots)
        float rockLine = max(0.06, fwidth(rockN1) * 1.5);
        float rockPatch = rockFine > 0.0 ? smoothstep(0.15, 0.55, noise(vRockObj * uRockScale * 1.3 + 71.0)) : 0.0;
        float rockCrack = (1.0 - smoothstep(0.0, rockLine, abs(rockN1))) * (0.06 / rockLine) * rockPatch * rockFine;
        float rockGrit = rockGrain > 0.0 ? noise(vRockObj * uRockScale * 8.3 + 47.0) * rockGrain : 0.0;
        diffuseColor.rgb *= (1.0 - 0.3 * rockCrack) * (1.0 + 0.08 * rockN1 * rockFine) * (1.0 + 0.16 * rockGrit);
        float rockLedge = 0.0;
        float rockRift = 0.0;
        #ifdef ROCK_STONE
        {
          // stone to be flown up to (stone.js's): its layers, the ledges between them, rifts across them,
          // its hollows darker and its grain stronger, each sized to read from ten to thirty units off.
          // Its colour, not its relief, as every rock's pits: the pace's step 3 flattens the light on them
          // (uRockRelief), not what the stone is, and the colour costs the same either way
          float stoneShow = smoothstep(0.6, 0.2, rockPx);
          float stoneGrain = smoothstep(0.6, 0.2, rockPx * 8.3);
          float grit = noise(vRockObj * uRockScale * 8.3 + 47.0) * stoneGrain;
          vec3 q = vRockObj + 0.3 * vec3(noise(vRockObj * 1.7 + 5.0), noise(vRockObj * 1.7 + 19.0), noise(vRockObj * 1.7 + 37.0));
          // (each layer its own thickness: the axis warped by a slow noise along it, its slope under the
          // layers' own 9 so they still only climb, so the ledges never read as a map's even contours)
          float along = dot(q, normalize(vec3(0.25, 1.0, 0.15)));
          float layer = along * 9.0 + 1.2 * noise(vec3(along * 1.6, 3.0, 17.0)); // (the noise's slope at most 3.75: 1.2 × 1.6 × 3.75 = 7.2 < 9)
          float band = fract(layer);
          float tone = noise(vec3(floor(layer) * 3.1, 7.0, 1.0));
          // (a ledge: a dark line where one layer sits on the next, a pixel wide at least, and the lip
          // over it, the edge of the layer above, catching what light there is)
          float lw = max(0.1, fwidth(layer) * 1.5);
          // (each ledge its own: some sharp, some worn nearly away, so they read as layers, not a map's contours)
          float worn = 0.25 + 0.75 * (noise(vec3(floor(layer) * 5.7, 3.0, 11.0)) * 0.5 + 0.5) * smoothstep(-0.3, 0.3, noise(q * 3.0 + 29.0));
          rockLedge = (1.0 - smoothstep(0.0, lw * (1.0 + worn), band)) * stoneShow * worn;
          float lip = smoothstep(lw, lw * 1.6, band) * (1.0 - smoothstep(lw * 1.6, lw * 3.2, band)) * stoneShow;
          float rn = noise(vRockObj * 2.2 + 61.0);
          float rw = max(0.04, fwidth(rn) * 1.5);
          float rpatch = smoothstep(0.0, 0.35, noise(vRockObj * 0.9 + 83.0));
          rockRift = (1.0 - smoothstep(0.0, rw, abs(rn))) * rpatch * stoneShow;
          diffuseColor.rgb *= (0.72 + 0.56 * tone) * (1.0 - 0.7 * rockLedge) * (1.0 + 0.3 * lip) * (1.0 - 0.75 * rockRift);
          diffuseColor.rgb *= 1.0 - 0.45 * rockPit * stoneShow; // (the hollows darker)
          diffuseColor.rgb *= 1.0 + 0.45 * grit; // (its grain)
        }
        #endif`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = min(1.0, roughnessFactor + 0.05 * rockPit + 0.04 * rockCrack);')
      // the light catching the pits' edges: a bump from the noise's slope
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          // (each scale's height by its size, so its slope is the same at any)
          // (the relief: flat from the pace's step 3, the pits' and cracks' colour kept)
          float h = (rockH * 0.6 * rockShow + (rockN1 * 0.22 * rockFine - rockCrack * 0.3) / 3.1 + rockGrit * 0.14 / 8.3) * vRockSize / uRockScale * uRockRelief;
          #ifdef ROCK_STONE
          // (its ledges a step down, its rifts cut in, its grain rougher: the light catches each)
          h += (-rockLedge * 0.02 - rockRift * 0.03 + rockGrit * 0.008) * vRockSize * uRockRelief;
          #endif
          vec3 sx = dFdx(-vViewPosition);
          vec3 sy = dFdy(-vViewPosition);
          vec3 r1 = cross(sy, normal);
          vec3 r2 = cross(normal, sx);
          float det = dot(sx, r1);
          vec3 grad = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
          normal = normalize(abs(det) * normal - grad);
        }`,
      );
  };
  mat.customProgramCacheKey = () => `rock${stone ? '-stone' : ''}${still ? '-still' : ''}${prevKey ? `-${prevKey.call(mat)}` : ''}`;
  return mat;
}
