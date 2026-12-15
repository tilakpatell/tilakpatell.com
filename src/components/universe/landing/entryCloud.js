// Integrate the deck in successive depth-tested slices behind the hull.
// The same 3D field runs through them all. Each sees the approaching air
// from a different distance, and each samples the density toward the star.
// The first instances fill the view at successive depths. The remaining
// instances carry wisps through the same light in front of the camera.
// Reuse the sky's tiling volume. The sky owns it across entries.
import * as THREE from 'three';
import { skyFine } from '../sky/fine';

// the puffs fade out over this much (map units) down to a floor as far
// under the ship's middle
const FLOOR = 0.3;
// and thin out as they come up to the lens, on how far their middle is in
// front of it: all there at `full`, gone by `gone`, each that much further
// out per unit of the puff's size (a big one fills the view sooner)
const NEAR = { gone: [0.08, 0.1], full: [0.25, 0.55] };
export const nearGone = (size) => NEAR.gone[0] + NEAR.gone[1] * size;

const vertexShader = `
attribute vec4 aPuff;
attribute vec2 aLook;
uniform vec3 uUp;
uniform vec3 uRight;
uniform vec3 uTop;
uniform vec3 uForward;
uniform vec3 uEye;
uniform float uScale;
varying vec3 vPoint;
varying vec3 vRay;
uniform float uFar;
uniform float uDepth;
varying vec4 vPuff;
varying float vRadius;
void main() {
  vec4 view = modelViewMatrix * vec4(aPuff.xyz, 1.0);
  // A negative size encodes a slice's distance behind the ship, in hull
  // lengths. Fit its corners to the actual lens, even on a shaken frame.
  if (aPuff.w < 0.0) {
    float depth = min(uFar, length(view.xyz) - aPuff.w * length(modelViewMatrix[0].xyz) / uScale);
    vec2 extent = depth / vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
    view.xyz = vec3(2.0 * position.xy * extent, -depth);
    vRay = view.x * uRight + view.y * uTop - view.z * uForward;
    vPoint = uEye + vRay * uScale;
    vRadius = -1.0;
    gl_Position = uDepth > 0.0 ? projectionMatrix * view : vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  // The puff fades at the lens by its centre depth. Its corners may
  // still be a long way away when the camera passes through.
  float alpha = aLook.x * smoothstep(${NEAR.gone[0].toFixed(2)} + ${NEAR.gone[1].toFixed(2)} * aPuff.w, ${NEAR.full[0].toFixed(2)} + ${NEAR.full[1].toFixed(2)} * aPuff.w, -view.z);
  float c = cos(aLook.y);
  float s = sin(aLook.y);
  vec2 corner = vec2(c * position.x - s * position.y, s * position.x + c * position.y);
  view.xy += corner * aPuff.w;
  vPuff = vec4(uv, alpha, dot(corner, (mat3(modelViewMatrix) * uUp).xy));
  vRadius = distance(view.xyz, modelViewMatrix[3].xyz);
  gl_Position = projectionMatrix * view;
}`;

