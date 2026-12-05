// Beams of light at the party, and the lamps they come out of. A beam is a
// cone through the night's haze: brightest down its middle and at its lamp,
// fading along its length, drifting motes in it, and gone as the eye comes
// into it, so a beam you stand by is no grey wall across the view. The lamps:
// a premiere's searchlight on its trailer (a barrel on a yoke that turns, its
// lens burning), and the moving head a stage light rig hangs (a box on the
// ground, a head on a yoke that swings).
//
// beamMaterial(kit, hex, strength, len, time) → the beam's material (`time`:
//   { value } shared by every beam, for the motes)
// beamGeometry(kit, r0, r1, len) → a cone from its lamp at the origin down −y
// searchlight(kit, parent, [x, z], { time }) → { beam, aim(az, tilt), dispose }
// movingHead(kit, parent, [x, y, z], hex, { time, len, strength }) → the same
//   (aim: `tilt` leans the barrel off the vertical, towards +z; `az` turns the
//   yoke, and the lean with it, round towards +x. The still parts go in `kit`)

import * as THREE from 'three';
import { createKit } from './herokit';

const BEAM_VS = /* glsl */ `
varying float vAlong;
varying float vDepth;
varying vec3 vN;
varying vec3 vView;
void main() {
  vAlong = -position.y;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vView = normalize(-mv.xyz);
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const BEAM_FS = /* glsl */ `
uniform vec3 color;
uniform float strength;
uniform float len;
uniform float time;
varying float vAlong;
varying float vDepth;
varying vec3 vN;
varying vec3 vView;
void main() {
  float edge = pow(abs(dot(vN, vView)), 2.2);
  float fall = 1.0 - smoothstep(0.0, len, vAlong);
  float lamp = 1.0 + 1.5 * exp(-vAlong * 0.35);
  float motes = 0.82 + 0.18 * sin(vAlong * 1.7 - time * 1.3 + vN.x * 4.0) * sin(vAlong * 0.6 + time * 0.7);
  float near = smoothstep(3.0, 16.0, vDepth);
  gl_FragColor = vec4(color * strength * edge * fall * lamp * motes * near, 1.0);
}`;

export function beamMaterial(kit, hex, strength, len, time) {
  return kit.keep(
    new THREE.ShaderMaterial({
      vertexShader: BEAM_VS,
      fragmentShader: BEAM_FS,
      uniforms: { color: { value: new THREE.Color(hex) }, strength: { value: strength }, len: { value: len }, time },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  );
}

export const beamGeometry = (kit, r0, r1, len) => kit.keep(new THREE.CylinderGeometry(r0, r1, len, 20, 1, true).translate(0, -len / 2, 0));

// the parts of a lamp that move, baked into their own group (one draw a material)
function baked(parent, place) {
  const k = createKit();
  place(k);
  const g = new THREE.Group();
  k.build(g);
  parent.add(g);
  return { group: g, dispose: () => k.dispose() };
}

const metal = (kit) => kit.mat('lampMetal', { color: 0x2b2d31, roughness: 0.42, metalness: 0.65 });
const chrome = (kit) => kit.mat('lampChrome', { color: 0xb8bcc4, roughness: 0.22, metalness: 0.9 });

// a premiere's carbon-arc searchlight on its two-wheeled trailer
export function searchlight(kit, parent, [x, z], { time }) {
  const paint = kit.mat('trailerPaint', { color: 0x6e1c1c, roughness: 0.5, metalness: 0.35 });
  const tyre = kit.mat('tyre', { color: 0x141414, roughness: 0.9 });
  // the trailer: deck, wheels, drawbar and jacks, and the turntable on top (still)
  kit.add('box', paint, { p: [x, 0.78, z], s: [1.7, 0.28, 2.2] });
  kit.add('box', metal(kit), { p: [x, 0.6, z], s: [1.5, 0.1, 2] });
  for (const s of [-1, 1]) {
    kit.add('cyl', tyre, { p: [x + s * 0.98, 0.42, z], r: [0, 0, Math.PI / 2], s: [0.84, 0.26, 0.84] });
    kit.add('cyl', chrome(kit), { p: [x + s * 1.12, 0.42, z], r: [0, 0, Math.PI / 2], s: [0.34, 0.04, 0.34] });
    kit.add('box', paint, { p: [x + s * 0.98, 0.9, z], s: [0.36, 0.08, 1] }); // (the mudguards)
    kit.add('cyl', metal(kit), { p: [x + s * 0.6, 0.32, z - 0.85], s: [0.08, 0.64, 0.08] }); // (a jack)
  }
  kit.add('box', metal(kit), { p: [x, 0.62, z + 1.6], r: [0.12, 0, 0], s: [0.12, 0.1, 1.2] });
  kit.add('cyl', metal(kit), { p: [x, 0.97, z], s: [1.1, 0.12, 1.1] });

  const lensGlow = kit.glow('searchLens', 0xffe6bc, 4.5);
  const yoke = baked(parent, (k) => {
    k.add('cyl', chrome(kit), { p: [0, 0.04, 0], s: [1, 0.08, 1] });
    k.add('box', metal(kit), { p: [0, 0.12, 0], s: [1.86, 0.12, 0.3] });
    for (const s of [-1, 1]) k.add('box', metal(kit), { p: [s * 0.88, 0.7, 0], s: [0.12, 1.2, 0.3] });
  });
  yoke.group.position.set(x, 1.03, z);
  const drum = baked(yoke.group, (k) => {
    k.add('cyl', metal(kit), { p: [0, 0, 0], s: [1.4, 1.2, 1.4] });
    k.add('half', metal(kit), { p: [0, -0.6, 0], r: [Math.PI, 0, 0], s: [1.4, 0.55, 1.4] });
    for (const y of [-0.2, -0.35, -0.5]) k.add('ring', chrome(kit), { p: [0, y, 0], r: [Math.PI / 2, 0, 0], s: [1.48, 1.48, 0.8] }); // (its cooling fins)
    k.add('ring', chrome(kit), { p: [0, 0.6, 0], r: [Math.PI / 2, 0, 0], s: [1.46, 1.46, 1.4] }); // (the bezel)
    k.add('cyl', lensGlow, { p: [0, 0.61, 0], s: [1.32, 0.02, 1.32] });
    k.add('cyl', chrome(kit), { p: [0, 0, 0], r: [0, 0, Math.PI / 2], s: [0.2, 1.64, 0.2] }); // (the trunnions)
    k.add('box', metal(kit), { p: [0, -0.25, 0.74], s: [0.3, 0.4, 0.12] }); // (the arc's feed)
  });
  drum.group.position.y = 1.1;
  const beam = new THREE.Mesh(beamGeometry(kit, 0.6, 1.7, 96), beamMaterial(kit, 0xffd9a8, 0.42, 96, time)); // (tight: a searchlight barely spreads)
  beam.position.y = 0.6;
  beam.rotation.z = Math.PI; // (out of the lens, up the barrel's axis)
  drum.group.add(beam);
  const dispose = () => (yoke.dispose(), drum.dispose());
  return {
    beam,
    aim(az, tilt) {
      yoke.group.rotation.y = az;
      drum.group.rotation.x = tilt;
    },
    dispose,
  };
}

// a stage rig's moving head standing on the ground, its beam going up
export function movingHead(kit, parent, [x, y, z], hex, { time, len = 60, strength = 0.7 }) {
  kit.add('box', metal(kit), { p: [x, y + 0.16, z], s: [0.62, 0.32, 0.5] });
  kit.add('box', kit.glow(`headPanel${hex}`, hex, 2), { p: [x, y + 0.18, z + 0.251], s: [0.4, 0.06, 0.01] });
  const yoke = baked(parent, (k) => {
    k.add('cyl', metal(kit), { p: [0, 0.03, 0], s: [0.3, 0.06, 0.3] });
    k.add('box', metal(kit), { p: [0, 0.08, 0], s: [0.68, 0.06, 0.18] });
    for (const s of [-1, 1]) k.add('box', metal(kit), { p: [s * 0.31, 0.3, 0], s: [0.06, 0.46, 0.18] });
  });
  yoke.group.position.set(x, y + 0.32, z);
  const head = baked(yoke.group, (k) => {
    k.add('cyl', metal(kit), { p: [0, 0, 0], s: [0.46, 0.5, 0.46] });
    k.add('cyl', kit.glow(`headLens${hex}`, hex, 4), { p: [0, 0.26, 0], s: [0.36, 0.02, 0.36] });
    k.add('cyl', metal(kit), { p: [0, 0, 0], r: [0, 0, Math.PI / 2], s: [0.08, 0.58, 0.08] });
  });
  head.group.position.y = 0.4;
  const beam = new THREE.Mesh(beamGeometry(kit, 0.18, 3, len), beamMaterial(kit, hex, strength, len, time));
  beam.position.y = 0.26;
  beam.rotation.z = Math.PI;
  head.group.add(beam);
  return {
    beam,
    aim(az, tilt) {
      yoke.group.rotation.y = az;
      head.group.rotation.x = tilt;
    },
    dispose: () => (yoke.dispose(), head.dispose()),
  };
}
