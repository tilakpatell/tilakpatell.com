// Space outside the Falcon's and the X-wing's glass: a sky of stars and a
// faint nebula, a planet with its atmosphere lit from one side by a far sun,
// and the jump to lightspeed. The jump is drawn in the world, beyond the
// glass, so the canopy's frame stays in front of it: stars a little way
// ahead stretch into lines as the ship speeds up, curl in the tunnel of blue
// light, and the white flash on the way out. All of it is drawn in the
// outside pass (scene.js), before the cockpit.

import * as THREE from 'three';
import { glowSprite, rng } from './kit';
import { starField, stirOf } from './starField';
import { TUNNEL_VOLUME_GLSL, loadTunnelVolume, volumeUniforms } from '../hyperspace3d/tunnelVolume';
import { TUNNEL_LOOK } from '../hyperspace3d/tunnel';

// A sky: a sphere of stars (points, varied in size and colour) and the
// nebula behind them (domain-warped noise on the view direction, so it has
// no seams).
const NEBULA_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
const NEBULA_FRAG = /* glsl */ `
uniform vec3 uA;
uniform vec3 uB;
uniform vec3 uDeep;
uniform float uFade;
uniform vec3 uBand;
varying vec3 vDir;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
  return v;
}
void main() {
  vec3 d = normalize(vDir);
  vec3 q = vec3(fbm(d * 2.2), fbm(d * 2.2 + 5.2), fbm(d * 2.2 + 9.7));
  float n = fbm(d * 3.0 + q * 2.4);
  // a band across the sky, where the nebula gathers (a galaxy's plane)
  float band = exp(-pow(dot(d, normalize(uBand)) * 3.2, 2.0));
  float cloud = smoothstep(0.42, 0.95, n) * (0.35 + 0.65 * band);
  vec3 col = uDeep + mix(uA, uB, smoothstep(0.3, 0.8, q.x)) * cloud;
  // dark lanes of dust through the band
  col *= 1.0 - 0.55 * smoothstep(0.55, 0.75, fbm(d * 7.0 + 3.0)) * band;
  gl_FragColor = vec4(col * uFade, 1.0);
}
`;

const STAR_VERT = /* glsl */ `
attribute float aSize;
attribute vec3 aColor;
uniform float uPx;
uniform float uFade;
varying vec3 vColor;
varying float vPx;
void main() {
  vColor = aColor * uFade;
  vPx = aSize * uPx;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aSize * uPx;
}
`;
const STAR_FRAG = /* glsl */ `
varying vec3 vColor;
varying float vPx;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c) * 2.0;
  // a sharp core a pixel or so across (its fall in pixels, so a star two
  // pixels wide still lights its four) and a faint halo round the bright
  // ones: a pinprick, not a blob
  float rp = d * 0.5 * vPx;
  float a = exp(-rp * rp * 1.4) + 0.18 * pow(max(1.0 - d, 0.0), 3.0);
  gl_FragColor = vec4(vColor * a, a);
}
`;

