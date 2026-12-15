// The ship stage's sky (./shipStage.js): the dome the one picture
// (lib/three/picture.js) bakes into the light in the shade, never drawn on
// the canvas, which stays clear behind the ship. A clear day's sky as a
// picture, held to the one picture's photographed values
// (docs/superpowers/HANDOFF-one-picture.md, step 5): a zenith near
// (0.045, 0.12, 0.38) and a horizon near (0.42, 0.52, 0.68), linear,
// warmer low toward the key. Under the horizon, the dock's floor or the
// pad, darker than the sky, so a hull's belly takes less than its back.
//
//   SKY: { high, low, warm, under }, linear display colour
//   createStageSky(sunDir) → { material (drawn: 'picture'), aim(sunDir), dispose() }

import * as THREE from 'three';

export const SKY = Object.freeze({
  high: [0.045, 0.12, 0.38],
  low: [0.42, 0.52, 0.68],
  warm: [0.25, 0.16, 0.06],
  under: [0.1, 0.105, 0.11],
});

export function createStageSky(sunDir = new THREE.Vector3(0, 1, 0)) {
  const v3 = (a) => new THREE.Vector3(...a);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
    fog: false,
    uniforms: { uSun: { value: sunDir.clone().normalize() }, uHigh: { value: v3(SKY.high) }, uLow: { value: v3(SKY.low) }, uWarm: { value: v3(SKY.warm) }, uUnder: { value: v3(SKY.under) } },
    vertexShader: /* glsl */ `varying vec3 vD;
void main() { vD = position; gl_Position = (projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0)).xyww; }`,
    fragmentShader: /* glsl */ `varying vec3 vD; uniform vec3 uSun; uniform vec3 uHigh; uniform vec3 uLow; uniform vec3 uWarm; uniform vec3 uUnder;
void main() {
  vec3 d = normalize(vD);
  float h = pow(max(d.y, 0.0), 0.45);
  float toward = pow(max(dot(normalize(d.xz + 1e-5), normalize(uSun.xz + 1e-5)), 0.0), 6.0);
  vec3 sky = mix(uLow, uHigh, h) + uWarm * toward * (1.0 - h);
  gl_FragColor = vec4(d.y < 0.0 ? mix(uLow, uUnder, smoothstep(0.0, 0.08, -d.y)) : sky, 1.0);
  #include <colorspace_fragment>
}`,
  });
  return {
    material,
    aim(dir) {
      material.uniforms.uSun.value.copy(dir).normalize();
    },
    dispose: () => material.dispose(),
  };
}
