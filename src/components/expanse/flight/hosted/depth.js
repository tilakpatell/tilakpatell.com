// A hosted planet's leaves, drawn to depth alone. Astra draws the ground
// (./astra.js); the flight's leaves are the same hills (made from Astra's
// height: lib/land/flight/hosted.js), so drawn into the depth buffer with no
// colour they hide whatever of the site's stands behind them, as the hill
// the ship would hit. The flight flies a flat chart; Astra's sphere falls
// away under it (./frame.js's dropAt), so each vertex is put down by the
// fall at its distance from the eye: a far ridge hides what Astra shows it
// hiding, not what it would on a flat world.
//
//   hostedDepth(radius) → the leaves' material (metres: the planet's radius)
//   hostedShade(radius) → the leaves' material with the sun's shadow on Astra's ground: lit and
//     shadowed as a white face, it writes the share of light kept (in shadow: the sky's share; in sun:
//     1) and is multiplied into Astra's colour, so the site's things shade Astra's ground by the sun
//     they take from it and no more (Astra's own relief shade stays Astra's: the leaves cast nothing)
//   shadeShader(shader, radius) → three's Lambert shader text with the fall and KEPT, the patch hostedShade uses
//   FALL → the vertex sum, for the checks; KEPT → the share-of-light line

import * as THREE from 'three';

export const FALL = 'w.y -= uRadius * (1.0 - cos(length(w.xz - cameraPosition.xz) / uRadius));';

export function hostedDepth(radius) {
  const m = new THREE.ShaderMaterial({
    name: 'flight-ground-hosted',
    uniforms: { uRadius: { value: radius } },
    vertexShader: `uniform float uRadius;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  ${FALL}
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
    fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }',
    colorWrite: false,
  });
  return m;
}

// (the light kept against the light unshadowed: the first directional light is the sun, ./scene.js adds it
// first; its own light, unshadowed, is worked out again here and set beside what three's loop left it)
export const KEPT = `vec3 flightFull = reflectedLight.indirectDiffuse;
#if NUM_DIR_LIGHTS > 0
  flightFull += directionalLights[ 0 ].color * saturate( dot( normal, directionalLights[ 0 ].direction ) ) * RECIPROCAL_PI;
#endif
  vec3 flightLit = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
  gl_FragColor = vec4( clamp( flightLit / max( flightFull, vec3( 1e-4 ) ), 0.0, 1.0 ), 1.0 );
  return; // (a share, not a colour: no tone map, no encoding, no fog after it)`;

// (three's Lambert shader, given the planet's fall and the light-kept output: pure, on the shader's text)
export function shadeShader(shader, radius) {
  shader.uniforms.uRadius = { value: radius };
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nuniform float uRadius;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
  {
    vec4 w = modelMatrix * vec4(transformed, 1.0);
    ${FALL}
    transformed.y = (inverse(modelMatrix) * w).y;
  }`);
  shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', KEPT);
  return shader;
}

export function hostedShade(radius) {
  const m = new THREE.MeshLambertMaterial({ name: 'flight-ground-hosted', color: 0xffffff });
  m.blending = THREE.CustomBlending;
  m.blendEquation = THREE.AddEquation;
  m.blendSrc = THREE.ZeroFactor;
  m.blendDst = THREE.SrcColorFactor;
  m.onBeforeCompile = (shader) => shadeShader(shader, radius);
  m.customProgramCacheKey = () => 'flight-ground-hosted-shade';
  return m;
}