export function sky({ seed = 4, count = 5200, radius = 1800, nebula = ['#2a3f7a', '#6a2f6e'], deep = '#020309', band = [0.3, 1, 0.25] } = {}) {
  const group = new THREE.Group();
  const nebU = {
    uA: { value: new THREE.Color(nebula[0]) },
    uB: { value: new THREE.Color(nebula[1]) },
    uDeep: { value: new THREE.Color(deep) },
    uFade: { value: 1 },
    uBand: { value: new THREE.Vector3(...band) },
  };
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 48, 24),
    new THREE.ShaderMaterial({ vertexShader: NEBULA_VERT, fragmentShader: NEBULA_FRAG, uniforms: nebU, side: THREE.BackSide, depthWrite: false, toneMapped: false }),
  );
  dome.renderOrder = -10;
  group.add(dome);

  // (where each is, its size and its light: ./starField.js, by magnitude)
  const { pos, size, col } = starField(rng(seed), { count, radius, band });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  const starU = { uPx: { value: 1 }, uFade: { value: 1 } };
  const stars = new THREE.Points(
    geo,
    new THREE.ShaderMaterial({ vertexShader: STAR_VERT, fragmentShader: STAR_FRAG, uniforms: starU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
  );
  stars.renderOrder = -9;
  stars.frustumCulled = false;
  group.add(stars);
  return {
    group,
    // px: the renderer's pixel ratio; fade: 1 shown … 0 gone (in the jump)
    set({ px, fade }) {
      if (px != null) starU.uPx.value = px;
      if (fade != null) {
        starU.uFade.value = fade;
        nebU.uFade.value = fade;
      }
    },
  };
}

// A planet: its map wrapped round a sphere, lit from `sun` (a direction),
// with a thin atmosphere that glows on its lit limb and a softer one in the
// dark. `night` lights the dark side (city lights or lava), optional.
const ATMO_VERT = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
varying vec3 vW;
void main() {
  vN = normalize(normalMatrix * normal);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vV = -mv.xyz;
  vW = normalize((modelMatrix * vec4(normal, 0.0)).xyz);
  gl_Position = projectionMatrix * mv;
}
`;
const ATMO_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uSun;
uniform float uStrength;
varying vec3 vN;
varying vec3 vV;
varying vec3 vW;
void main() {
  float rim = 1.0 - abs(dot(normalize(vN), normalize(vV)));
  float lit = smoothstep(-0.25, 0.6, dot(normalize(vW), normalize(uSun)));
  float a = pow(rim, 2.4) * (0.15 + 0.85 * lit) * uStrength;
  gl_FragColor = vec4(uColor * a, a);
}
`;

export function planet({ map, radius = 100, sun = [1, 0.3, 0.4], atmosphere = '#9fc2ff', strength = 1.2, tint = 0xffffff, ambient = 0.03 } = {}) {
  const group = new THREE.Group();
  const sunDir = new THREE.Vector3(...sun).normalize();
  const mat = new THREE.MeshStandardMaterial({ map: map ?? null, color: tint, roughness: 0.95, metalness: 0 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(radius, 96, 64), mat);
  group.add(body);
  const atmo = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 1.035, 96, 64),
    new THREE.ShaderMaterial({
      vertexShader: ATMO_VERT,
      fragmentShader: ATMO_FRAG,
      uniforms: { uColor: { value: new THREE.Color(atmosphere) }, uSun: { value: sunDir }, uStrength: { value: strength } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      toneMapped: false,
    }),
  );
  group.add(atmo);
  // its own light, so the rest of the scene can be lit differently
  const light = new THREE.DirectionalLight(0xfff4e6, 2.6);
  light.position.copy(sunDir).multiplyScalar(radius * 10);
  light.target = body;
  group.add(light, light.target);
  const amb = new THREE.AmbientLight(0x8090b0, ambient);
  group.add(amb);
  return { group, body, spin: (dt) => (body.rotation.y += dt * 0.004) };
}

// The jump to lightspeed, in the world ahead of the ship (which flies down
// −z): stars on a long cylinder round the way ahead come at you faster and
// faster, each a streak as long as the distance it covers while the eye
// holds its light; at the jump they curl round the vanishing point and the
// mottled blue tunnel opens; a flash on the way out. update() takes the
// throttle (0…1) and the tunnel (0…1).
const STREAK_SEG = 8;
const STREAK_VERT = /* glsl */ `
attribute vec2 aRow;   // x: 0 head .. 1 tail; y: side (-1..1)
attribute vec4 aStar;  // x: angle, y: radius, z: depth phase, w: size
attribute vec2 aLook;  // x: tint, y: brightness
uniform float uTravel;
uniform float uLen;
uniform float uDepth;
uniform float uSwirl;
uniform float uTunnel;
uniform float uFade;
uniform vec2 uView;
uniform float uPx;
varying float vAcross;
varying float vF;
varying float vGlow;
varying vec3 vColor;

vec3 at(float z) {
  // the swirl turns the far end more, so long streaks curve
  float a = aStar.x + uSwirl * clamp(-z / uDepth, 0.0, 1.0) * (0.4 + 0.6 * aLook.x);
  return vec3(cos(a) * aStar.y, sin(a) * aStar.y, z);
}
vec2 px(vec4 c) { return c.xy / c.w * 0.5 * uView; }

void main() {
  float zh = -mod(aStar.z * uDepth - uTravel, uDepth) - 0.5;
  float zt = zh - uLen;
  float f = aRow.x;
  float z = mix(zh, zt, f);
  float zA = mix(zh, zt, max(0.0, f - 0.06));
  float zB = mix(zh, zt, min(1.0, f + 0.06));
  vec4 hv = modelViewMatrix * vec4(at(zh), 1.0);
  // nothing behind the eye
  float hide = step(-0.2, hv.z);
  vec4 pv = modelViewMatrix * vec4(at(z), 1.0);
  vec4 av = modelViewMatrix * vec4(at(zA), 1.0);
  vec4 bv = modelViewMatrix * vec4(at(zB), 1.0);
  pv.z = min(pv.z, -0.2);
  av.z = min(av.z, -0.2);
  bv.z = min(bv.z, -0.2);
  vec4 pc = projectionMatrix * pv;
  vec2 pp = px(pc);
  vec2 pa = px(projectionMatrix * av);
  vec2 pb = px(projectionMatrix * bv);
  vec2 dir = pb - pa;
  float len = length(dir);
  dir = len > 0.001 ? dir / len : vec2(1.0, 0.0);
  vec2 side = vec2(-dir.y, dir.x);
  float near = clamp(1.0 + zh / uDepth, 0.0, 1.0);
  float w = (0.55 + 1.6 * near * near) * aStar.w * uPx;
  float cap = f < 0.01 ? -w : f > 0.99 ? w : 0.0;
  vec2 p = pp + dir * cap + side * aRow.y * (w + uPx);
  vAcross = aRow.y;
  vF = f;
  // fade in out of the far dark, so nothing pops
  float arrive = 1.0 - smoothstep(uDepth * 0.7, uDepth, -zh);
  vGlow = aLook.y * arrive * uFade * (1.0 - hide) * (0.55 + 0.45 * near);
  // real stellar temperature colours (warm gold / white / blue-white) shifting to tunnel blue
  vec3 warm = vec3(1.0, 0.82, 0.58);
  vec3 neutral = vec3(1.0, 0.97, 0.94);
  vec3 cool = vec3(0.74, 0.88, 1.0);
  vec3 stellar = mix(mix(warm, neutral, smoothstep(0.0, 0.45, aLook.x)), cool, smoothstep(0.45, 1.0, aLook.x));
  vec3 tunnelBlue = mix(vec3(0.48, 0.72, 1.0), vec3(0.72, 0.88, 1.0), aLook.x);
  vColor = mix(stellar, tunnelBlue, smoothstep(0.0, 0.85, uTunnel));
  gl_Position = vec4(p / (0.5 * uView) * pc.w, pc.z, pc.w);
}
`;
const STREAK_FRAG = /* glsl */ `
varying float vAcross;
varying float vF;
varying float vGlow;
varying vec3 vColor;
void main() {
  float a = 1.0 - smoothstep(0.35, 1.0, abs(vAcross));
  a *= vGlow * mix(1.0, 0.15, vF * vF);
  gl_FragColor = vec4(vColor * a * 1.6, a);
}
`;

const TUNNEL_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 mv = modelViewMatrix * vec4(position, 0.0);
  mv.w = 1.0;
  gl_Position = projectionMatrix * mv;
}
`;
const TUNNEL_FRAG = /* glsl */ `
uniform float uTime;
uniform float uOn;
uniform float uSrgb;
uniform float uWind;
uniform float uTurn;
uniform float uFlow;
uniform float uRound;
uniform vec3 uDeep;
uniform vec3 uMid;
uniform vec3 uAzure;
uniform vec3 uViolet;
uniform vec3 uPale;
uniform vec3 uCore;
varying vec3 vDir;

