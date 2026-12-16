// The new planet engine's air alone (src/astra/atmosphere/), for its proof
// shots (scripts/atmosphere-shots.mjs): the sky and the sun's disc, and the
// world as a smooth sphere of grey ground (albedo 0.18) lit by the sun
// through the air and by the sky, seen through the aerial-perspective
// volume, then the film. No terrain: the air is judged by itself.
//   window.shots.place({ altKm, sunDeg, look, heading, level }) → { exposure }
import * as THREE from 'three';
import { EARTH } from '../../src/astra/atmosphere/medium.js';
import { ATMOSPHERE_GLSL } from '../../src/astra/atmosphere/glsl.js';
import { ATMOSPHERE_READ_GLSL, createAtmosphere } from '../../src/astra/atmosphere/atmosphere.js';
import { multiScatterLUT, skyIrradiance, transmittanceLUT } from '../../src/astra/atmosphere/sky.js';
import { FILM_GLSL } from '../../src/lib/three/filmTone.js';

const shots = (window.shots = { ready: false, errors: [], frames: 0, frameMs: 0 });
window.addEventListener('error', (e) => shots.errors.push(String(e.message)));
const canvas = document.getElementById('host');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(window.innerWidth, window.innerHeight, false);
const air = EARTH;
const lut = transmittanceLUT(air), ms = multiScatterLUT(air, lut);
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1e6);
let atm = createAtmosphere(air, { level: 'ultra' });
let atmLevel = 'ultra';
const state = { up: new THREE.Vector3(0, 1, 0), alt: 0.002, sun: new THREE.Vector3(0, 1, 0), exposure: 3, sunLight: [1, 1, 1], skyLight: [0, 0, 0] };

const frag = /* glsl */ `
precision highp float;
${ATMOSPHERE_GLSL}
${ATMOSPHERE_READ_GLSL}
${FILM_GLSL}
uniform mat4 uInvProj, uCamWorld;
uniform vec2 uFrame;
uniform float uExposure;
uniform vec3 uSunLight, uSkyLight;
out vec4 frag;
const float SUN_RADIANCE = 1. / (3.14159265 * .004675 * .004675);
void main() {
  vec2 uv = gl_FragCoord.xy / uFrame;
  vec4 v = uInvProj * vec4(uv * 2. - 1., 1., 1.);
  vec3 dir = normalize((uCamWorld * vec4(normalize(v.xyz / v.w), 0.)).xyz);
  float b = uAtmRadii.x, r = b + uAtmAlt, mu = dot(dir, uAtmUp);
  float disc = -uAtmAlt * (2. * b + uAtmAlt) + r * mu * r * mu;
  vec3 col;
  if (mu < 0. && disc >= 0.) {
    float km = uAtmAlt * (2. * b + uAtmAlt) / max(1e-9, -r * mu + sqrt(disc));
    vec3 n = normalize(uAtmUp * r + dir * km);
    float muS = dot(n, uAtmSun);
    vec3 E = atmSunTransmittance(b, muS) * max(0., muS) + uSkyLight * (.5 + .5 * dot(n, uAtmUp));
    vec3 ground = .18 / 3.14159265 * E;
    vec3 through, glow;
    if (uAtmAlt > uAtmRadii.y - b) glow = atmMarch(uAtmUp, uAtmAlt, dir, uAtmSun, km, 32, through);
    else atmAerial(uv, km, through, glow);
    col = ground * through + glow;
  } else {
    col = atmSky(dir);
    float cosSun = dot(dir, uAtmSun);
    if (cosSun > cos(.004675)) col += SUN_RADIANCE * atmSunTransmittance(r, dot(uAtmUp, uAtmSun)) ;
  }
  vec3 c = film(col * uExposure);
  // sRGB encode (the canvas is sRGB)
  c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c));
  frag = vec4(c, 1.);
}`;
const uniforms = { ...atm.uniforms, uInvProj: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() }, uFrame: { value: new THREE.Vector2(canvas.width, canvas.height) }, uExposure: { value: 3 }, uSunLight: { value: new THREE.Vector3() }, uSkyLight: { value: new THREE.Vector3() } };
const material = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, vertexShader: 'in vec3 position; void main(){ gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: frag, depthTest: false, depthWrite: false });
const quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), material);
quad.frustumCulled = false;
const scene = new THREE.Scene();
scene.add(quad);
const quadCam = new THREE.Camera();

shots.place = ({ altKm = 0.002, sunDeg = 45, look = 0, heading = 90, level = 'ultra' }) => {
  if (level !== atmLevel) {
    atm.dispose();
    atm = createAtmosphere(air, { level });
    atmLevel = level;
    Object.assign(uniforms, atm.uniforms);
  }
  const s = (sunDeg * Math.PI) / 180;
  state.sun.set(Math.cos(s), Math.sin(s), 0);
  state.alt = altKm;
  const h = (heading * Math.PI) / 180, l = (look * Math.PI) / 180;
  const fwd = new THREE.Vector3(Math.cos(l) * Math.cos(h), Math.sin(l), Math.cos(l) * Math.sin(h));
  camera.position.set(0, 0, 0);
  camera.up.set(0, 1, 0);
  camera.lookAt(fwd);
  camera.updateMatrixWorld();
  // the camera's light meter: the light on flat ground where it stands (sun and sky)
  const eye = [0, air.bottom + Math.min(altKm, 99), 0];
  const sky = skyIrradiance(air, { eye, normal: [0, 1, 0], sun: [state.sun.x, state.sun.y, 0], lut, ms, rings: 4, around: 8 });
  atm.update(renderer, { camera, up: state.up, altKm, sun: state.sun });
  const sunE = atm.sunLight().map((c) => c * Math.max(0, state.sun.y));
  const E = 0.2126 * (sunE[0] + sky[0]) + 0.7152 * (sunE[1] + sky[1]) + 0.0722 * (sunE[2] + sky[2]);
  uniforms.uSkyLight.value.set(...sky);
  // follows the light by 0.6 of its stops (as a camera exposed for a sunset's sky, not its dim ground), from 3 at noon's light of 1
  uniforms.uExposure.value = Math.min(3 * 4096, 3 * Math.max(E, 1e-9) ** -0.6);
  return { exposure: uniforms.uExposure.value, E };
};

function frame() {
  const t0 = performance.now();
  uniforms.uInvProj.value.copy(camera.projectionMatrixInverse);
  uniforms.uCamWorld.value.copy(camera.matrixWorld);
  atm.update(renderer, { camera, up: state.up, altKm: state.alt, sun: state.sun });
  renderer.setRenderTarget(null);
  renderer.render(scene, quadCam);
  shots.frameMs = Math.round(performance.now() - t0);
  shots.frames++;
  window.requestAnimationFrame(frame);
}
shots.ready = true;
window.requestAnimationFrame(frame);
