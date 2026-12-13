// The galaxy the gate's flyover goes through, in depth. The map's miniature
// of it (galaxy/gateway.js) is a disc of gas painted on one plane, with its
// stars laid nearly flat on it: from far off, as the map sees it, that is
// the galaxy, but flown down onto, it was a painted sheet with the ship
// skimming over it (the owner, 2026-12-10: “I don't like how the galaxy is 2D
// and then the ship flys there”). This fills it out: clouds of glowing gas
// strung along its arms, thick enough that the ship flies in among them,
// some above it and some below, and a warm bulge of them round its heart; and
// a deep scatter of stars through the same arms, so stars stream past on
// every side, not only under it. The painted plane is kept for the spiral
// seen from high over it, and turned down as the ship comes down among the
// clouds (`depth`), so close to there is no sheet to see.
//
// Laid out by the same rule as the map's stars (the arm's angle the log of
// its radius times WIND, two bright arms and two faint a quarter turn on), so
// the clouds lie on the stars' arms. Held still, as the flyover holds the
// galaxy. Each cloud is a soft point sized as a thing of its own in the
// galaxy (so it grows as it nears), fading out as it comes within NEAR of the
// camera (so none fills the view) and as it outgrows the most a point can be
// drawn (so none is cut square at the limit).
//
// buildFlyoverGalaxy(R, { small }) → { group, clouds, stars, update(camera, view), dispose() }
//   R: the disc's radius; small: fewer of each, for a small screen
//   update(camera, view): the points' scale for the lens and the view's height (device pixels)

import * as THREE from 'three';

export const DEPTH = Object.freeze({
  clouds: 2600, // glowing clouds along the arms and round the heart
  stars: 9000, // and stars through the same arms, deep
  small: 0.45, // the share of each a small screen draws
  thick: 0.032, // the arms' thickness, a share of the radius (one standard deviation, at the heart; thinner out)
  near: 20, // a cloud nearer the camera than this fades out
  most: 0.45, // and the most a cloud is drawn across, a share of the view's height, past which it fades
  low: 20, // the camera's height over the disc under which it is low over it, and far clouds dim
});
const WIND = 2.6; // (gateway.js's: an arm's angle is log(radius) × this)

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const gauss = (rand) => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());

// a place on an arm, `k` of the way out: [x, y, z], spread round the arm and up and down off the disc
function onArm(rand, k, R, { faint = false, spread = 1 } = {}) {
  const arm = (rand() < 0.5 ? 0 : Math.PI) + (faint ? Math.PI / 2 : 0);
  const a = arm + Math.log(k + 0.04) * WIND + gauss(rand) * (0.34 - k * 0.2) * spread;
  const y = gauss(rand) * R * DEPTH.thick * (1 - 0.55 * k);
  return [Math.cos(a) * k * R, y, -Math.sin(a) * k * R];
}

const WARM = new THREE.Color(1.0, 0.78, 0.5);
const COOL = new THREE.Color(0.42, 0.6, 1.0);
const PINK = new THREE.Color(1.0, 0.38, 0.62);
const WHITE = new THREE.Color(0.95, 0.95, 1.0);

// the clouds: most along the arms, warm round the heart, blue out along them, pink where stars are being made
function cloudField(n, R) {
  const rand = seeded(4077);
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const size = new Float32Array(n);
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const pick = rand();
    let p;
    let k;
    if (pick < 0.12) {
      // the bulge: round and warm, fatter than the disc
      k = Math.abs(gauss(rand)) * 0.13;
      const a = rand() * Math.PI * 2;
      p = [Math.cos(a) * k * R, gauss(rand) * R * 0.05 * (1 - k * 3), -Math.sin(a) * k * R];
    } else if (pick < 0.32) {
      // a thin haze between the arms, so low over the disc there is always gas about the ship
      k = 0.15 + 0.8 * Math.sqrt(rand());
      const a = rand() * Math.PI * 2;
      p = [Math.cos(a) * k * R, gauss(rand) * R * DEPTH.thick * (1 - 0.55 * k), -Math.sin(a) * k * R];
    } else {
      k = 0.1 + 0.88 * rand() ** 0.85;
      p = onArm(rand, k, R, { faint: pick > 0.84 });
    }
    pos.set(p, i * 3);
    c.copy(WARM).lerp(COOL, Math.min(1, k * 2.2));
    if (k > 0.3 && rand() < 0.08) c.copy(PINK);
    // (fainter out toward the rim, and on the faint arms)
    const b = (pick < 0.12 ? 0.008 : pick < 0.32 ? 0.012 : 0.024) * (1 - 0.45 * k) * (pick > 0.84 ? 0.6 : 1) * (0.6 + rand() * 0.8);
    col.set([c.r * b, c.g * b, c.b * b], i * 3);
    size[i] = pick < 0.32 ? 12 + rand() * 16 : 7 + rand() * 12;
  }
  return { pos, col, size };
}

