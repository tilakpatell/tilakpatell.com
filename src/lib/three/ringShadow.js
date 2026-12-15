// A ringed world's ring and its planet, each in the other's shadow, on three's
// own materials: the ring's shadow across the planet's day side, and the
// planet's across the ring behind it. Each is one ray: from the ground to the
// star against the ring's plane, and one read of the ring's own strip there
// (as a deep-space giant's is, universe/deepspaceShaders.js's RING_SHADOW);
// from the ring to the star against the planet's sphere. The universe map's
// hand-made ringed worlds wear it (universe/planets.js).
//
// RING_SHADE: the numbers. `ring`: how much of the light the ring's densest
//   part takes (its strip's alpha times this); `dark`: how much light an
//   unlit ring keeps in its planet's shadow (one drawn without light, a
//   MeshBasicMaterial: what it would be lit by the sky); `soft`: the planet's
//   shadow's edge, a share of its radius each side; `grazing`: the least
//   cosine the light's slant through the ring is taken at, so the way through
//   a ring edge-on to its star stays finite
// ringThrough(alpha, mu) → 0 … 1: how much of the light gets through a ring
//   whose strip is `alpha` there, crossed at cosine `mu` to its plane's normal:
//   1 − RING_SHADE.ring·alpha straight through, and that to the power of the
//   slant (the optical depth along the way through, 1/μ, as Beer and Lambert
//   have it), so the shadow deepens as the star nears the ring's plane
// RING_THROUGH_GLSL: ringThrough in GLSL, the same numbers, for this file's
//   shaders and the deep-space giants' (universe/deepspaceShaders.js)
// ringOnBody(mat, u): the ring's shadow on a world lit by lib/three/bodyLight.js
//   (hooked before bodyLight: its light loop dims its own star by `bodyShade`,
//   BODY_SHADE); u its uniforms, ringUniforms(). Define FILTER_RING_SHADOW
//   on the receiving material for a strip with measured, mipmapped opacity.
// planetOnRing(mat, u): the planet's shadow on its ring, a standard material's
//   direct light or a basic one's colour, instanced or not; u, planetUniforms()
// planetShadeAt(at, centre, r, sun) → 0 … 1: planetShade, the same sum in JS
// ringUniforms(), planetUniforms() → their uniforms, each at nothing
// installRingShadows({ planet, lit, ring, sun }) → tick(): both, for a world:
//   `planet` its sphere's mesh; `lit` the meshes lit by bodyLight that take the
//   ring's shadow (its ground and its cloud layer; none where bodyLight is not
//   on); `ring` ({ mesh, inner, outer, shaded }: universe/planets.js's rings,
//   the mesh a flat disc in its own xy plane, its map's alpha its strip from
//   `inner` to `outer`; `shaded` what else goes round in it and takes the
//   planet's shadow, its rocks, instanced or not); `sun` the way to its star, a
//   Vector3 the scene turns. `tick` sets the ring's and the planet's places, as
//   they are in the world, each frame, and hooks a material swapped in since

import * as THREE from 'three';

export const RING_SHADE = Object.freeze({ ring: 0.85, dark: 0.08, soft: 0.03, grazing: 0.05 });

const f = (v) => v.toFixed(3);

// (where a fragment is in the world: three's own is made only for some features)
const WORLD_VERT = /* glsl */ `
  {
    vec4 shadeW = vec4( transformed, 1.0 );
    #ifdef USE_INSTANCING
    shadeW = instanceMatrix * shadeW;
    #endif
    vShadeW = ( modelMatrix * shadeW ).xyz;
  }`;

export function ringThrough(alpha, mu) {
  const straight = Math.max(1 - RING_SHADE.ring * alpha, 0);
  return straight ** (1 / Math.max(Math.abs(mu), RING_SHADE.grazing));
}

export const RING_THROUGH_GLSL = /* glsl */ `
float ringThrough( float alpha, float mu ) {
  return pow( max( 1.0 - ${f(RING_SHADE.ring)} * alpha, 0.0 ), 1.0 / max( abs( mu ), ${f(RING_SHADE.grazing)} ) );
}`;

export const RING_SHADE_GLSL = /* glsl */ `
#define BODY_SHADE
uniform vec3 uRingC;
uniform vec3 uRingN;
uniform float uRingIn;
uniform float uRingOut;
uniform float uRingAlpha;
uniform sampler2D uRingMap;
varying vec3 vShadeW;
${RING_THROUGH_GLSL}
// how much of its star's light reaches the ground past the ring: one ray against its plane
float bodyShade( vec3 toSun ) {
  vec3 l = normalize( toSun );
  float facing = dot( l, uRingN );
  if ( abs( facing ) < 1e-4 ) return 1.0;
  float t = dot( uRingC - vShadeW, uRingN ) / facing;
  float u = ( length( vShadeW + l * t - uRingC ) - uRingIn ) / ( uRingOut - uRingIn );
  #ifdef FILTER_RING_SHADOW
  // A single shadow pixel can cover many gaps. Measure it before clipping.
  float ringSpan = fwidth(u);
  #endif
  if ( t <= 0.0 || u <= 0.0 || u >= 1.0 ) return 1.0;
  #ifdef FILTER_RING_SHADOW
  float level = log2(max(1.0, ringSpan * float(textureSize(uRingMap, 0).x)));
  return ringThrough( uRingAlpha * textureLod( uRingMap, vec2( u, 0.5 ), level ).a, facing );
  #else
  return ringThrough( uRingAlpha * textureLod( uRingMap, vec2( u, 0.5 ), 0.0 ).a, facing );
  #endif
}`;

