// The auroral belt follows a tilted great circle, so the pilot can follow it
// all the way round the Curve. The dark lane between its folds lets the
// Citadel and the worlds read against it. One draw, on a camera-centred dome.
import * as THREE from 'three';
import { SUN } from './places';

const VERT = `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAG = `
uniform float uTime;
uniform vec3 uSun;
uniform vec3 uNight;
uniform vec3 uDusk;
uniform vec3 uTeal[3];
uniform vec3 uBerry[3];
uniform vec4 uGal[3];
uniform vec3 uGalCol[3];
varying vec3 vDir;

// A value noise without trigonometric hashes. All samples use directions
// on the sphere, so the folds and stars meet across the dome's UV seam.
vec3 hash33(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}

float noise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec4 low = vec4(hash33(i).x, hash33(i + vec3(1,0,0)).x,
                  hash33(i + vec3(0,1,0)).x, hash33(i + vec3(1,1,0)).x);
  vec4 high = vec4(hash33(i + vec3(0,0,1)).x, hash33(i + vec3(1,0,1)).x,
                   hash33(i + vec3(0,1,1)).x, hash33(i + vec3(1,1,1)).x);
  vec4 layer = mix(low, high, f.z);
  vec2 row = mix(layer.xz, layer.yw, f.x);
  return mix(row.x, row.y, f.y);
}

float stroke(float x, float width) {
  float aa = max(fwidth(x), 0.0001);
  return 1.0 - smoothstep(width - aa, width + aa, abs(x));
}

vec3 skyPaint(vec3 d) {
  vec3 col = mix(uNight, uDusk, 0.06 + 0.7 * pow(max(dot(d, uSun), 0.0), 2.0));
  // The blue-green and mulberry banks meet above the Citadel, off its bow.
  float sea = smoothstep(-0.45, 0.45, d.z + 0.38 * d.y);
  vec3 shade = mix(uBerry[0], uTeal[0], sea);
  vec3 face = mix(uBerry[1], uTeal[1], sea);
  vec3 edge = mix(uBerry[2], uTeal[2], sea);
  // The cool violet fold bridges the two banks above the ship.
  face.b += 0.13 * (1.0 - abs(2.0 * sea - 1.0));
  float broad = noise(d * 3.8 + 4.7);
  float cloud = noise(d * 10.0 + vec3(broad * 2.5, 9.1, -1.3));
  float curl = noise(d * 22.0 + cloud * 2.3);
  float tide = dot(d, vec3(0.11, 0.88, 0.46)) +
    0.10 * sin(5.0 * d.z + 3.0 * d.x) + 0.11 * (broad - 0.5);
  float fold = tide + (cloud - 0.5) * 0.18 + (curl - 0.5) * 0.048;
  float width = 0.17 + 0.23 * broad;
  float bank = 1.0 - smoothstep(0.018, width, abs(fold));
  col = mix(col, shade, bank * bank * 0.91);

  // Tapered shelves of cel colour, divided by one darker river of dust.
  // A few sections catch the light, as on the edge of a painted cloud.
  float shelf = fold - 0.068 * sin(5.8 * d.z - 8.2 * d.x + cloud * 4.0);
  float bankLight = (0.3 + 0.7 * cloud) * (0.6 + 0.4 * broad);
  col = mix(col, face, (1.0 - smoothstep(0.02, 0.15, abs(shelf))) * bankLight * 0.60);
  col = mix(col, shade * 0.48, stroke(shelf + 0.039, 0.027) * 0.66);
  col = mix(col, face, stroke(fold - 0.06, 0.018) * (0.3 + 0.5 * cloud));
  float lit = smoothstep(0.35, 0.72, cloud);
  float ink = stroke(shelf + 0.009, 0.0032) * lit;
  ink += stroke(fold - 0.080, 0.0017) * smoothstep(0.4, 0.65, curl);
  col = mix(col, edge, min(0.78, ink * 0.77));
  return col;
}

