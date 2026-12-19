// Windows in the Curve, all on one mesh: the walled-off realities
// (bubbles.js), each a hole in the wall's film onto another universe's
// space. Each little patch follows the wall's curvature, and only the pixels
// a window covers have to draw what is through it.
//
// What is through it is a place, not a picture: the eye's ray is carried on
// through the hole into that universe and traced against what is there, so
// it shifts as the ship flies past, as a thing seen through a porthole does.
// There: that universe's own stars, points on black with a breath of its
// gas in its colour; its sun, a disc as bright as a sun is, where the window
// faces it; and a world, a sphere lit by that sun alone with a night side
// that is night, air along its limb, bands or continents by its kind, and on
// some a ring that the world's shadow falls across. The five kinds are the
// five palettes (palettes.js): each universe keeps its colour of light.
//
// The hole's edge is the film's: where the film curls into the hole it is
// thick, so it mirrors hard, and it catches the Curve's sun as a glint that
// runs round the lip in the film's interference colours. Nothing glows
// round it and nothing is inked.
//
// createWindows(parent, list, { small }) → { update(t), dispose() }

import * as THREE from 'three';
import { BUBBLE_PALETTES } from './bubbles';
import { CURVE_EDGE, SUN } from './places';
import { HEAT, SUN_COLOUR } from './sun';

const VERT = /* glsl */ `
attribute vec4 site;
attribute vec2 realm;
uniform float uRadius;
uniform vec3 uSunAt;
varying vec2 vFace;
varying vec3 vMouth;
varying vec3 vEye;
varying vec3 vSun;
varying vec2 vRealm;
void main() {
  vec3 facing = site.xyz;
  vec3 east = normalize(cross(facing, vec3(0., 1., 0.)));
  vec3 up = cross(east, facing);
  vec2 q = position.xy;
  vec3 world = normalize(facing + (east * q.x + up * q.y) * site.w / uRadius) * uRadius;
  // the eye, and the Curve's sun, from the window's middle in the window's own axes (x east, y up, z out through
  // it), in window radii
  vec3 mid = facing * uRadius;
  vec3 e = cameraPosition - mid;
  vEye = vec3(dot(e, east), dot(e, up), dot(e, facing)) / site.w;
  vec3 s = uSunAt - mid;
  vSun = normalize(vec3(dot(s, east), dot(s, up), dot(s, facing)));
  vec3 mouth = world - mid;
  vMouth = vec3(dot(mouth, east), dot(mouth, up), dot(mouth, facing)) / site.w;
  vFace = q;
  vRealm = realm;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
}`;

const FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uGas[5];
uniform vec3 uLand[5];
uniform vec3 uStar[5];
uniform vec3 uSunCol;
varying vec2 vFace;
varying vec3 vMouth;
varying vec3 vEye;
varying vec3 vSun;
varying vec2 vRealm;

float hash3(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.11, 0.17, 0.13));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
vec3 hash33(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}
float vnoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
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
// that universe's stars: a point to a cell of the sky, most faint and a few bright, never finer than a pixel
vec3 starsAt(vec3 d, float scale, float seed, float footprint) {
  vec3 c = floor(d * scale);
  vec3 h = hash33(c + seed);
  vec3 at = normalize(c + 0.2 + 0.6 * h);
  float r = length(d - at) * scale;
  float size = max(0.035, footprint * scale * 0.9);
  float light = pow(h.x, 7.0) * 2.4 + 0.05;
  float warm = h.y;
  vec3 tint = mix(vec3(0.72, 0.82, 1.0), vec3(1.0, 0.82, 0.62), warm);
  return h.z < 0.3 ? tint * light * exp(-r * r / (size * size)) * min(1.0, (0.035 * 0.035) / (size * size) * 6.0) : vec3(0.0);
}