const float TAU = 6.2831853;
const float PI = 3.1415927;
${TUNNEL_VOLUME_GLSL}

float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float noise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1.0, 0.0, 0.0)), f.x), mix(hash(i + vec3(0.0, 1.0, 0.0)), hash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(hash(i + vec3(0.0, 0.0, 1.0)), hash(i + vec3(1.0, 0.0, 1.0)), f.x), mix(hash(i + vec3(0.0, 1.0, 1.0)), hash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}
float cloud(vec3 p) {
  float a = 0.5;
  float sum = 0.0;
  for (int i = 0; i < 4; i++) {
    sum += a * noise(p);
    p = p * 2.03 + vec3(1.7, 9.2, 3.1);
    a *= 0.5;
  }
  return sum;
}
float cloud3(vec3 p) {
  float a = 0.5;
  float sum = 0.0;
  for (int i = 0; i < 3; i++) {
    sum += a * noise(p);
    p = p * 2.03 + vec3(1.7, 9.2, 3.1);
    a *= 0.5;
  }
  return sum / 0.875;
}

void main() {
  vec3 d = normalize(vDir);
  float lenXY = length(d.xy);
  float ang = lenXY > 1e-5 ? atan(d.y, d.x) : 0.0;
  float r = lenXY / max(-d.z, 0.001);
  // smooth wrap across the side horizon into dark ultramarine tunnel walls behind you
  float rWall = min(lenXY / max(abs(d.z), 0.15), 3.2);
  float ahead = smoothstep(-0.15, 0.25, -d.z);
  float depth = 0.5 / max(rWall, 0.012);
  float flow = uTime * uFlow;
  float turn = ang + depth * uWind + uTime * uTurn;
  vec2 ring = vec2(cos(turn), sin(turn));
  float far = smoothstep(2.2, 10.0, depth) * ahead;

  float n;
  float lit;
  vec3 c;
  if (uVolOn > 0.5) {
    vec4 vol = tunnelVolume(ang, rWall, uTime, uDeep, uMid, uAzure, uViolet, uPale);
    c = vol.rgb;
    n = vol.a;
    lit = smoothstep(0.15, 0.9, dot(vol.rgb, vec3(0.2126, 0.7152, 0.0722)) / max(uPale.g, 1e-3));
  } else {
    n = cloud(vec3(ring * 2.2, depth * 1.6 + flow * 0.6));
    c = mix(uDeep, uMid, smoothstep(0.18, 0.7, n));
    float w = cloud3(vec3(ring * 4.2 + 3.0, depth * 1.4 + flow * 0.55));
    float ridge = pow(1.0 - abs(2.0 * w - 1.0), 4.0);
    lit = ridge * smoothstep(0.3, 0.7, n);
    float lav = smoothstep(0.55, 0.8, noise(vec3(ring * 1.8 + 11.0, depth * 0.6 + flow * 0.25)));
    c = mix(c, mix(uAzure, uViolet, lav * 0.75), smoothstep(0.12, 0.55, lit) * 0.85);
    c = mix(c, uPale, smoothstep(0.5, 0.95, lit) * 0.45);
  }
  float d2 = 0.28 / max(rWall, 0.012);
  float v = cloud3(vec3(ring * 3.2 + 7.0, d2 * 2.4 + flow * 0.9));
  c += mix(uMid, uAzure, 0.7) * smoothstep(0.58, 0.9, v) * (1.0 - far) * 0.22;
  float band = pow(0.5 + 0.5 * sin((depth * 0.32 + flow * 0.45) * TAU + n * 2.5), 6.0);
  c *= 0.88 + 0.24 * band;
  // looking aft (d.z >= 0): dark ultramarine tunnel walls behind you
  c = mix(uDeep + c * 0.28, c, ahead);
  // cockpit linear HDR exposure factor on the tunnel walls before adding the forward heart
  c *= 0.58;
  // blazing blue-white heart ahead (-d.z > 0) + subtle violet/blue haze
  float fwdGate = smoothstep(0.0, 0.18, -d.z);
  c = mix(c, mix(uMid, uPale, 0.3) * 0.58, far * 0.32);
  c *= 1.0 + (0.07 / (r + 0.045)) * fwdGate;
  c += (mix(uPale, uCore, 1.0 - smoothstep(0.0, 0.06, r)) * (0.0016 / (r * r + 0.00045)) + uViolet * 0.58 * exp(-r * r / 0.05) * 0.12) * fwdGate;
  // clean filmic highlight shoulder so low (no lensPass) never clips flat white
  vec3 over_ = max(c - 0.62, 0.0);
  c = min(c, 0.62) + 0.38 * (1.0 - exp(-over_ / 0.38));
  if (uSrgb > 0.5) c = pow(max(c, 0.0), vec3(1.0 / 2.2));
  gl_FragColor = vec4(c, uOn);
}
`;

const additive = { blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false, toneMapped: false };
const smooth01 = (x) => {
  const k = Math.min(1, Math.max(0, x));
  return k * k * (3 - 2 * k);
};

const toLinear = ([r, g, b]) => {
  const c = new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace);
  return new THREE.Vector3(c.r, c.g, c.b);
};

export function hyperspace({ count = 1800, depth = 260, inner = 2.5, outer = 60, seed = 21, level, srgb = false } = {}) {
  const r = rng(seed);
  const group = new THREE.Group();
  const row = new Float32Array((STREAK_SEG + 1) * 4);
  const idx = [];
  for (let s = 0; s <= STREAK_SEG; s++) {
    const f = s / STREAK_SEG;
    row.set([f, -1, f, 1], s * 4);
    if (s < STREAK_SEG) {
      const v0 = s * 2;
      idx.push(v0, v0 + 1, v0 + 2, v0 + 1, v0 + 3, v0 + 2);
    }
  }
  const star = new Float32Array(count * 4);
  const look = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const rad = inner + Math.pow(r(), 0.75) * (outer - inner);
    star.set([r() * Math.PI * 2, rad, r(), 0.6 + r() * 0.8], i * 4);
    look.set([r(), 0.35 + Math.pow(r(), 0.6) * 0.65], i * 2);
  }
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('aRow', new THREE.Float32BufferAttribute(row, 2));
  geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((STREAK_SEG + 1) * 6), 3));
  geo.setIndex(idx);
  geo.setAttribute('aStar', new THREE.InstancedBufferAttribute(star, 4));
  geo.setAttribute('aLook', new THREE.InstancedBufferAttribute(look, 2));
  geo.instanceCount = count;
  const u = {
    uTravel: { value: 0 },
    uLen: { value: 0 },
    uDepth: { value: depth },
    uSwirl: { value: 0 },
    uTunnel: { value: 0 },
    uFade: { value: 0 },
    uView: { value: new THREE.Vector2(1, 1) },
    uPx: { value: 1 },
  };
  const streaks = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: STREAK_VERT, fragmentShader: STREAK_FRAG, uniforms: u, side: THREE.DoubleSide, ...additive }));
  streaks.frustumCulled = false;
  streaks.renderOrder = 2;
  group.add(streaks);

  // the tunnel: a view-centered dome enclosing the cockpit in Houdini Pyro walls
  const domeGeo = new THREE.SphereGeometry(200, 32, 16);
  const tu = {
    uTime: { value: 0 },
    uOn: { value: 0 },
    uSrgb: { value: srgb ? 1 : 0 },
    uWind: { value: 0.025 },
    uTurn: { value: TUNNEL_LOOK.turn },
    uFlow: { value: TUNNEL_LOOK.flow },
    uRound: { value: TUNNEL_LOOK.round },
    uDeep: { value: toLinear(TUNNEL_LOOK.deep) },
    uMid: { value: toLinear(TUNNEL_LOOK.mid) },
    uAzure: { value: toLinear(TUNNEL_LOOK.azure) },
    uViolet: { value: toLinear(TUNNEL_LOOK.violet) },
    uPale: { value: toLinear(TUNNEL_LOOK.pale) },
    uCore: { value: toLinear(TUNNEL_LOOK.core) },
    ...volumeUniforms(),
  };
  const vol = loadTunnelVolume(tu, level ? { level } : undefined);
  const tunnel = new THREE.Mesh(
    domeGeo,
    new THREE.ShaderMaterial({
      vertexShader: TUNNEL_VERT,
      fragmentShader: TUNNEL_FRAG,
      uniforms: tu,
      side: THREE.BackSide,
      transparent: true,
      blending: THREE.NormalBlending,
      depthWrite: false,
      depthTest: false,
      toneMapped: false,
      fog: false,
    }),
  );
  tunnel.frustumCulled = false;
  tunnel.renderOrder = 1;
  tunnel.visible = false;
  group.add(tunnel);

  // subtle halo round the vanishing point's heart
  const core = glowSprite('#bcd8ff', 22, 0);
  core.position.set(0, 0, -depth * 0.9);
  core.renderOrder = 3;
  group.add(core);

  let travel = 0;
  let swirl = 0;
  return {
    group,
    // the canvas's size in drawing-buffer pixels and its pixel ratio
    resize(w, h, px) {
      u.uView.value.set(w, h);
      u.uPx.value = px;
    },
    // throttle 0…1 (the ship's speed), tunnel 0…1 (inside the jump), shown 0…1
    update(dt, t, { throttle, tunnel: inTunnel, shown = 1 }) {
      // world units a second: a slow drift at rest, a wall of light at the top
      const v = 4 + 900 * Math.pow(throttle, 2.2);
      travel += v * dt;
      u.uTravel.value = travel % depth;
      // the eye's exposure: a dot at rest, long lines when going fast
      u.uLen.value = Math.min(depth * 0.8, v * (0.012 + 0.07 * Math.pow(throttle, 1.5)));
      // bound/freeze swirl once inside the tunnel so long cruise never over-winds
      if (inTunnel > 0 && inTunnel < 1) swirl = Math.min(1.6, swirl + dt * 0.9 * inTunnel);
      else if (throttle <= 0 && inTunnel <= 0) swirl = 0;
      u.uSwirl.value = swirl;
      u.uTunnel.value = inTunnel;
      // settle streaks smoothly to 0 once inside the tunnel so zero white streaks clutter Pyro clouds
      const settle = 1 - smooth01((inTunnel - 0.35) / 0.65);
      u.uFade.value = shown * stirOf(throttle) * settle;
      tunnel.visible = inTunnel > 0.01;
      tu.uTime.value = t;
      tu.uOn.value = inTunnel * shown;
      core.material.opacity = Math.max(inTunnel * 0.35, Math.max(0, throttle - 0.5) * 0.55) * shown;
    },
    // the light the jump throws on the cockpit: its colour and how strong
    light(target, { throttle, tunnel: inTunnel }) {
      const k = Math.max(0, throttle - 0.3) * 0.8 + inTunnel * 1.6;
      target.setRGB(0.55 * k, 0.75 * k, 1.25 * k);
      return k;
    },
    dispose() {
      vol.dispose();
    },
  };
}