// One bright speck per occupied cell. The angular anti-aliasing gives
// subpixel stars a dimmer core on the tablet tier instead of a glitter.
float stars(vec3 d, float scale, float chance, float size, bool rays) {
  vec3 c = floor(d * scale);
  vec3 h = hash33(c);
  vec3 at = normalize(c + 0.18 + h * 0.64);
  vec3 offset = (d - at) * scale;
  float r = length(offset);
  float aa = max(length(fwidth(d)) * scale * 0.45, 0.001);
  float radius = size * (0.6 + 0.8 * h.z);
  float lit = (1.0 - smoothstep(max(0.0, radius - aa), radius + aa, r)) * min(1.0, radius / aa);
  if (rays) {
    vec3 right = normalize(cross(at, vec3(0.0, 1.0, 0.001)));
    vec2 q = abs(vec2(dot(offset, right), dot(offset, cross(at, right))));
    float pulse = 0.76 + 0.24 * sin(uTime * 0.55 + h.y * 25.0);
    float ray = min(q.x + 6.5 * q.y, q.y + 6.5 * q.x);
    lit += (1.0 - smoothstep(0.0, radius * 5.6 * pulse, ray)) * 0.85;
  }
  return h.x < chance ? min(lit, 1.0) : 0.0;
}

vec3 galaxy(vec3 col, vec3 d, vec4 g, vec3 paint) {
  vec3 at = g.xyz;
  if (dot(d, at) < 0.98) return col;
  vec3 right = normalize(cross(at, vec3(0, 1, 0)));
  vec2 uv = vec2(dot(d, right), dot(d, cross(at, right))) / g.w;
  vec2 q = vec2(uv.x, (uv.y + uv.x * 0.30) * 2.4);
  float r = length(q);
  float taper = 1.0 - smoothstep(0.5, 1.0, r);
  float phase = 2.0 * atan(q.y, q.x + 0.000001) - 7.2 * sqrt(r) + uTime * 0.014;
  float arm = 0.5 + 0.5 * cos(phase);
  col = mix(col, paint, taper * (0.04 + 0.46 * smoothstep(0.54, 0.95, arm)));
  return mix(col, mix(paint, vec3(1.0), 0.45), 0.9 * (1.0 - smoothstep(0.02, 0.15, r)));
}

void main() {
  vec3 d = normalize(vDir);
  vec3 col = skyPaint(d);
  for (int i = 0; i < 3; i++) col = galaxy(col, d, uGal[i], uGalCol[i]);

  float dust = stars(d, 190.0, 0.070, 0.056, false);
  float dots = stars(d, 81.0, 0.085, 0.070, false);
  float spark = stars(d, 31.0, 0.032, 0.052, true);
  col = mix(col, vec3(0.48, 0.64, 0.88), dust * 0.48);
  col = mix(col, vec3(0.91, 0.83, 0.70), dots * 0.82);
  col = mix(col, vec3(0.87, 0.97, 1.0), spark);

  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

// Direction and angular radius of three distant galaxies. From the Citadel
// the first reads just above the bank, apart from the cruiser's silhouette.
const GALAXIES = [
  [[-1.0, 0.27, 0.47], 0.067, '#e9bcac'],
  [[0.62, 0.48, -0.76], 0.054, '#df9cba'],
  [[0.1, -0.6, 0.79], 0.041, '#f5bd94'],
];
const palette = (colours) => colours.map((colour) => new THREE.Color(colour));

export function createSky(parent, { small = false } = {}) {
  const geo = new THREE.SphereGeometry(1, small ? 40 : 56, small ? 24 : 32);
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      uTime: { value: 0 },
      uSun: { value: new THREE.Vector3(...SUN.at).normalize() },
      uNight: { value: new THREE.Color('#0b1028') },
      uDusk: { value: new THREE.Color('#35325f') },
      uTeal: { value: palette(['#134461', '#2c9398', '#92e6cf']) },
      uBerry: { value: palette(['#393061', '#ac5898', '#ffb2bd']) },
      uGal: { value: GALAXIES.map(([dir, radius]) => new THREE.Vector4(...new THREE.Vector3(...dir).normalize().toArray(), radius)) },
      uGalCol: { value: palette(GALAXIES.map(([, , colour]) => colour)) },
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