void main() {
  int kind = int(vRealm.x + 0.5);
  float seed = vRealm.y;
  // the hole's outline: all but round, and never still
  vec2 q = vFace;
  q.x += q.y * (seed - 0.5) * 0.3;
  q.x *= 1.06 + seed * 0.14;
  float rad = length(q);
  float angle = atan(q.y, q.x + 0.00001);
  float tide = uTime * 0.2 + seed * 18.;
  float edge = 0.97 + 0.016 * sin(3. * angle + tide) + 0.009 * sin(7. * angle - tide);
  float d = rad - edge;
  float aa = max(fwidth(d), 0.0008);
  float lip = 0.025; // the film's curled edge, in window radii

  // the eye's ray, on through the hole
  vec3 from = vMouth;
  vec3 ray = normalize(from - vEye);
  float footprint = length(fwidth(ray));
  if (d > lip + aa) discard;

  vec3 gas = uGas[kind];
  vec3 land = uLand[kind];
  vec3 star = uStar[kind];

  // that universe's sun: where it stands, from the realm's own seed, always out past the window
  // (in one window in three it stands out past the hole, seen through it, its world a crescent; in the rest it
  // is behind the eye's side of the hole and its world is nearly full)
  float sa = seed * 37.0 + float(kind) * 2.1;
  float deep = fract(seed * 13.3) > 0.66 ? 0.75 : -0.5;
  vec3 sun = normalize(vec3(cos(sa) * 0.7, 0.3 + 0.35 * sin(sa * 1.7), deep));
  // its sky: stars, and its gas glowing in its colour, brightest in knots
  vec3 col = starsAt(ray, 150.0, seed * 91.0, footprint) + starsAt(ray, 64.0, seed * 53.0 + 7.0, footprint) * 1.5;
  float cloud = fbm(ray * 3.1 + seed * 31.0);
  float knot = smoothstep(0.38, 0.73, cloud);
  float structure = fbm(ray * 9.0 + seed * 7.0 + cloud * 1.4);
  float filament = pow(1.0 - min(1.0, abs(structure - 0.51) * 6.0), 3.0);
  col *= mix(1.0, 0.56, knot * smoothstep(0.6, 0.76, structure));
  col += mix(gas, star, 0.20 * filament) * knot * knot * (0.06 + 0.15 * knot + 0.18 * filament);
  float toSun = dot(ray, sun);
  col += star * (6.0 * smoothstep(0.99955, 0.99975, toSun) + 0.5 * pow(max(toSun, 0.0), 900.0) + 0.02 * pow(max(toSun, 0.0), 40.0));

  // its world, out past the hole: where, how big, and which way its axis leans
  // (seen from far across the Curve the rays through a hole run all but side by side, so what shows whole is
  // what is smaller than the hole: the world is, its ring is cut by the lip)
  vec3 at = vec3((fract(seed * 9.1) - 0.5) * 0.7, 0.2 - 0.45 * fract(seed * 7.3), 1.6 + 1.8 * fract(seed * 3.7));
  float size = 0.34 + 0.3 * fract(seed * 5.1);
  vec3 axis = normalize(vec3(0.35 * sin(seed * 40.0), 1.0, 0.3 * cos(seed * 23.0)));
  vec3 oc = from - at;
  float b = dot(oc, ray);
  float c2 = dot(oc, oc) - size * size;
  float disc = b * b - c2;
  float miss = sqrt(max(dot(oc, oc) - b * b, 0.0)); // (how near the ray passes its middle)
  float hitT = -b - sqrt(max(disc, 0.0));
  bool ringed = fract(seed * 11.7) > 0.5;
  // its ring: a thin disc about its axis
  float ringT = -dot(oc, axis) / (dot(ray, axis) + 1e-5);
  vec3 onRing = oc + ray * ringT;
  float ringR = length(onRing) / size;
  float ring = ringed && ringT > 0.0 ? smoothstep(1.35, 1.42, ringR) * (1.0 - smoothstep(2.25, 2.35, ringR)) * (0.35 + 0.65 * vnoise(vec3(ringR * 38.0, seed * 9.0, 0.0))) * (1.0 - 0.8 * smoothstep(1.78, 1.82, ringR) * (1.0 - smoothstep(1.86, 1.9, ringR))) : 0.0;

  if (disc > 0.0 && hitT > 0.0) {
    vec3 n = normalize(oc + ray * hitT);
    float day = dot(n, sun);
    // its face: bands round its axis for a giant, land and sea for a rock; the kind says which
    float lat = dot(n, axis);
    vec3 p = n * 2.4 + seed * 17.0;
    float bands = 0.5 + 0.5 * sin(lat * (9.0 + 8.0 * fract(seed * 3.1)) + 2.6 * (fbm(p * 1.3 + vec3(0.0, lat * 3.0, 0.0)) - 0.5));
    float ground = smoothstep(0.36, 0.64, fbm(p * 1.1) + 0.25 * (fbm(p * 3.7 + 11.0) - 0.5));
    float face = kind == 2 || kind == 4 ? bands : ground;
    vec3 albedo = mix(land * 0.55, mix(gas, vec3(0.9), 0.25), face) * (0.75 + 0.5 * fbm(p * 5.0));
    float weather = kind == 2 || kind == 4 ? 0.0 : smoothstep(0.52, 0.7, fbm(p * 2.3 + 40.0 + vec3(uTime * 0.004, 0.0, 0.0)));
    albedo = mix(albedo, vec3(0.92), weather * 0.85);
    // lit by its sun alone, the day fading to night over a little more than the sun's width, the ring's shadow
    // across it; its night side is the stars' light and no more
    float lit = smoothstep(-0.06, 0.22, day) * max(day, 0.0) * 0.85 + 0.15 * smoothstep(-0.06, 0.22, day);
    float sunRingT = -size * dot(n, axis) / (dot(sun, axis) + 1e-5);
    float sunRingR = length(n + sun * (sunRingT / size));
    float ringShade = ringed && sunRingT > 0.0 ? smoothstep(1.35, 1.48, sunRingR) * (1.0 - smoothstep(2.20, 2.35, sunRingR)) : 0.0;
    vec3 world = albedo * star * lit * 1.12 * (1.0 - 0.5 * ringShade) + albedo * 0.0025;
    // its air: thickest seen along the limb, lit on the day side and through the terminator
    float graze = pow(1.0 - max(dot(n, -ray), 0.0), 3.0);
    world += mix(gas, star, 0.35) * graze * smoothstep(-0.25, 0.3, day) * 0.5;
    col = world;
    // (the ring across its face, where it is nearer than the world's own surface)
    if (ring > 0.0 && ringT < hitT) col = mix(col, mix(land, star, 0.55) * 0.55 * max(dot(sun, axis) * sign(dot(-ray, axis)), 0.12), ring * 0.85);
  } else {
    // past its limb: the last of its air against the sky
    float over = miss / size - 1.0;
    if (b < 0.0) col += mix(gas, star, 0.35) * exp(-over * 38.0) * smoothstep(-0.4, 0.4, dot(normalize(oc + ray * -b), sun)) * 0.4;
    if (ring > 0.0) {
      // the ring beside it, in the world's shadow where the world stands between it and the sun
      vec3 rp = onRing;
      float along = dot(rp, sun);
      float off = length(rp - sun * along);
      float shade = along < 0.0 && off < size ? 0.04 : 1.0;
      col = mix(col, mix(land, star, 0.55) * 0.6 * (0.25 + 0.75 * abs(dot(sun, axis))) * shade, ring * 0.9);
    }
  }

  // the hole's lip: the film curled thick, a mirror that catches the Curve's sun, in the film's colours
  float inLip = smoothstep(-lip - aa, -lip + aa, d);
  vec2 out2 = normalize(q + 1e-5);
  vec3 lipNormal = normalize(vec3(out2, -0.6));
  float grazing = 1.0 - abs(dot(lipNormal, ray));
  vec3 halfWay = normalize(vSun - ray + 1e-5);
  float catchSun = pow(max(dot(lipNormal, halfWay), 0.0), 30.0);
  float flow = angle * 3.0 + tide * 0.45 + seed * 6.2831853 + 2.0 * grazing;
  vec3 sheen = 0.5 + 0.5 * cos(flow + vec3(0.0, 2.1, 4.2));
  vec3 film = mix(vec3(0.14, 0.98, 0.66), vec3(1.0, 0.72, 0.22), sheen.r);
  film = mix(film, 0.4 + 0.6 * sheen, 0.33);
  float width = max(0.0075, aa * 0.7);
  float crossLip = (d - 0.002) / width;
  float ridge = exp(-crossLip * crossLip) * 0.0075 / width;
  vec3 lipCol = film * (0.07 + 0.1 * grazing + ridge * (0.48 + 0.45 * grazing) + uSunCol * catchSun * 0.44);
  col = mix(col, lipCol, inLip);
  float cover = 1.0 - smoothstep(lip - aa, lip + aa, d);
  gl_FragColor = vec4(col, cover);
}`;

export function createWindows(parent, list, { small = false } = {}) {
  const patch = new THREE.PlaneGeometry(2.1, 2.1, 6, 6);
  const geo = new THREE.InstancedBufferGeometry();
  geo.setIndex(patch.index);
  geo.setAttribute('position', patch.getAttribute('position'));
  geo.setAttribute('site', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((b) => [...b.dir, b.size])), 4));
  geo.setAttribute('realm', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((b) => [b.palette, b.seed])), 2));
  geo.instanceCount = list.length;
  patch.dispose();
  // (each palette's colours as light: linear)
  const colours = (key) => BUBBLE_PALETTES.map((p) => new THREE.Color(p[key]));
  const mat = new THREE.ShaderMaterial({
    name: 'curve.windows',
    uniforms: {
      uRadius: { value: CURVE_EDGE },
      uTime: { value: 0 },
      uGas: { value: colours('a') },
      uLand: { value: colours('b') },
      uStar: { value: colours('rim') },
      uSunAt: { value: new THREE.Vector3(...SUN.at) },
      uSunCol: { value: new THREE.Vector3(...SUN_COLOUR).multiplyScalar(2 * HEAT) },
    },
    // (a level draws every window whole: a lighter one takes an octave off its noise)
    defines: { OCT: small ? 3 : 4 },
    vertexShader: VERT,
    fragmentShader: FRAG,
    depthWrite: false,
    transparent: true,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'dimensional-windows';
  mesh.frustumCulled = false;
  mesh.renderOrder = -6;
  parent.add(mesh);
  return {
    update(t) { mat.uniforms.uTime.value = t; },
    dispose() {
      parent.remove(mesh);
      geo.dispose();
      mat.dispose();
    },
  };
}
