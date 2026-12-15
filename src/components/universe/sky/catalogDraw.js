// Astra's HYG point photometry and OpenNGC apparent ellipses. The catalogues
// are already in the Galactic texture's frame, with angles and sizes intact.
import * as THREE from 'three';
import { ASTRA_SKY_LIGHT, STAR_PROFILE, starQuad } from '../../../lib/three/starLook';
import { SEEN_GLSL, seenUniforms } from './seen';
import { skyMaterial } from './shaders';

const starVertex = /* glsl */ `
attribute float aAbsolute;
attribute vec3 aTint;
uniform vec3 uEye;
uniform float uRatio, uGain;
${SEEN_GLSL}
varying vec3 vLight;
varying vec2 vPixels;
void main() {
  vec3 offset = position - uEye;
  float pc = max(length(offset), 0.0001);
  float mag = aAbsolute + 5.0 * log2(pc * 0.1) / log2(10.0);
  float flux = exp2(clamp((5.7 - mag) * 0.81, -12.0, 6.6));
  float radius = 1.3 + min(7.0, pow(flux, 0.46));
  // Astra's amplitude: min(2.1, flux) at its gain of .66, drawn down to .021.
  float amp = min(2.1, flux) * 0.66 * uGain;
  // (each star's own slow twinkle: sky/seen.js's seenTwinkle, seeded by where it is)
  vLight = aTint * amp * seenTwinkle(fract(dot(position, vec3(12.9898, 78.233, 37.719)) * 0.1031), amp);
  // Astra's sprite, max(1, uPixel r 2.4).
  float natural = uRatio * radius * 2.4;
  gl_PointSize = ${starQuad('natural')};
  vPixels = vec2(natural, gl_PointSize);
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(offset / pc * 5095.0, 1.0);
  // (kept only if it would pass Astra's cut seenMag() magnitudes fainter: sky/seen.js)
  float kept = min(2.1, exp2(clamp((5.7 - mag - seenMag()) * 0.81, -12.0, 6.6))) * 0.66 * uGain;
  gl_Position = kept >= 0.021 ? vec4(clip.xy, clip.w * 0.99999, clip.w) : vec4(2.0, 2.0, 2.0, 1.0);
}`;
const starFragment = /* glsl */ `
varying vec3 vLight;
varying vec2 vPixels;
${ASTRA_SKY_LIGHT}
${STAR_PROFILE}
void main() {
  // Astra's two Gaussians in its sky target's units, then its decode.
  gl_FragColor = vec4(astraSkyLight(vLight * starProfile(vPixels.y * (gl_PointCoord - 0.5), vPixels.y)), 1.0);
  #include <colorspace_fragment>
}`;

const galaxyVertex = /* glsl */ `
attribute vec3 aDirection, aMajor;
attribute vec3 aShape; // ratio, morphology, catalogue number
uniform float uHeight;
varying vec2 vDisc;
varying vec3 vShape;
void main() {
  vDisc = position.xy;
  float radius = length(aMajor);
  float across = radius * projectionMatrix[1][1] * uHeight;
  // Conserve the light of unresolved widths over at least one screen pixel.
  float width = max(aShape.x, 1.0 / max(across, 1.0));
  vShape = vec3(aShape.yz, aShape.x / width);
  vec3 minor = cross(aDirection, aMajor) * width;
  vec3 dir = aDirection + position.x * aMajor + position.y * minor;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(dir * 5095.0, 1.0);
  gl_Position = across > 0.75 ? vec4(p.xy, p.w * 0.99999, p.w) : vec4(2.0, 2.0, 2.0, 1.0);
}`;
const galaxyFragment = /* glsl */ `
uniform float uGain;
${SEEN_GLSL}
varying vec2 vDisc;
varying vec3 vShape;
void main() {
  float r = length(vDisc);
  float edge = 1.0 - smoothstep(0.65, 1.0, r);
  float spiral = step(0.5, vShape.x) * (1.0 - step(2.5, vShape.x));
  float arm = cos(2.0 * (atan(vDisc.y, vDisc.x + 0.00001) + 1.9 * log(r + 0.12)) + vShape.y);
  float resolve = 1.0 - smoothstep(0.035, 0.17, fwidth(r));
  float disc = exp(-3.6 * r) * (1.0 + 0.35 * spiral * arm * resolve);
  float bulge = exp(-mix(8.0, 14.0, spiral) * r);
  float bar = exp(-length(vDisc * vec2(6.0, 19.0))) * step(1.5, vShape.x) * spiral;
  vec3 col = vec3(1.0, 0.80, 0.64) * (0.45 * bulge + 0.13 * bar)
    + mix(vec3(0.77, 0.72, 0.66), vec3(0.63, 0.72, 0.85), spiral) * disc * 0.21;
  gl_FragColor = vec4(col * edge * vShape.z * uGain * seenDiffuse(), 1.0);
  #include <colorspace_fragment>
}`;
const blend = { transparent: true, depthTest: true, blending: THREE.AdditiveBlending };

export function catalogStars(data, common) {
  const rows = new THREE.InterleavedBuffer(data, 7);
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.InterleavedBufferAttribute(rows, 3, 0));
  geom.setAttribute('aAbsolute', new THREE.InterleavedBufferAttribute(rows, 1, 3));
  geom.setAttribute('aTint', new THREE.InterleavedBufferAttribute(rows, 3, 4));
  const material = skyMaterial({ ...blend, name: 'sky.hyg', vertexShader: starVertex, fragmentShader: starFragment, uniforms: { ...common, ...seenUniforms() } });
  const stars = new THREE.Points(geom, material);
  stars.frustumCulled = false;
  stars.renderOrder = -19.15;
  return stars;
}

export function catalogGalaxies(data, common) {
  const rows = new THREE.InstancedInterleavedBuffer(data, 9);
  const geom = new THREE.InstancedBufferGeometry();
  const plane = new THREE.PlaneGeometry(2, 2);
  geom.index = plane.index;
  geom.setAttribute('position', plane.getAttribute('position'));
  geom.setAttribute('aDirection', new THREE.InterleavedBufferAttribute(rows, 3, 0));
  geom.setAttribute('aMajor', new THREE.InterleavedBufferAttribute(rows, 3, 3));
  geom.setAttribute('aShape', new THREE.InterleavedBufferAttribute(rows, 3, 6));
  geom.instanceCount = rows.count;
  const uHeight = { value: 1 };
  const material = skyMaterial({ ...blend, name: 'sky.openngc', side: THREE.DoubleSide, forceSinglePass: true,
    vertexShader: galaxyVertex, fragmentShader: galaxyFragment, uniforms: { uHeight, ...common, ...seenUniforms() } });
  const galaxies = new THREE.Mesh(geom, material);
  const viewport = new THREE.Vector4();
  galaxies.onBeforeRender = (renderer) => { uHeight.value = renderer.getCurrentViewport(viewport).w; };
  galaxies.frustumCulled = false;
  galaxies.renderOrder = -19.75;
  return galaxies;
}