// the stars: through the arms, deep, a few giants among them
function starField(n, R) {
  const rand = seeded(8128);
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const size = new Float32Array(n);
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const k = 0.08 + 0.92 * rand() ** 0.8;
    const p = onArm(rand, k, R, { faint: rand() > 0.75, spread: 1.4 });
    p[1] *= 1.3;
    pos.set(p, i * 3);
    const giant = rand() > 0.95;
    c.copy(giant ? WHITE : WARM).lerp(giant ? WHITE : COOL, Math.min(1, k * 1.6));
    const b = giant ? 1.6 : 0.55 + rand() * 0.6;
    col.set([c.r * b, c.g * b, c.b * b], i * 3);
    size[i] = giant ? 0.55 : 0.2 + rand() * 0.25;
  }
  return { pos, col, size };
}

const VERT = /* glsl */ `
attribute float aSize;
attribute vec3 aColor;
uniform float uScale;
uniform float uNear;
uniform float uMost;
uniform float uLeast;
uniform float uLow;
uniform float uTrim;
varying vec3 vColor;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float d = max(-mv.z, 0.001);
  float px = aSize * uScale / d;
  // (nearer than uNear it fades, so none fills the view; past uMost it fades, so none is cut square at the limit;
  // under uLeast it is the same light spread thinner. Low over the disc, uLow, the far ones are dimmed: looked
  // along the disc, a line of sight goes through an arm's whole length of them, and they'd add up to white)
  float keep = smoothstep(uNear * 0.35, uNear, d) * clamp(uMost / max(px, 1.0), 0.0, 1.0) * min(1.0, px / uLeast);
  keep *= 1.0 - uLow * 0.75 * smoothstep(50.0, 220.0, d);
  gl_PointSize = clamp(px, uLeast, uMost) * uTrim;
  vColor = aColor * keep;
  gl_Position = projectionMatrix * mv;
  // (one faded to nothing is not drawn at all: the clouds close by and the outsize ones, faded out,
  // were still each a square of up to half the view's height, every pixel of it shaded to black)
  if (keep < 0.004) { gl_PointSize = 0.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }
}`;

// a cloud: soft all the way out, brightest in the middle. Drawn only to TRIM of its size, where its
// light is down to a twentieth, eased to nothing over the last of that: past it, a third of each
// cloud's pixels carried almost none of its light, and the clouds are most of the flyover's cost
// (a cloud of the 2,600 is a hundred pixels across seen from over the disc, and up to half the
// view's height close to)
const TRIM = 0.8;
const CLOUD_FRAG = /* glsl */ `
varying vec3 vColor;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0 * ${TRIM.toFixed(2)};
  if (r > ${TRIM.toFixed(2)}) discard;
  float a = exp(-r * r * 3.2) * (1.0 - r * r) * (1.0 - smoothstep(${(TRIM - 0.2).toFixed(2)}, ${TRIM.toFixed(2)}, r));
  gl_FragColor = vec4(vColor * a, 1.0);
  #include <colorspace_fragment>
}`;

// a star: a hard bright middle, a little glow round it
const STAR_FRAG = /* glsl */ `
varying vec3 vColor;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  if (r > 1.0) discard;
  float a = exp(-r * r * 9.0) + 0.25 * exp(-r * r * 2.5) * (1.0 - r);
  gl_FragColor = vec4(vColor * a, 1.0);
  #include <colorspace_fragment>
}`;

export function buildFlyoverGalaxy(R, { small = false } = {}) {
  const group = new THREE.Group();
  group.name = 'flyover-depth';
  const made = [];
  const share = small ? DEPTH.small : 1;
  const layer = ({ pos, col, size }, fragmentShader, uniforms) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    made.push(geo, mat);
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false; // (the camera's inside it)
    group.add(points);
    return mat.uniforms;
  };
  const clouds = layer(cloudField(Math.round(DEPTH.clouds * share), R), CLOUD_FRAG, { uScale: { value: 500 }, uNear: { value: DEPTH.near }, uMost: { value: 400 }, uLeast: { value: 2 }, uLow: { value: 0 }, uTrim: { value: TRIM } });
  const stars = layer(starField(Math.round(DEPTH.stars * share), R), STAR_FRAG, { uScale: { value: 500 }, uNear: { value: 0.4 }, uMost: { value: 24 }, uLeast: { value: 1.5 }, uLow: { value: 0 }, uTrim: { value: 1 } });

  return {
    group,
    clouds,
    stars,
    update(camera, view) {
      // (a thing `s` across, `d` off, is s × (half the view's height ÷ tan(half the lens)) ÷ d pixels across)
      const scale = (view?.y ?? 1080) / (2 * Math.tan(((camera.fov ?? 34) * Math.PI) / 360));
      clouds.uScale.value = scale;
      clouds.uMost.value = DEPTH.most * (view?.y ?? 1080);
      stars.uScale.value = scale;
      // (how low over the disc the camera is: all of it within LOW of it, none from four times that)
      clouds.uLow.value = 1 - Math.min(1, Math.max(0, (Math.abs(camera.position.y) - DEPTH.low) / (DEPTH.low * 3)));
    },
    dispose() {
      for (const x of made) x.dispose();
      group.removeFromParent();
    },
  };
}
