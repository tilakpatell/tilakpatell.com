// Every wick at the gate in one draw: the brass lamps' and the diyas' flames
// as one instanced quad each, turned to the camera in the vertex shader and
// drawn in the fragment shader (a teardrop, white-hot at the wick, orange
// at its edge, its tip licking about), each wavering on its own time. A
// sprite a flame, as it was, was a draw and a material each.
//
// flames(spots, keep) → { mesh, update(t) }: `spots` [[x, y, z, size]], the
//   wick's top at (x, y, z), the flame `size` metres tall

import * as THREE from 'three';

const VS = /* glsl */ `
attribute vec4 spot; // x, y, z, size
attribute float seed;
uniform float time;
varying vec2 vUv;
varying float vSeed;
void main() {
  vUv = uv;
  vSeed = seed;
  float k = 1.0 + sin(time * 13.1 + seed) * 0.08 + sin(time * 28.7 + seed * 2.3) * 0.05;
  vec4 mv = modelViewMatrix * vec4(spot.xyz, 1.0);
  // (a quad standing on the wick, turned to the eye; it leans with the draught)
  vec2 q = vec2(position.x * 1.3, position.y * 1.6 + 0.62) * spot.w * k;
  q.x += sin(time * 3.0 + seed) * 0.04 * spot.w * (position.y + 0.5);
  mv.xy += q;
  gl_Position = projectionMatrix * mv;
}`;
const FS = /* glsl */ `
varying vec2 vUv;
varying float vSeed;
uniform float time;
void main() {
  // (the quad is wider and taller than the flame: round it, its glow on the air)
  vec2 g = vec2((vUv.x - 0.5) * 1.3, (vUv.y - 0.5) * 1.6 + 0.12); // (in flame heights, its middle at 0)
  float halo = exp(-dot(g, g) * 9.0) * 0.35;
  vec2 p = g * 2.0; // x across, y from the wick (-1) to the tip (1)
  float y = p.y * 0.5 + 0.5;
  float sway = sin(time * 7.0 + vSeed + y * 4.0) * 0.12 * y * y;
  float w = mix(0.55, 0.02, pow(y, 1.4)) * (1.0 - 0.6 * smoothstep(0.0, 0.18, 0.18 - y));
  float d = abs(p.x - sway) / max(w, 0.001);
  float body = smoothstep(1.0, 0.35, d) * smoothstep(0.0, 0.08, y) * smoothstep(1.0, 0.75, y);
  float core = smoothstep(0.6, 0.0, d) * smoothstep(0.55, 0.1, y) * smoothstep(0.0, 0.1, y);
  vec3 col = mix(vec3(1.0, 0.3, 0.03), vec3(1.0, 0.62, 0.2), body) + vec3(1.0, 0.9, 0.6) * core * 0.8;
  // (blue at the wick's root, as a real flame has)
  col = mix(col, vec3(0.3, 0.45, 1.0), smoothstep(0.12, 0.0, y) * body * 0.6);
  float a = clamp(body * 0.9 + core, 0.0, 1.0) * step(0.0, y) * step(y, 1.0);
  vec3 c = col * a * 1.25 + vec3(1.0, 0.45, 0.12) * halo;
  if (a + halo < 0.01) discard;
  gl_FragColor = vec4(c, a);
}`;

export function flames(spots, keep) {
  const geo = keep(new THREE.InstancedBufferGeometry());
  const quad = new THREE.PlaneGeometry(1, 1);
  geo.index = quad.index;
  geo.setAttribute('position', quad.attributes.position);
  geo.setAttribute('uv', quad.attributes.uv);
  geo.setAttribute('spot', new THREE.InstancedBufferAttribute(new Float32Array(spots.flat()), 4));
  geo.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(spots.map((_, i) => (i * 7.31) % 100)), 1));
  geo.instanceCount = spots.length;
  const mat = keep(
    new THREE.ShaderMaterial({
      vertexShader: VS,
      fragmentShader: FS,
      uniforms: { time: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }),
  );
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; // (its corners are made in the shader)
  return {
    mesh,
    update(t) {
      mat.uniforms.time.value = t;
    },
  };
}
