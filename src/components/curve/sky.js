// The Curve's sky. The Curve is a universe of its own, so its sky is not
// ours: it is drawn to the universe map's standard from its own numbers.
//
// Three things, all riding with the camera:
//   - its stars, points of light (lib/three/starLook.js, as every sky on the
//     site draws a star that is a place): skyStars.js makes them, each a
//     class at a distance, so most are faint and a few bright;
//   - its band, baked once into a cube: glowing gas along a tilted great
//     circle, in the two lights a real nebula shines by and the Curve's two
//     colours at once, doubly ionised oxygen's blue-green and hydrogen's
//     red; dark dust across it that takes the blue first; the unresolved
//     light of the band's far stars, and the bulge toward its middle. The
//     blue-green bank and the mulberry one meet off the Citadel's bow, as
//     they did when the sky was painted;
//   - three neighbour galaxies, spirals seen at their own tilts, drawn each
//     frame from where the eye looks so they stay sharp under a narrow lens.
//
// Nothing here is toned or glows by itself: the values are light, in the
// scene's own unit, and the Curve's lens (the universe map's post chain)
// exposes them with the rest. bake(renderer) draws the band; until then the
// dome shows the galaxies alone. `cube` is the band's cube, for what metal
// reflects (scene.js's environment).
//
// createSky(parent, { level, small }) → { cube, bake(renderer), update(camera, t), setRatio(r), dispose() }
// BAKE: a face of the band's cube in pixels, by lib/device's detail level

import * as THREE from 'three';
import { STAR_FRAG, STAR_OUT, STAR_UNIFORMS, starDefines, starUniforms } from '../../lib/three/starLook';
import { BAND_AXIS, curveStars, starCount } from './skyStars';

// (the map's lens is narrow, 34°, so the sky is magnified: the more pixels a face, the sharper its filaments)
export const BAKE = Object.freeze({ ultra: 2048, high: 1536, mid: 1024, low: 512 });
export const bakeSize = (level) => BAKE[level] ?? BAKE.high;
const OCTAVES = Object.freeze({ ultra: 7, high: 7, mid: 6, low: 5 });
const STAR_R = 100; // how far out the points sit (they are drawn on the far plane whatever this is)

// the way the blue-green bank lies from the mulberry one, and where the band's bulge is
const SPLIT = new THREE.Vector3(0, 0.38, 1).normalize();
const CORE = new THREE.Vector3(0.94, -0.26, 0.22).normalize();
// the two lights, linear: [O III] at 496 and 501 nm, and hydrogen's red with its blue-green line mixed in
const TEAL = [0.018, 0.57, 0.49];
const BERRY = [0.71, 0.055, 0.28];
const GOLD = [1.0, 0.82, 0.62]; // the far stars' light, unresolved

// where each neighbour galaxy lies, how big it is (radians), how far it leans from face-on, which way its long
// axis runs, how its arms wind, and its seed
const GALAXIES = [
  { dir: [-1.0, 0.27, 0.47], r: 0.067, lean: 1.05, turn: 0.5, wind: 2.6, seed: 3.1 },
  { dir: [0.62, 0.48, -0.76], r: 0.054, lean: 0.55, turn: 2.1, wind: -3.1, seed: 7.7 },
  { dir: [0.1, -0.6, 0.79], r: 0.041, lean: 1.28, turn: 1.2, wind: 2.2, seed: 12.4 },
];

const NOISE = /* glsl */ `
float hash3(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.11, 0.17, 0.13));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float vnoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}`;