export const PLANET_SHADE_GLSL = /* glsl */ `
uniform vec3 uPlanetC;
uniform float uPlanetR;
uniform vec3 uPlanetSun;
varying vec3 vShadeW;
// how much of its star's light reaches the ring past its planet: one ray against its sphere
float planetShade() {
  vec3 l = normalize( uPlanetSun );
  vec3 oc = uPlanetC - vShadeW;
  float b = dot( oc, l );
  if ( b <= 0.0 ) return 1.0;
  float d = length( oc - l * b );
  return smoothstep( uPlanetR * ${f(1 - RING_SHADE.soft)}, uPlanetR * ${f(1 + RING_SHADE.soft)}, d );
}`;

// PLANET_SHADE_GLSL's planetShade, in JS: how much of its star's light reaches `at` past a planet
// at `centre` of radius `r`, `sun` the way to the star (THREE.Vector3s)
export function planetShadeAt(at, centre, r, sun) {
  const l = sun.clone().normalize();
  const oc = centre.clone().sub(at);
  const b = oc.dot(l);
  if (b <= 0) return 1;
  const d = oc.addScaledVector(l, -b).length();
  const lo = r * Number(f(1 - RING_SHADE.soft));
  const hi = r * Number(f(1 + RING_SHADE.soft));
  const k = Math.min(1, Math.max(0, (d - lo) / (hi - lo)));
  return k * k * (3 - 2 * k);
}

export const ringUniforms = () => ({
  uRingC: { value: new THREE.Vector3() },
  uRingN: { value: new THREE.Vector3(0, 1, 0) },
  uRingIn: { value: 0 },
  uRingOut: { value: 1 },
  uRingAlpha: { value: 0 },
  uRingMap: { value: null },
});

export const planetUniforms = () => ({
  uPlanetC: { value: new THREE.Vector3() },
  uPlanetR: { value: 0 },
  uPlanetSun: { value: new THREE.Vector3(1, 0, 0) },
});

// (a hook after whatever hooks the material had, its program told apart by its key)
function hook(mat, name, apply) {
  const prev = mat.onBeforeCompile;
  const prevKey = Object.hasOwn(mat, 'customProgramCacheKey') ? mat.customProgramCacheKey : null;
  mat.onBeforeCompile = (shader, renderer) => {
    prev?.call(mat, shader, renderer);
    apply(shader);
  };
  mat.customProgramCacheKey = () => `${name}${prevKey ? `-${prevKey.call(mat)}` : ''}`;
}

const worldPlace = (shader) => {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vShadeW;')
    .replace('#include <project_vertex>', `#include <project_vertex>${WORLD_VERT}`);
};

export function ringOnBody(mat, u) {
  hook(mat, 'ring-shade', (shader) => {
    Object.assign(shader.uniforms, u);
    worldPlace(shader);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${RING_SHADE_GLSL}`);
  });
}

export function planetOnRing(mat, u) {
  const basic = Boolean(mat.isMeshBasicMaterial);
  hook(mat, basic ? 'planet-shade-basic' : 'planet-shade', (shader) => {
    Object.assign(shader.uniforms, u);
    worldPlace(shader);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${PLANET_SHADE_GLSL}`);
    // (a lit ring loses its star's light and keeps the rest; an unlit one is dark but for what the sky gives it)
    shader.fragmentShader = basic
      ? shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n  diffuseColor.rgb *= mix( ${f(RING_SHADE.dark)}, 1.0, planetShade() );`)
      : shader.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n  { float shade = planetShade(); reflectedLight.directDiffuse *= shade; reflectedLight.directSpecular *= shade; }');
  });
}

const Z = new THREE.Vector3(0, 0, 1);

export function installRingShadows({ planet, lit = [], ring, sun }) {
  const ru = ringUniforms();
  const pu = planetUniforms();
  pu.uPlanetSun.value = sun;
  for (const m of lit) if (m?.material?.isMeshStandardMaterial) ringOnBody(m.material, ru);
  const disc = ring.mesh.material;
  // (the ring and what else goes round in it, its rocks: each material hooked once, and again
  // when one is swapped for another, as meshyProps.js's upgrade swaps a rock's when its model comes)
  const hooked = new WeakSet();
  const takers = [ring.mesh, ...(ring.shaded ?? [])];
  const shadeTakers = () => {
    for (const m of takers) {
      const mat = m.material;
      if (!mat || hooked.has(mat) || !(mat.isMeshStandardMaterial || mat.isMeshBasicMaterial)) continue;
      planetOnRing(mat, pu);
      mat.needsUpdate = true;
      hooked.add(mat);
    }
  };
  shadeTakers();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  return () => {
    shadeTakers();
    ring.mesh.updateWorldMatrix(true, false);
    ring.mesh.matrixWorld.decompose(ru.uRingC.value, q, s);
    ru.uRingN.value.copy(Z).applyQuaternion(q);
    ru.uRingIn.value = ring.inner * s.x;
    ru.uRingOut.value = ring.outer * s.x;
    ru.uRingMap.value = disc.map ?? null;
    ru.uRingAlpha.value = disc.map ? (disc.opacity ?? 1) : 0;
    planet.updateWorldMatrix(true, false);
    planet.matrixWorld.decompose(pu.uPlanetC.value, q, s);
    const g = planet.geometry;
    if (!g.boundingSphere) g.computeBoundingSphere();
    pu.uPlanetR.value = g.boundingSphere.radius * s.x;
  };
}
