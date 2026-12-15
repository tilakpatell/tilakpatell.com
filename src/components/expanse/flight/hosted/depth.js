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
//   FALL → the vertex sum, for the checks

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
