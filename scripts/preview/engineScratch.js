// (A tool of the engines stage, scripts/preview/engines.html, not the site's: the site draws its engines with the bank.)
// The engines drawn from scratch, beside the bank (engineBank.js), to compare the two on the same ships: the owner,
// 2026-12-16, “rip apart the current stuff and see from scratch vs adding to current and compare to see what's
// best”. Same nozzle tables, same model files (nothing remodelled); a different way of drawing them:
//   - each nozzle's light is a real three.js SpotLight set just aft of its mouth and turned back onto the ship, so the
//     plating round the bell, the next bell and anything beside the ship take it through their own materials, with
//     the physical inverse-square falloff (decay 2) out to its reach;
//   - the glow is a short volume in the mouth (a capped cylinder as wide as the nozzle, from its throat to a little
//     past its lip), its light worked out per pixel in the nozzle's own frame: brightest on the axis at the throat,
//     falling to the rim and along the axis past the lip, in the drive's own colour (a hot light keeps its hue) and
//     capped under the film's white, so it can never clip to a blob larger than its source.
// Brightness goes as engineKinds.js has it: the glow as the thrust's square, the light as the thrust.
//
// createScratchEngines(frame, { kind, nozzles, colour, most }) → { group, lights, set(level), dispose() }
//   frame: the model's own frame (the nozzle table's; a bank's is its driver's parent); nozzles: [{ at, aft, r, depth?,
//   side?, wide? }] (a slot is lit as a disc of its own area); colour: [r, g, b] linear, the drive's (a bank's
//   uBankColour); most: the most lights it makes (a long slot row shares them, each lighting its stretch)
// scratchPeak(level) → the glow's radiance at the throat's middle at a thrust (pure): never over GLOW_CAP
// lightOf(level, r) → a nozzle's light intensity at a thrust for a radius (pure)

import * as THREE from 'three';
import { ENGINE_KINDS, brightness, kindOf } from '../../src/lib/flight/engineKinds.js';

export const GLOW_CAP = 0.92; // (the throat's middle at full thrust, over the film's white at most this: no clipped blob)
export const LIGHT_SCALE = 1.5; // (a nozzle's light at full thrust, per its radius squared)
export const MOST = 8;

export const scratchPeak = (level) => GLOW_CAP * brightness('ion', level);
export const lightOf = (level, r) => LIGHT_SCALE * Math.max(0, Math.min(1, Number.isFinite(level) ? level : 0)) * r * r;

const VERT = /* glsl */ `
varying vec3 vLocal;
void main() {
  vLocal = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// (the cylinder is a unit one: radius 1 about y, from y −1 at the throat to y +1 past the lip; the mouth at `lip`)
const FRAG = /* glsl */ `
uniform vec3 uColour;
uniform float uPeak;
uniform float uLip;
varying vec3 vLocal;
void main() {
  float rho = length(vLocal.xz);
  float t = vLocal.y * 0.5 + 0.5; // 0 at the throat, 1 past the lip
  // across: brightest on the axis, falling to the rim
  float across = exp(-3.0 * rho * rho);
  // along: full in the bell, falling fast past the lip
  float along = t < uLip ? mix(0.55, 1.0, t / max(uLip, 1e-3)) : exp(-14.0 * (t - uLip));
  float k = uPeak * across * along;
  // (its hue kept: the drive's own colour brighter, a hint of white only at the very middle)
  vec3 hot = mix(uColour, vec3(1.0), 0.12 * across * along);
  gl_FragColor = vec4(min(hot * k, vec3(${GLOW_CAP.toFixed(2)})), 1.0);
}`;

const UP = new THREE.Vector3(0, 1, 0);

export function createScratchEngines(frame, { kind, nozzles, colour = [0.6, 0.8, 1], most = MOST } = {}) {
  const group = new THREE.Group();
  group.name = 'Scratch engines';
  frame.add(group);
  const row = ENGINE_KINDS[kindOf(kind) ?? 'ion'] ?? ENGINE_KINDS.ion;
  const col = new THREE.Color().setRGB(...colour);
  const glows = [];
  const geo = new THREE.CylinderGeometry(1, 1, 2, 24, 1, false);
  for (const n of nozzles) {
    const aft = new THREE.Vector3(...n.aft).normalize();
    const depth = Math.max(0.3, n.depth ?? 1) * n.r;
    const past = 0.5 * n.r;
    const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uColour: { value: col.clone() }, uPeak: { value: 0 }, uLip: { value: depth / (depth + past) } }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: true });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'Scratch glow';
    // (from the throat, `depth` inside the mouth, to `past` beyond it, along the nozzle's axis)
    mesh.quaternion.setFromUnitVectors(UP, aft);
    const across = n.wide > 0 ? n.wide : n.r;
    mesh.scale.set(across, (depth + past) / 2, n.r);
    if (n.wide > 0 && n.side) {
      // (a slot: long along its side, as high as its radius)
      const side = new THREE.Vector3(...n.side).normalize();
      const basis = new THREE.Matrix4().makeBasis(side, aft, new THREE.Vector3().crossVectors(side, aft).normalize());
      mesh.quaternion.setFromRotationMatrix(basis);
    }
    mesh.position.fromArray(n.at).addScaledVector(aft, (past - depth) / 2);
    mesh.renderOrder = 3;
    group.add(mesh);
    glows.push(mesh);
  }
  // the lights: one a nozzle, or for a long row of slots one for each stretch of it, set just aft of the mouths
  // and turned back onto the ship, as wide as the kind's cone
  const stretch = Math.max(1, Math.ceil(nozzles.length / most));
  const lights = [];
  for (let i = 0; i < nozzles.length; i += stretch) {
    const part = nozzles.slice(i, i + stretch);
    const at = new THREE.Vector3();
    const aft = new THREE.Vector3();
    let area = 0;
    for (const n of part) {
      at.add(new THREE.Vector3(...n.at));
      aft.add(new THREE.Vector3(...n.aft));
      area += (n.wide > 0 ? n.r * n.wide : n.r * n.r);
    }
    at.divideScalar(part.length);
    aft.normalize();
    const r = Math.sqrt(area);
    const light = new THREE.SpotLight(col, 0, row.light.reach * r * 2, THREE.MathUtils.degToRad(Math.min(170, row.light.cone) / 2), 1, 2);
    light.name = 'Scratch engine light';
    light.position.copy(at).addScaledVector(aft, 0.8 * r);
    light.target.position.copy(at).addScaledVector(aft, -4 * r);
    light.userData.r = r;
    group.add(light, light.target);
    lights.push(light);
  }
  return {
    group,
    lights,
    glows,
    set(level) {
      const peak = scratchPeak(level);
      for (const g of glows) g.material.uniforms.uPeak.value = peak;
      for (const l of lights) l.intensity = lightOf(level, l.userData.r);
    },
    dispose() {
      group.removeFromParent();
      geo.dispose();
      for (const g of glows) g.material.dispose();
    },
  };
}
