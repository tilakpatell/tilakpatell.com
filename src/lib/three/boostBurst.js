// The moment a boost lights, at the ship's engines (moved from the universe
// map's scene, so the galaxy's boost lights the same): fire() it on the
// ship's pivot at the middle of its engines (engineMiddle), update() it
// each frame till it's gone.
//
// createBoostBurst() → { mesh, fire(pivot, at, colour, swirl), update(dt) → busy, clear(home), dispose() }
//   clear(home): off the ship, unseen, and into `home` (a scene that keeps it
//   for its warm-up) if given
// engineMiddle(plumes, out) → out: the middle of the plumes' `at`s, a little behind them

import * as THREE from 'three';

// The moment a boost lights: a ring of the engines' light bursting out
// behind the ship, square to its line of flight, rippling (the cruiser's
// swirls, like a portal's edge), gone in half a second.
const BURST_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uAge;
uniform float uSwirl;
varying vec2 vUv;
void main() {
  vec2 c = vUv * 2.0 - 1.0;
  float r = length(c);
  float a = atan(c.y, c.x);
  float grow = 1.0 - (1.0 - uAge) * (1.0 - uAge);
  float front = 0.25 + 0.7 * grow;
  float wobble = uSwirl * 0.03 * sin(a * 7.0 + r * 18.0 - uAge * 14.0);
  float d = (r - front + wobble) / (0.03 + 0.05 * uAge);
  float band = exp(-d * d);
  // a flash at the nozzles (the cruiser's turning, like a portal opening)
  float spiral = mix(1.0, 0.5 + 0.5 * sin(a * 3.0 + r * 16.0 - uAge * 12.0), uSwirl);
  float inner = exp(-r * r * 14.0) * (1.0 - grow) * 0.5 * spiral;
  float fade = (1.0 - uAge) * (1.0 - uAge);
  // white-hot along the crest of the ring, the engines' colour either side
  vec3 col = uColor * (band + inner) + vec3(1.6) * band * band * band * band;
  gl_FragColor = vec4(col * fade * step(r, 1.0), 1.0);
}`;

export function engineMiddle(plumes, out = new THREE.Vector3()) {
  out.set(0, 0, 0);
  for (const pl of plumes) out.add(pl.at);
  out.divideScalar(Math.max(1, plumes.length));
  out.z += 0.02;
  return out;
}

export function createBoostBurst() {
  const mat = new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: BURST_FRAG,
    uniforms: { uColor: { value: new THREE.Color() }, uAge: { value: 0 }, uSwirl: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    forceSinglePass: true, // (added light on a flat plane: one pass draws the same)
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  mesh.visible = false;
  mesh.frustumCulled = false;
  let age = 1;
  const LIFE = 0.55;
  return {
    mesh,
    // on the ship (its pivot, so it pitches and banks with it), at the
    // middle of its engines (in the pivot's units, nose toward −z)
    fire(pivot, at, color, swirl = 0) {
      age = 0;
      pivot.add(mesh);
      mesh.position.copy(at);
      mat.uniforms.uColor.value.set(color).multiplyScalar(2.6);
      mat.uniforms.uSwirl.value = swirl;
      mesh.visible = true;
    },
    // it drifts back from the engines a little as it grows
    update(dt) {
      if (!mesh.visible) return false;
      age += dt / LIFE;
      if (age >= 1) return (this.clear(), false);
      mat.uniforms.uAge.value = age;
      mesh.scale.setScalar(0.18 + age * 0.5);
      mesh.position.z += dt * 0.5;
      return true;
    },
    // off the ship (before it's changed or thrown away, which would take this with it)
    clear(home = null) {
      mesh.visible = false;
      mesh.removeFromParent();
      home?.add(mesh);
    },
    dispose() {
      this.clear();
      mesh.geometry.dispose();
      mat.dispose();
    },
  };
}