const DIR_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// The band, drawn once. Noise twisted by noise, so the gas has filaments
// and cavities and not the even mottle of a single fbm; a ridged field for
// the shock fronts, where it is brightest and reddest.
const BAND_FRAG = /* glsl */ `
uniform vec3 uAxis;
uniform vec3 uSplit;
uniform vec3 uCore;
uniform vec3 uTeal;
uniform vec3 uBerry;
uniform vec3 uGold;
uniform float uSeed;
varying vec3 vDir;
${NOISE}
float fbm(vec3 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < OCT; i++) {
    s += a * vnoise(p);
    p = p * 2.03 + vec3(1.7, 9.2, 3.4);
    a *= 0.5;
  }
  return s;
}
// ridges: bright along the creases of the noise, each octave weighed by the one before so a crest carries fine
// crests and the flats stay flat
float ridge(vec3 p) {
  float s = 0.0;
  float a = 0.5;
  float w = 1.0;
  for (int i = 0; i < OCT; i++) {
    float n = 1.0 - abs(2.0 * vnoise(p) - 1.0);
    n *= n;
    s += a * n * w;
    w = clamp(n * 1.7, 0.0, 1.0);
    p = p * 2.07 + vec3(4.1, 2.7, 8.3);
    a *= 0.5;
  }
  return s;
}
void main() {
  vec3 d = normalize(vDir);
  float lat = dot(d, uAxis);
  // (bent a little, once: bent hard, noise through noise comes out as marbling, which no gas does)
  vec3 w1 = vec3(fbm(d * 1.4 + vec3(11.3, 0.0, 0.0)), fbm(d * 1.4 + vec3(0.0, 27.1, 0.0)), fbm(d * 1.4 + vec3(0.0, 0.0, 43.7))) - 0.5;
  vec3 q = d + 0.38 * w1;
  // where along the band the gas piles up, and how far its mid-line wanders
  float broad = fbm(q * 1.1 + 3.1);
  float thick = smoothstep(0.36, 0.62, broad);
  float width = mix(0.06, 0.25, thick);
  float mid = lat + 0.13 * (fbm(d * 1.9 + 60.0) - 0.5);
  float band = exp(-(mid * mid) / (width * width));

  // the gas. What glows goes with the square of how much gas there is along the line of sight, so thin gas
  // is very faint and a knot is bright: a wide range, and no edge drawn round anything
  vec3 q2 = q * 3.1 + 0.55 * (vec3(fbm(q * 2.7 + 5.0), fbm(q * 2.7 + 9.0), fbm(q * 2.7 + 13.0)) - 0.5);
  float dens = smoothstep(0.26, 0.78, fbm(q2));
  float glow = dens * dens * mix(0.72, 1.12, dens);
  // sheets of it seen edge-on: thin bright wisps, coarse and fine, only where there is gas to make them
  float wisp = pow(ridge(q2 * 1.9 + 7.0), 2.2) + 0.6 * pow(ridge(q2 * 4.6 + 19.0), 2.6);
  float gas = band * (0.08 + 0.92 * thick) * (glow + 1.28 * wisp * dens);
  // and thin gas well off the band, in long faint streamers: the sky between is not a cut-out
  float high = exp(-(mid * mid) / 0.2) * (1.0 - band);
  gas += high * 0.032 * pow(ridge(q * 2.2 + 33.0), 2.0) * smoothstep(0.35, 0.7, broad);

  // which light. In a cloud lit from inside, the oxygen glows blue-green at the hot heart and the hydrogen red
  // round it; and across the whole sky the Curve has its two banks, which meet off the Citadel's bow
  float sea = smoothstep(-0.45, 0.45, dot(d, uSplit) + 0.4 * (fbm(q * 1.6 + 80.0) - 0.5));
  float oxygen = clamp(mix(smoothstep(0.2, 0.7, glow), sea, 0.72) + 0.25 * (sea - 0.5), 0.0, 1.0);
  vec3 light = mix(uBerry, uTeal, oxygen);
  // (only the heart of a knot runs toward white, as an exposure that holds the faint gas loses the colour of
  // the brightest)
  vec3 col = mix(light, vec3(0.9, 0.95, 1.0), 0.4 * smoothstep(0.6, 1.0, glow) * dens) * gas * 1.25;

  // the far stars' light: a thin disc along the band, in clouds, swelling to a bulge toward the Curve's middle,
  // flattened along the band as a galaxy's is
  float along = dot(d, uCore);
  float across = lat / 0.2;
  float away = (1.0 - along) / 0.16;
  float bulge = exp(-(across * across + away)) * step(0.0, along);
  float disc = exp(-(lat * lat) / (0.1 * 0.1));
  float clouds = fbm(d * 9.0 + 70.0);
  col += uGold * (disc * (0.012 + 0.05 * smoothstep(0.35, 0.7, clouds)) * (0.4 + 0.6 * smoothstep(-0.6, 0.8, along)) + bulge * (0.55 + 0.9 * clouds) * 0.17);

  // dust: cold clouds in front, with an edge, thickest down the middle of the band, in masses and in threads. It
  // dims everything behind it and takes the blue first; and where a cloud's edge faces glowing gas, the gas
  // lights its rim
  float dn = fbm(q * 4.3 + 50.0 + 0.6 * w1) + 0.1 * (ridge(q * 11.0 + 5.0) - 0.35);
  float wide = width * 1.3 + 0.06;
  float reach = exp(-(mid * mid) / (wide * wide));
  float dust = reach * smoothstep(0.5, 0.58, dn) * (0.5 + 0.5 * smoothstep(0.58, 0.74, dn));
  float edge = reach * smoothstep(0.46, 0.5, dn) * (1.0 - smoothstep(0.5, 0.55, dn));
  col *= exp(-dust * vec3(3.0, 3.5, 4.2));
  col += light * edge * (0.1 + 0.9 * dens) * band * 0.34;

  // (kept under the cube's white: only the bulge's heart gets near it)
  float top = max(col.r, max(col.g, col.b));
  if (top > 0.7) col *= (0.7 + 0.3 * (1.0 - exp(-(top - 0.7) / 0.3))) / top;
  // half a step of the cube's 8 bits either way before they round it, so its long faint gradients come out smooth
  float n = hash3(vec3(gl_FragCoord.xy, uSeed + 7.0)) - 0.5;
  col = sRGBTransferEOTF(vec4(max(sRGBTransferOETF(vec4(col, 1.0)).rgb + n / 255.0, 0.0), 1.0)).rgb;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

const DOME_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = vec4(p.xy, p.w * 0.99999, p.w); // (on the far plane, whatever its distance)
}`;