const fragmentShader = `
precision highp sampler3D;
uniform sampler3D uFine;
uniform vec3 uSun;
uniform vec3 uUp;
uniform vec3 uCloud;
uniform float uDepth;
uniform float uDeck;
varying vec3 vPoint;
varying vec3 vRay;
uniform sampler2D uMap;
uniform float uFloor;
varying vec4 vPuff;
varying float vRadius;
vec4 wisp(float daylight) {
  vec4 tex = texture2D(uMap, vPuff.xy);
  float a = tex.a * vPuff.z * uDeck * smoothstep(uFloor, uFloor + ${FLOOR.toFixed(2)}, vRadius);
  if (a < 0.002) discard;
  float light = (0.18 + 0.82 * daylight) * (0.82 + 0.3 * vPuff.w) * (0.7 + 0.35 * tex.r);
  return vec4(uCloud * light, a);
}
vec4 sliceLight(float daylight) {
  vec3 ray = normalize(vRay);
  float cosSun = dot(ray, uSun);
  // A forward scattering lobe through droplets, cool skylight in shadow.
  float halo = 0.086 / pow(max(0.15, 1.36 - 1.2 * cosSun), 1.5);
  float elevation = dot(ray, uUp);
  vec3 sky = mix(vec3(0.89, 0.94, 1.0), vec3(0.22, 0.45, 0.86), smoothstep(-0.15, 0.65, elevation));
  vec3 light = sky * (0.07 + 0.72 * daylight) + daylight * halo;
  float density = 1.0;
  if (uDeck > 0.0) {
    // Positions in ship lengths, with the coarse eddies breaking up
    // the smaller ones. The same field farther up the light ray casts
    // a soft shadow into a bank and lets its exposed edges shine.
    vec3 p = vPoint * 0.021;
    vec4 large = texture(uFine, p);
    vec3 q = p * 3.61 + 0.047 * (large.gba - 0.5);
    float shape = 0.68 * large.r + 0.32 * texture(uFine, q).g;
    #ifndef FEWER_SAMPLES
      shape += 0.15 * (texture(uFine, q * 4.17).b - 0.5);
      shape += 0.06 * (texture(uFine, q * 14.91).a - 0.5);
    #endif
    float occlusion = texture(uFine, p + 0.026 * uSun).r;
    float transmittance = exp(-2.7 * max(0.0, occlusion - 0.28));
    float bank = smoothstep(0.19, 0.77, shape);
    vec3 ambient = vec3(0.38, 0.49, 0.68) * (0.23 + daylight * 0.65);
    vec3 direct = vec3(1.0, 0.92, 0.78) * daylight * (0.97 + halo) * transmittance;
    vec3 scatter = ambient * (1.0 - 0.4 * bank) + direct;
    light = mix(light, scatter, uDeck);
    density = mix(1.0, 0.33 + 1.67 * bank, uDeck);
  }
  return vec4(uCloud * light, 1.0 - exp(-density * uDepth));
}
void main() {
  float daylight = smoothstep(-0.24, 0.38, dot(uSun, uUp));
  gl_FragColor = vRadius < 0.0 ? sliceLight(daylight) : wisp(daylight);
  #include <colorspace_fragment>
}`;

export function createEntryCloud(small, texture) {
  const uniforms = {
    uMap: { value: texture },
    uFloor: { value: 0 },
    uFar: { value: 45000 },
    uFine: { value: skyFine() },
    uCloud: { value: new THREE.Color() },
    uUp: { value: new THREE.Vector3() },
    uRight: { value: new THREE.Vector3() },
    uTop: { value: new THREE.Vector3() },
    uForward: { value: new THREE.Vector3() },
    uEye: { value: new THREE.Vector3() },
    uSun: { value: new THREE.Vector3() },
    uScale: { value: 1 },
    uDeck: { value: 0 },
    uDepth: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    vertexShader, fragmentShader, uniforms,
    defines: small ? { FEWER_SAMPLES: 1 } : {},
    transparent: true, depthTest: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
  });
  const update = ({ ship, dir, size, up, cam, sun, t, cloud, murk, slices }) => {
    uniforms.uFloor.value = ship.length() - FLOOR;
    const forward = uniforms.uForward.value.subVectors(cam.look, cam.pos).normalize();
    const right = uniforms.uRight.value.crossVectors(forward, cam.up).normalize();
    uniforms.uTop.value.crossVectors(right, forward).normalize();
    uniforms.uUp.value.copy(up);
    uniforms.uSun.value.copy(sun ?? up);
    uniforms.uScale.value = 1 / size;
    uniforms.uEye.value.subVectors(cam.pos, ship).multiplyScalar(1 / size).addScaledVector(dir, t * 1.2);
    uniforms.uDeck.value = cloud;
    // Beer–Lambert transmittance, divided evenly among the slices.
    uniforms.uDepth.value = -Math.log(Math.max(0.00001, 1 - murk)) / slices;
  };
  return { material, color: uniforms.uCloud.value, update };
}
