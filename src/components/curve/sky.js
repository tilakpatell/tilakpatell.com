// The Curve's sky, as the show draws space: a flat deep indigo, a little
// lighter toward the Curve's sun; stars as crisp dots in three sizes, a few
// of them four-pointed twinkles that pulse; nebulae as hard-edged shapes of
// flat colour, two tones each (a fill and a lighter heart); and three
// cartoon spiral galaxies far off. No photograph, no grain, no glow past a
// star's own. One ball round the camera, drawn first and behind everything.
//
// createSky(parent, { small }) → { update(camera, t), dispose() }

import * as THREE from 'three';
import { SUN } from './places';

const VERT = `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAG = `
uniform float uTime;
uniform vec3 uSun;
uniform vec3 uDeep;
uniform vec3 uLift;
uniform vec3 uNeb[6];
uniform vec4 uGal[3];
uniform vec3 uGalCol[3];
varying vec3 vDir;

float hash3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
vec3 hash33(vec3 p) {
  return fract(sin(vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)))) * 43758.5453);
}
float noise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { return noise(p) * 0.55 + noise(p * 2.1) * 0.3 + noise(p * 4.3) * 0.15; }

// a layer of stars: one in a cell now and then, a crisp dot its size across
// (a pixel's edge, whatever the distance); a twinkle: drawn as a four-point twinkle
float stars(vec3 d, float scale, float chance, float size, float twinkle) {
  vec3 c = floor(d * scale);
  vec3 h = hash33(c);
  if (h.x > chance) return 0.0;
  vec3 at = normalize(c + 0.2 + h * 0.6);
  vec3 off = d - at;
  float r = length(off) * scale;
  float w = fwidth(r);
  float lit = 1.0 - smoothstep(size - w, size + w, r);
  if (twinkle > 0.0) {
    vec3 t1 = normalize(cross(at, vec3(0.0, 1.0, 0.0)));
    vec3 t2 = cross(at, t1);
    float u = abs(dot(off, t1)) * scale;
    float v = abs(dot(off, t2)) * scale;
    float pulse = 0.6 + 0.4 * sin(uTime * (1.2 + h.y * 2.0) + h.z * 30.0);
    float reach = size * 5.0 * pulse;
    float arms = max((1.0 - smoothstep(0.0, size * 0.5 + w, u)) * (1.0 - smoothstep(0.0, reach, v)),
                     (1.0 - smoothstep(0.0, size * 0.5 + w, v)) * (1.0 - smoothstep(0.0, reach, u)));
    lit = max(lit, arms);
  }
  return lit;
}

// a cartoon spiral galaxy: g.xyz its way, g.w its size (radians)
vec3 galaxy(vec3 d, vec4 g, vec3 col, inout float a) {
  vec3 at = normalize(g.xyz);
  vec3 t1 = normalize(cross(at, vec3(0.0, 1.0, 0.0)));
  vec3 t2 = cross(at, t1);
  vec2 q = vec2(dot(d, t1), dot(d, t2) * 1.9) / g.w; // (at a slant)
  float r = length(q);
  if (dot(d, at) < 0.0 || r > 1.2) return vec3(0.0);
  float th = atan(q.y, q.x);
  float arm = sin(2.0 * th - log(r + 0.05) * 3.2 + uTime * 0.02);
  float w = fwidth(arm);
  float armOn = smoothstep(0.35 - w, 0.35 + w, arm) * (1.0 - smoothstep(0.8, 1.0, r));
  float coreOn = 1.0 - smoothstep(0.18 - fwidth(r), 0.18 + fwidth(r), r);
  float on = max(armOn * 0.75, coreOn);
  a = max(a, on);
  return mix(col, vec3(1.0, 0.97, 0.85), coreOn) * on;
}

void main() {
  vec3 d = normalize(vDir);
  // the flat sky, a little lighter toward the sun
  vec3 col = mix(uDeep, uLift, smoothstep(0.2, 1.0, dot(d, uSun)) * 0.8);

  // nebulae: hard-edged flat shapes where a wide noise lets them be, three kinds
  float region = noise(d * 1.6 + 3.1);
  float kind = noise(d * 0.9 + 17.0);
  float n = fbm(d * 3.2 + 7.0);
  int k = kind < 0.4 ? 0 : (kind < 0.6 ? 1 : 2);
  vec3 fill = k == 0 ? uNeb[0] : (k == 1 ? uNeb[2] : uNeb[4]);
  vec3 heart = k == 0 ? uNeb[1] : (k == 1 ? uNeb[3] : uNeb[5]);
  float shape = n + (region - 0.62) * 1.3;
  float wf = fwidth(shape);
  float outer = smoothstep(0.5 - wf, 0.5 + wf, shape);
  float inner = smoothstep(0.62 - wf, 0.62 + wf, shape);
  col = mix(col, fill, outer);
  col = mix(col, heart, inner);

  // the spiral galaxies, far off
  float ga = 0.0;
  for (int i = 0; i < 3; i++) {
    float a = 0.0;
    vec3 g = galaxy(d, uGal[i], uGalCol[i], a);
    col = mix(col, g / max(a, 1e-3), a);
  }

  // the stars: small and many, middling, and a few big twinkles
  float s = stars(d, 220.0, 0.07, 0.06, 0.0) * 0.7;
  s = max(s, stars(d, 90.0, 0.08, 0.07, 0.0));
  s = max(s, stars(d, 26.0, 0.05, 0.035, 1.0));
  col = mix(col, vec3(1.0), s * (1.0 - inner * 0.5));

  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

const lin = (hex) => new THREE.Color(hex);

// three spiral galaxies, each a way across the sky, a size and a colour
const GALAXIES = [
  [[0.55, 0.35, -0.75], 0.05, '#d08ae0'],
  [[-0.7, -0.2, 0.68], 0.035, '#7ad6e8'],
  [[0.1, -0.6, 0.79], 0.028, '#f0b86a'],
];

export function createSky(parent, { small = false } = {}) {
  const sunWay = new THREE.Vector3(...SUN.at).normalize();
  const geo = new THREE.SphereGeometry(1, small ? 48 : 64, small ? 32 : 48);
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      uTime: { value: 0 },
      uSun: { value: sunWay },
      uDeep: { value: lin('#120c33') },
      uLift: { value: lin('#2a1d63') },
      uNeb: { value: ['#5b2a86', '#8e4fc4', '#1f6f78', '#39b3b0', '#8a2c6a', '#d0509a'].map(lin) },
      uGal: { value: GALAXIES.map(([w, s]) => new THREE.Vector4(...new THREE.Vector3(...w).normalize().toArray(), s)) },
      uGalCol: { value: GALAXIES.map(([, , c]) => lin(c)) },
    },
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
  });
  const ball = new THREE.Mesh(geo, mat);
  ball.name = 'curve-sky';
  ball.renderOrder = -10;
  ball.frustumCulled = false;
  parent.add(ball);
  return {
    update(camera, t) {
      ball.position.copy(camera.position);
      ball.scale.setScalar(camera.far * 0.9);
      mat.uniforms.uTime.value = t;
    },
    dispose() {
      parent.remove(ball);
      geo.dispose();
      mat.dispose();
    },
  };
}