// What is drawn each frame: the band's cube, looked up the way the eye
// looks, and the three galaxies. A galaxy is a thin disc seen at its tilt:
// a warm bulge, two arms on a logarithmic spiral with young blue stars and
// the red knots where they are being made, and dust along the arms' inner
// edges.
const DOME_FRAG = /* glsl */ `
uniform samplerCube uSky;
uniform float uBaked;
uniform vec4 uGal[${GALAXIES.length}];
uniform vec4 uGalLook[${GALAXIES.length}];
varying vec3 vDir;
${NOISE}
vec3 galaxy(vec3 d, vec4 at, vec4 look) {
  float c = dot(d, at.xyz);
  if (c < cos(at.w * 1.5)) return vec3(0.0);
  vec3 right = normalize(cross(at.xyz, vec3(0.0, 1.0, 0.001)));
  vec3 up = cross(right, at.xyz);
  vec2 p = vec2(dot(d, right), dot(d, up)) / at.w;
  float ca = cos(look.y);
  float sa = sin(look.y);
  p = vec2(ca * p.x + sa * p.y, ca * p.y - sa * p.x);
  // (the disc's own plane: across its lean the picture is squeezed)
  vec2 q = vec2(p.x, p.y / max(0.18, cos(look.x)));
  float r = length(q);
  if (r > 1.35) return vec3(0.0);
  float a = atan(q.y, q.x);
  float spiral = 2.0 * a - look.z * log(r + 0.04);
  float arm = pow(0.5 + 0.5 * cos(spiral), 2.4);
  float lane = pow(0.5 + 0.5 * cos(spiral + 0.9), 3.0);
  float grain = vnoise(vec3(q * 22.0, look.w));
  float knots = smoothstep(0.62, 0.9, vnoise(vec3(q * 34.0, look.w + 9.0))) * arm;
  float disc = exp(-r / 0.26);
  // (seen near edge-on its light piles up along the line of sight)
  float pile = 1.0 / max(0.3, cos(look.x));
  vec3 col = vec3(1.0, 0.8, 0.58) * exp(-r * r / 0.012) * 0.55;
  col += vec3(1.0, 0.86, 0.7) * exp(-r / 0.09) * 0.11;
  col += mix(vec3(0.62, 0.74, 1.0), vec3(0.95, 0.9, 0.85), 1.0 - smoothstep(0.0, 0.5, r)) * disc * (0.03 + 0.2 * arm * (0.55 + 0.9 * grain)) * pile;
  col += vec3(1.0, 0.22, 0.34) * knots * disc * 0.5;
  col *= 1.0 - 0.62 * lane * smoothstep(0.05, 0.25, r) * (1.0 - smoothstep(0.7, 1.1, r)) * (0.5 + 0.5 * grain);
  return col * (1.0 - smoothstep(0.85, 1.3, r));
}
void main() {
  vec3 d = normalize(vDir);
  vec3 col = uBaked > 0.5 ? textureCube(uSky, d).rgb : vec3(0.0);
  // (the lens is narrow, so the cube is magnified past its texels: the gas is broken up finer than they are, two
  // octaves of grain that take a fifth of its light either way, so a knot keeps its threads close to)
  float fine = vnoise(d * 170.0) * 0.6 + vnoise(d * 410.0 + 7.0) * 0.4;
  col *= 0.8 + 0.4 * fine;
  for (int i = 0; i < ${GALAXIES.length}; i++) col += galaxy(d, uGal[i], uGalLook[i]);
  // (a fraction of a step either way, against bands in the faint gradients once the lens has exposed them)
  float dither = smoothstep(0.0003, 0.004, max(col.r, max(col.g, col.b)));
  col += (hash3(vec3(gl_FragCoord.xy, 3.0)) - 0.5) * 0.0015 * dither;
  gl_FragColor = vec4(max(col, 0.0), 1.0);
}`;

