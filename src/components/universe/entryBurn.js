// The burn round a ship coming into a planet's air, as Houdini solved it (scripts/houdini/ships/
// entry_burn_bake.py): a box baked round the hull at its true size in metres, marched on the card. In
// it, the bow shock standing off the hull, the hot layer between them, and the wake torn off the edges
// and streaming back, each where the solve put it, for this hull's own shape.
//
// What glows is the air: shocked air glows in its gases' lines, not as a hot body, so the gas takes the
// air's own colour (descentAir's glow), going white only in the hottest of the layer; the shock is a
// sheet a hair thick, the brightest thing in the box, seen brightest edge on; only what comes off the
// hull, burnt from it, glows as a hot body (Planck's colour, ./entryShell.js's). Bloom takes the
// brightest of it: it is a light source.
//
// The bake is a mean over a loop of the solve; what moves is a grain carried through it by the bake's
// own velocities (a flow map, two phases crossfaded, so it never runs out), so the wake streams back
// down the flow as the solve has it and the shock stays where it stands.
//
// The march stops at the hull: the bake keeps the hull's own distance, so the gas behind the ship is
// hidden by it with no depth read, and the shock is that distance less its stand-off and the cone it
// opens into downstream. Drawn from the box's back faces with no depth test, so the eye can be in it.
//
//   createEntryBurn({ level, grain }) → { group, warm, bake({ field, flow, meta }), wear(model),
//     update({ ship, dir, size, burn, glow, t, to }), hide(), dispose() }
//   field, flow: the bake's two cubes (sliceAtlas.js's loadSliceAtlas), meta: its JSON
//   update: as ./entryShell.js's (ship, dir in the group's frame; to: its world matrix); the box is fitted
//   to the worn hull's own reach down the flow and its middle (spanAlong) by the bake's (burnFit)

import * as THREE from 'three';
import { BURN, burnFit, CUBE_AT_GLSL } from './entryBurnBox.js';
import { GLOW_POWER, PLANCK_GLSL, hullParts, spanAlong } from './entryShell.js';

