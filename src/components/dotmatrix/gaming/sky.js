// The gaming world's sky until Astra's own is drawn here: a clear day's dome,
// held to the one picture's photographed values (docs/superpowers/
// HANDOFF-one-picture.md, step 5: a zenith near (0.045, 0.12, 0.38) and a
// horizon near (0.42, 0.52, 0.68), linear), warmer low toward the sun, with
// the sun's disc and its glow. Drawn on the canvas at the far plane and handed
// to the picture as the dome it bakes into the light in the shade.
//
//   SKY: { high, low, warm, under }, linear display colour
//   createSky(THREE, sunDir) → { mesh, material (drawn: 'picture'), aim(sunDir), dispose() }

export const SKY = Object.freeze({
  high: [0.045, 0.12, 0.38],
  low: [0.42, 0.52, 0.68],
  warm: [0.3, 0.19, 0.08],
  under: [0.16, 0.15, 0.13],
});

export function createSky(THREE, sunDir) {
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
  float c = max(dot(d, normalize(uSun)), 0.0);
  float toward = pow(max(dot(normalize(d.xz + 1e-5), normalize(uSun.xz + 1e-5)), 0.0), 6.0);
  vec3 sky = mix(uLow, uHigh, h) + uWarm * toward * (1.0 - h) + vec3(1.0, 0.85, 0.6) * pow(c, 64.0) * 0.6 + vec3(6.0, 5.6, 5.0) * smoothstep(0.9995, 0.99975, c);
  gl_FragColor = vec4(d.y < 0.0 ? mix(uLow, uUnder, smoothstep(0.0, 0.08, -d.y)) : sky, 1.0);
  #include <colorspace_fragment>
}`,
  });
  const geometry = new THREE.SphereGeometry(1, 32, 16);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  mesh.userData.noPicture = true;
  return {
    mesh,
    material,
    aim: (dir) => material.uniforms.uSun.value.copy(dir).normalize(),
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