const STAR_VERT = /* glsl */ `
attribute float aStops; // how much of its light arrives
attribute vec3 aColor;
attribute float aSeed;
${STAR_UNIFORMS}
${STAR_OUT}
void main() {
  starOut(position, aStops, aColor, aSeed, 1.0);
}`;

export function createSky(parent, { level = 'high', small = false } = {}) {
  const made = [];
  const keep = (x) => (made.push(x), x);
  const dome = new THREE.Mesh(
    keep(new THREE.SphereGeometry(1, small ? 32 : 48, small ? 16 : 24)),
    keep(
      new THREE.ShaderMaterial({
        name: 'curve.sky',
        vertexShader: DOME_VERT,
        fragmentShader: DOME_FRAG,
        uniforms: {
          uSky: { value: null },
          uBaked: { value: 0 },
          uGal: { value: GALAXIES.map((g) => new THREE.Vector4(...new THREE.Vector3(...g.dir).normalize().toArray(), g.r)) },
          uGalLook: { value: GALAXIES.map((g) => new THREE.Vector4(g.lean, g.turn, g.wind, g.seed)) },
        },
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: false,
        toneMapped: false,
      }),
    ),
  );
  dome.name = 'curve-sky';
  dome.renderOrder = -10;
  dome.frustumCulled = false;

  const list = curveStars(starCount('ultra'), { keep: starCount(level) });
  const starGeo = keep(new THREE.BufferGeometry());
  starGeo.setAttribute('position', new THREE.BufferAttribute(list.dirs, 3));
  starGeo.setAttribute('aStops', new THREE.BufferAttribute(list.stops, 1));
  starGeo.setAttribute('aColor', new THREE.BufferAttribute(list.tints, 3));
  starGeo.setAttribute('aSeed', new THREE.BufferAttribute(list.seeds, 1));
  const starMat = keep(new THREE.ShaderMaterial({ name: 'curve.stars', vertexShader: STAR_VERT, fragmentShader: STAR_FRAG, defines: starDefines(STAR_R), uniforms: starUniforms(), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
  const stars = new THREE.Points(starGeo, starMat);
  stars.name = 'curve-stars';
  stars.renderOrder = -9;
  stars.frustumCulled = false;
  parent.add(dome, stars);

  // the band's bake: its own little scene, a camera at its middle and the cube it draws into
  let cube = null;
  let bakeMat = null;
  return {
    get cube() {
      return cube?.texture ?? null;
    },
    bake(renderer) {
      if (cube || !renderer) return;
      cube = new THREE.WebGLCubeRenderTarget(small ? BAKE.low : bakeSize(level), { type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
      bakeMat = keep(
        new THREE.ShaderMaterial({
          name: 'curve.skyBand',
          vertexShader: DIR_VERT,
          fragmentShader: BAND_FRAG,
          defines: { OCT: OCTAVES[level] ?? OCTAVES.high },
          uniforms: { uAxis: { value: new THREE.Vector3(...BAND_AXIS) }, uSplit: { value: SPLIT }, uCore: { value: CORE }, uTeal: { value: new THREE.Vector3(...TEAL) }, uBerry: { value: new THREE.Vector3(...BERRY) }, uGold: { value: new THREE.Vector3(...GOLD) }, uSeed: { value: 137 } },
          side: THREE.BackSide,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      const stage = new THREE.Scene();
      stage.add(new THREE.Mesh(dome.geometry, bakeMat));
      const eye = new THREE.CubeCamera(0.1, 10, cube);
      const was = renderer.getRenderTarget();
      eye.update(renderer, stage);
      renderer.setRenderTarget(was);
      dome.material.uniforms.uSky.value = cube.texture;
      dome.material.uniforms.uBaked.value = 1;
    },
    // the ratio the points are sized by: the lens's, as it softens (galaxy/drawnAt.js's followRatio)
    setRatio(r) {
      starMat.uniforms.uDpr.value = r;
    },
    update(camera) {
      dome.position.copy(camera.position);
      stars.position.copy(camera.position);
    },
    dispose() {
      parent.remove(dome, stars);
      for (const x of made) x.dispose();
      cube?.dispose();
      cube = null;
    },
  };
}
