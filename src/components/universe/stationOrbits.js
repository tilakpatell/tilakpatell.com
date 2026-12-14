// The home system's orbits: one circle per orbit round the sun (the far
// planets don't orbit it: they're worlds of their own out in deep space).
// A chart's line, not a thing in space, so it is as slight as a line can
// be: a pixel wide, one draw, each orbit drawn once however many stations
// share it (six on the one ring were six lines over each other, a quarter
// opaque where one was meant), and fainter the further the eye is from
// that part of it, so the far side falls away behind the sun and from far
// off the whole circle is a trace. scene.js sets `material.opacity` (the
// chart's, and less while you fly down among them).
//
// orbitRadii(order, positions, kindOf) → [{ r, y }]: each orbit once (pure)
// orbits() → THREE.LineSegments

import * as THREE from 'three';
import { ORDER, POSITIONS } from './layout';
import { byId } from './universes';

// how far, in an orbit's own radii, the eye is when the line is at half its strength
export const ORBIT_FADE = 5;

export function orbitRadii(order = ORDER, positions = POSITIONS, kindOf = (id) => byId(id).kind) {
  const seen = new Map();
  for (const id of order) {
    if (kindOf(id) !== 'core') continue;
    const [x, y, z] = positions[id];
    const r = Math.hypot(x, z);
    // (to a thousandth of a unit: stations set on one ring by a rule land on one line)
    const key = `${Math.round(r * 1000)}:${Math.round(y * 1000)}`;
    if (!seen.has(key)) seen.set(key, { r, y });
  }
  return [...seen.values()];
}

export function orbits() {
  const SEG = 256;
  const pts = [];
  const radius = [];
  for (const { r, y } of orbitRadii()) {
    for (let i = 0; i < SEG; i++) {
      const a = (i / SEG) * Math.PI * 2;
      const b = ((i + 1) / SEG) * Math.PI * 2;
      pts.push(Math.cos(a) * r, y, Math.sin(a) * r, Math.cos(b) * r, y, Math.sin(b) * r);
      radius.push(r, r);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  g.setAttribute('aRadius', new THREE.Float32BufferAttribute(radius, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: { uColour: { value: new THREE.Color('#9fb0d0') }, uOpacity: { value: 0.05 } },
    vertexShader: /* glsl */ `
      attribute float aRadius;
      varying float vFade;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float far = length(mv.xyz) / (${ORBIT_FADE.toFixed(1)} * aRadius);
        vFade = 1.0 / (1.0 + far * far);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColour;
      uniform float uOpacity;
      varying float vFade;
      void main() {
        gl_FragColor = vec4(uColour, uOpacity * vFade);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
  });
  material.opacity = 0.05;
  const lines = new THREE.LineSegments(g, material);
  // (the scene eases `material.opacity`, as it did the plain line's)
  lines.onBeforeRender = () => {
    material.uniforms.uOpacity.value = material.opacity;
  };
  return lines;
}