const VERT = /* glsl */ `
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = /* glsl */ `
precision highp sampler3D;
uniform sampler3D uField;
uniform sampler3D uFlow;
uniform sampler3D uGrain;
uniform mat4 uInv;       // world → the box's own frame, [-0.5, 0.5] each way
uniform vec3 uMetres;    // the box's size in the bake's metres
uniform vec3 uLo;        // its lowest corner, bake metres, about the hull's middle
uniform float uN;
uniform float uSeg;
uniform float uSteps;
uniform float uBurn;
uniform float uTime;
uniform float uSpeed;    // m/s, the fastest of the bake's flow
uniform float uRange;    // m, the hull's distance kept
uniform float uStand;    // m, the shock's stand-off at the nose
uniform float uCone;     // tan of the shock's opening
uniform float uNose;     // m, the nose down the flow
uniform float uTail;     // m, the tail
uniform float uLength;   // m, the hull's length
uniform vec3 uGlow;
uniform float uGain;
varying vec3 vW;
${PLANCK_GLSL}
${CUBE_AT_GLSL}
vec3 heatGlow(float T) {
  vec3 b = planckRGB(T);
  return b / max(b.r, max(b.g, b.b)) * pow(max(b.g, 1e-12), ${GLOW_POWER.toFixed(3)});
}
float grainAt(vec3 m, float phase) {
  vec3 v = (texture(uFlow, cubeAt((m - uLo) / uMetres, uN, uSeg)).rgb * 2.0 - 1.0) * uSpeed;
  vec3 q = (m - v * phase) / (uLength * vec3(0.18, 0.18, 0.5));
  return texture(uGrain, q).r * 0.65 + texture(uGrain, q * 2.3 + 0.37).r * 0.35;
}
void main() {
  vec3 ro = (uInv * vec4(cameraPosition, 1.0)).xyz;
  vec3 rd = (uInv * vec4(vW, 1.0)).xyz - ro;
  float far = length(rd);
  rd /= far;
  vec3 inv = 1.0 / rd;
  vec3 a = (vec3(-0.5) - ro) * inv, b = (vec3(0.5) - ro) * inv;
  float t0 = max(max(max(min(a.x, b.x), min(a.y, b.y)), min(a.z, b.z)), 0.0);
  float t1 = min(min(max(a.x, b.x), max(a.y, b.y)), max(a.z, b.z));
  if (t1 <= t0) discard;
  float dt = (t1 - t0) / uSteps;
  // (jittered a step's share a pixel, so the steps don't show as rings)
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  // the flow map's two phases, a period apart, crossfaded
  float P = 0.6;
  float p1 = fract(uTime / P), p2 = fract(uTime / P + 0.5);
  float wx = abs(1.0 - 2.0 * p1);
  vec3 sum = vec3(0.0);
  float sheetW = uLength * 0.008;
  for (int i = 0; i < 128; i++) {
    if (float(i) >= uSteps) break;
    vec3 l = ro + rd * (t0 + (float(i) + j) * dt);   // the box's frame
    vec3 u = l + 0.5;                                  // 0 … 1
    vec3 m = uLo + u * uMetres;                        // bake metres
    vec3 f = texture(uField, cubeAt(u, uN, uSeg)).rgb;
    float hull = (f.b * 255.0 - 128.0) / 127.0 * uRange;
    if (hull < 0.0) break;                             // the hull: nothing behind it is seen
    float rho = f.r * f.r;
    float T = f.g;
    float g = mix(grainAt(m, p1 * P), grainAt(m, p2 * P), wx);
    float gas = rho * (0.25 + 1.5 * g * g);
    // the air's lines, white in the hottest of the layer
    vec3 c = mix(uGlow, vec3(1.0, 0.94, 0.88) * length(uGlow), smoothstep(0.55, 1.0, T)) * gas * T * T;
    // what comes off the hull, burnt: a hot body, close to it and in the streaks torn off its edges
    float burnt = (1.0 - smoothstep(0.0, uLength * 0.04, hull)) * T;
    c += heatGlow(mix(1300.0, 2400.0, T)) * burnt * gas * 0.6;
    // the shock: a sheet at the stand-off and its cone, brightest edge on, gone half a length past the tail
    float shock = hull - (uStand + max(0.0, m.z - uNose) * uCone);
    float sheet = exp(-(shock * shock) / (sheetW * sheetW)) * (1.0 - smoothstep(uTail, uTail + 0.5 * uLength, m.z));
    float hot = 1.0 - smoothstep(uNose, uTail, m.z) * 0.8;
    c += mix(uGlow, vec3(length(uGlow)), 0.6) * sheet * hot * 0.35;
    sum += c;
  }
  // (each step stands for its length through the gas, in hull lengths)
  vec3 col = sum * dt * length(uMetres) / uLength * uBurn * uGain;
  if (max(col.r, max(col.g, col.b)) < 1e-4) discard;
  gl_FragColor = vec4(col, 1.0);
}`;

export function createEntryBurn({ level = 'high', grain = null } = {}) {
  const group = new THREE.Group();
  group.name = 'entry:burn';
  group.visible = false;
  const uniforms = {
    uField: { value: null },
    uFlow: { value: null },
    uGrain: { value: grain },
    uInv: { value: new THREE.Matrix4() },
    uMetres: { value: new THREE.Vector3(1, 1, 1) },
    uLo: { value: new THREE.Vector3() },
    uN: { value: 64 },
    uSeg: { value: 2 },
    uSteps: { value: BURN.steps[level] ?? BURN.steps.mid },
    uBurn: { value: 0 },
    uTime: { value: 0 },
    uSpeed: { value: 1 },
    uRange: { value: 1 },
    uStand: { value: 0 },
    uCone: { value: 0 },
    uNose: { value: 0 },
    uTail: { value: 0 },
    uLength: { value: 1 },
    uGlow: { value: new THREE.Color('#c88cff') },
    uGain: { value: 1.6 },
  };
  const material = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms,
    side: THREE.BackSide,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
  box.name = 'entry:burn:box';
  box.matrixAutoUpdate = false;
  box.matrixWorldAutoUpdate = false;
  box.frustumCulled = false;
  box.renderOrder = 6;
  group.add(box);
  // (a hidden copy for the scene's warm-up: the program is made before the first dive)
  const warm = new THREE.Mesh(box.geometry, material);
  warm.name = 'entry:burn:warm';
  warm.visible = false;
  group.add(warm);

  let meta = null;
  let worn = null;
  let parts = [];
  const flow = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const up = new THREE.Vector3();
  const X = new THREE.Vector3();
  const Y = new THREE.Vector3();
  const Z = new THREE.Vector3();
  const rot = new THREE.Matrix3();
  const at = new THREE.Vector3();

  return {
    group,
    warm,
    // the bake: its two cubes and its JSON (a ship's own, at the level's size)
    bake({ field, flow: velocity, meta: m }) {
      meta = m;
      uniforms.uField.value = field;
      uniforms.uFlow.value = velocity;
      uniforms.uN.value = m.size;
      uniforms.uSeg.value = m.segments;
      const { x, y, z } = m.box;
      const mid0 = (m.hull[0] + m.hull[1]) / 2;
      uniforms.uMetres.value.set(x[1] - x[0], y[1] - y[0], z[1] - z[0]);
      uniforms.uLo.value.set(x[0], y[0], z[0]);
      uniforms.uSpeed.value = m.speedMax;
      uniforms.uRange.value = m.hullRange;
      uniforms.uStand.value = m.standOff;
      uniforms.uCone.value = Math.tan(m.beta);
      uniforms.uNose.value = m.nose;
      uniforms.uTail.value = m.tail ?? m.hull[1];
      uniforms.uLength.value = m.hull[1] - m.hull[0];
      return mid0;
    },
    wear(model) {
      const root = model?.group ?? model ?? null;
      if (root === worn) return parts.length;
      worn = root;
      parts = hullParts(root).map((source) => ({ source, box: new THREE.Box3() }));
      return parts.length;
    },
    update({ ship, dir, size, burn, glow = null, t = 0, to = null }) {
      const on = burn > 0.001 && !!meta && !!uniforms.uField.value;
      group.visible = on;
      if (!on) return;
      flow.copy(dir);
      mid.copy(ship);
      if (to) {
        flow.applyMatrix3(rot.setFromMatrix4(to)).normalize();
        mid.applyMatrix4(to);
      }
      const scale = to ? Math.cbrt(Math.abs(to.determinant())) : 1;
      let length = size * scale;
      if (parts.length) {
        worn.updateWorldMatrix?.(true, true);
        for (const p of parts) {
          if (!p.source.geometry.boundingBox) p.source.geometry.computeBoundingBox();
          p.box.copy(p.source.geometry.boundingBox).applyMatrix4(p.source.matrixWorld);
        }
        const span = spanAlong(
          parts.map((p) => p.box),
          flow,
        );
        if (span) {
          mid.copy(span.mid);
          length = span.size;
        }
      }
      // the box's frame: z down the flow (the bake's air streams to +z), y the ship's up, x across
      Z.copy(flow).negate();
      if (worn) up.setFromMatrixColumn(worn.matrixWorld, 1);
      else up.set(0, 1, 0);
      X.crossVectors(up, Z);
      if (X.lengthSq() < 1e-8) X.set(1, 0, 0).cross(Z);
      X.normalize();
      Y.crossVectors(Z, X);
      const fit = burnFit(meta, length);
      const sx = fit.max[0] - fit.min[0];
      const sy = fit.max[1] - fit.min[1];
      const sz = fit.max[2] - fit.min[2];
      at.copy(mid)
        .addScaledVector(X, (fit.min[0] + fit.max[0]) / 2)
        .addScaledVector(Y, (fit.min[1] + fit.max[1]) / 2)
        .addScaledVector(Z, (fit.min[2] + fit.max[2]) / 2);
      box.matrixWorld.set(
        X.x * sx, Y.x * sy, Z.x * sz, at.x,
        X.y * sx, Y.y * sy, Z.y * sz, at.y,
        X.z * sx, Y.z * sy, Z.z * sz, at.z,
        0, 0, 0, 1,
      );
      box.matrix.copy(box.matrixWorld);
      uniforms.uInv.value.copy(box.matrixWorld).invert();
      uniforms.uBurn.value = burn;
      uniforms.uTime.value = t;
      if (glow) uniforms.uGlow.value.set(glow);
    },
    hide() {
      group.visible = false;
    },
    box: () => box,
    dispose() {
      group.removeFromParent();
      box.geometry.dispose();
      material.dispose();
      parts = [];
      worn = null;
    },
  };
}
