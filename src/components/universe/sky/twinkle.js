// The light the nose is on twinkles, as a planet picked in the Star Wars
// galaxy does: a hot point whose cross of spikes flares as it throbs
// (lib/three/beaconLook.js, galaxy/sky.js’s beacons’ own light, its focus at
// one) in a ring of its colour that closes round it as the highlight lands
// and whose glow beats (galaxy.css’s `.galaxy-star[data-lock]`, drawn here in
// the point, so it needs no room among the map’s labels and signs). The
// owner’s ask, 2026-12-06 ([the decision](docs/decisions/2026-12-06-a-highlighted-light-twinkles.md)).
//
// The universe has no end and its sky is made again as the ship flies, so the
// twinkle follows the light, not a buffer: the light is found by its id when
// the highlight changes (a hand-made world from farStars.js’s FAR_STARS, a
// system round the ship or a star of the sky from the aim’s own lists, else
// the places’ mark) and its place kept, and every frame the one point is put
// along the way to it from the camera. A sky made again, a sector let go or a
// book of stars written over moves nothing. A galaxy beats on its own
// (galaxyField.js); a station, home and the landmarks are not stars.
//
// TWINKLE → { white, ring: { r, line, wide, inner, glow, inset, beat, from, close, show } } (pixels and seconds:
//   the ring’s middle and width, its glow’s spread outside and in (a CSS blur’s half), how strong at the edge, its
//   beat, the scale it closes from and over how long, how long it takes to show)
// twinkleLook(bright) → { size (pixels), gain }: for a light that bright from here (0 … 1), a named beacon’s at
//   its brightest (galaxy/skyBeacons.js: 25 pixels, its glow 3.5) and never under 15 pixels, so its cross fills its
//   ring as a planet’s picked in the galaxy does
// ringAt(age, t, live = true) → { scale, alpha, beat }: the ring `age` seconds after the highlight landed, at the
//   clock’s `t`; held at the middle, there at once, with `live` false (reduced motion)
// lightOf(id, { lists, mark, tint }) → { id, at, color (hex) | null, tint ([r, g, b], linear) | null, reach | null,
//   seen | null } | null: lists, arrays of the aim’s targets ({ id, at, reach?, color?, seen?, galaxy? }) searched
//   in order; mark(id) → { at, reach } | null for one in none of them; tint(id) → a sky star’s tint, for one with
//   no colour. Its place is a copy: what the lists are written over with doesn’t move it
// lightNow(light, cam) → { dir, bright, k } | null: the way to it from the camera, how bright it is (farStars.js’s
//   brightness by where it’s real, or the book’s `seen` for a star of the sky, which has no reach) and how much of
//   a star it still is (farStars.js’s starK: nothing of it once it’s the real thing)
// createTwinkle({ radius }) → { points, update(cam, light, dt, { t, live }), setRatio(r), dispose() }: one point,
//   drawn while there is a light and it is still a star; `t` the sky’s clock (its own, kept from dt, if none)

import * as THREE from 'three';
import { BEACON_GLSL } from '../../../lib/three/beaconLook';
import { FAR_STARS, brightness, realAt, starK } from '../farStars';
import { LANDMARK_IDS } from '../landmarks';

export const TWINKLE = Object.freeze({
  white: 0.25, // (the light’s colour this far toward white: a named beacon’s)
  // (the ring’s glow fainter than the CSS one’s sums: the map’s bloom spreads it, and a bright one hazed the names)
  ring: Object.freeze({ r: 16.25, line: 1.5, wide: Object.freeze([5, 8]), inner: Object.freeze([3, 4]), glow: Object.freeze([0.06, 0.14]), inset: Object.freeze([0.04, 0.08]), beat: 1.3, from: 1.6, close: 0.25, show: 0.2 }),
});
const RADIUS = 5200 * 0.97; // (galaxy/sky.js’s beacons’: inside the stars and the galaxies)

const clamp01 = (x) => (x > 0 ? Math.min(1, x) : 0);
const smooth = (x) => x * x * (3 - 2 * x);

export function twinkleLook(bright) {
  const b = clamp01(bright);
  return { size: 15 + 10 * b, gain: 1.6 + 1.9 * b };
}

export function ringAt(age, t, live = true) {
  if (!live) return { scale: 1, alpha: 1, beat: 0.5 };
  const { from, close, show, beat } = TWINKLE.ring;
  return {
    scale: 1 + (from - 1) * (1 - smooth(clamp01(age / close))),
    alpha: clamp01(age / show),
    beat: 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / beat),
  };
}

// the hand-made places that are stars far off (not the stations: home is the sun), and what never twinkles
const HAND = new Map(FAR_STARS.filter((p) => !p.station && !LANDMARK_IDS.has(p.id)).map((p) => [p.id, p]));
const NEVER = new Set(['home', ...LANDMARK_IDS, ...FAR_STARS.filter((p) => p.station).map((p) => p.id)]);

export function lightOf(id, { lists = [], mark = null, tint = null } = {}) {
  if (!id || NEVER.has(id)) return null;
  const own = HAND.get(id);
  if (own) return { id, at: [own.at[0], own.at[1], own.at[2]], color: own.color, tint: null, reach: own.reach ?? null, seen: null };
  for (const list of lists)
    for (const t of list ?? []) {
      if (t.id !== id) continue;
      if (t.galaxy) return null;
      const color = t.color ?? null;
      return { id, at: [t.at[0], t.at[1], t.at[2]], color, tint: color ? null : (tint?.(id) ?? null), reach: t.reach ?? null, seen: t.seen ?? null };
    }
  const m = mark?.(id);
  return m?.at ? { id, at: [m.at[0], m.at[1], m.at[2]], color: null, tint: null, reach: m.reach ?? null, seen: null } : null;
}

export function lightNow(light, cam) {
  if (!light) return null;
  const dx = light.at[0] - cam[0];
  const dy = light.at[1] - cam[1];
  const dz = light.at[2] - cam[2];
  const dist = Math.hypot(dx, dy, dz);
  if (!(dist > 1e-6)) return null;
  const dir = [dx / dist, dy / dist, dz / dist];
  if (light.reach == null) return { dir, bright: clamp01(light.seen ?? 1), k: 1 };
  const real = realAt({ reach: light.reach });
  return { dir, bright: brightness(dist, real), k: starK(dist, real) };
}

const f = (n) => (Number.isInteger(n) ? `${n}.0` : `${n}`);
const R = TWINKLE.ring;

const VERT = /* glsl */ `
uniform vec3 uDir;
uniform float uSize;
uniform float uScale;
uniform float uBeat;
uniform float uTime;
uniform float uLive;
uniform float uDpr;
varying float vPx;
varying float vStar;
varying float vR;
varying float vWide;
varying float vIn;
${BEACON_GLSL}
void main() {
  // the light, throbbing as the galaxy’s picked beacon does; the point as big as that or the ring and its glow
  float star = uSize * beaconPulse(1.0, uTime, uLive);
  vR = ${f(R.r)} * uScale;
  vWide = mix(${f(R.wide[0])}, ${f(R.wide[1])}, uBeat);
  vIn = mix(${f(R.inner[0])}, ${f(R.inner[1])}, uBeat);
  vStar = star;
  vPx = max(star, 2.0 * (vR + 3.0 * vWide));
  gl_PointSize = vPx * uDpr;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(uDir * ${f(RADIUS)}, 1.0);
  gl_Position = vec4(p.xy, p.w * 0.99999, p.w);
}`;

const FRAG = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uRing;
uniform float uAlpha;
uniform float uBeat;
uniform float uK;
varying float vPx;
varying float vStar;
varying float vR;
varying float vWide;
varying float vIn;
${BEACON_GLSL}
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  vec3 c = vec3(0.0);
  // the light, in its own size inside the point
  vec2 qs = q * (vPx / vStar);
  if (dot(qs, qs) < 1.0) c += beaconLight(qs, uColor, 1.0);
  // the ring, in the page’s pixels from the middle: its line, and its glow outside and in
  float off = length(q) * vPx * 0.5 - vR;
  float line = 1.0 - smoothstep(${f(R.line / 2 - 0.5)}, ${f(R.line / 2 + 0.5)}, abs(off));
  float glow = off > 0.0
    ? exp(-0.5 * off * off / (vWide * vWide)) * mix(${f(R.glow[0])}, ${f(R.glow[1])}, uBeat)
    : exp(-0.5 * off * off / (vIn * vIn)) * mix(${f(R.inset[0])}, ${f(R.inset[1])}, uBeat);
  c += uRing * (line + glow) * uAlpha;
  gl_FragColor = vec4(c * uK, 1.0);
  #include <colorspace_fragment>
}`;

const WHITE = new THREE.Color('#ffffff');

export function createTwinkle({ radius = RADIUS } = {}) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
  const uniforms = {
    uDir: { value: new THREE.Vector3(0, 0, -1) },
    uSize: { value: 9 },
    uScale: { value: 1 },
    uBeat: { value: 0.5 },
    uTime: { value: 0 },
    uLive: { value: 1 },
    uDpr: { value: 1 },
    uColor: { value: new THREE.Color() },
    uRing: { value: new THREE.Color() },
    uAlpha: { value: 0 },
    uK: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    name: 'sky.twinkle',
    vertexShader: radius === RADIUS ? VERT : VERT.replace(f(RADIUS), f(radius)),
    fragmentShader: FRAG,
    uniforms,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const points = new THREE.Points(geometry, material);
  points.name = 'sky-twinkle';
  points.frustumCulled = false;
  points.renderOrder = -17; // (after the stars, -19, and the galaxies, -19.5: galaxy/sky.js’s beacons’ place)
  points.visible = false;
  let litId = null;
  let age = 0;
  let clock = 0;
  let gone = false;

  return {
    points,
    update(cam, light, dt = 0, { t = null, live = true } = {}) {
      if (gone) return;
      clock += Math.max(0, dt) || 0;
      const id = light?.id ?? null;
      if (id !== litId) {
        litId = id;
        age = 0;
      } else age += Math.max(0, dt) || 0;
      const now = lightNow(light, cam);
      if (!now || !(now.k > 0)) {
        points.visible = false;
        return;
      }
      const look = twinkleLook(now.bright);
      const ring = ringAt(age, t ?? clock, live);
      uniforms.uDir.value.fromArray(now.dir);
      uniforms.uK.value = now.k;
      uniforms.uSize.value = look.size;
      if (light.tint) uniforms.uRing.value.setRGB(light.tint[0], light.tint[1], light.tint[2]);
      else uniforms.uRing.value.set(light.color ?? '#ffffff');
      uniforms.uRing.value.lerp(WHITE, TWINKLE.white);
      uniforms.uColor.value.copy(uniforms.uRing.value).multiplyScalar(look.gain);
      uniforms.uScale.value = ring.scale;
      uniforms.uAlpha.value = ring.alpha;
      uniforms.uBeat.value = ring.beat;
      uniforms.uTime.value = t ?? clock;
      uniforms.uLive.value = live ? 1 : 0;
      points.visible = true;
    },
    setRatio(r) {
      uniforms.uDpr.value = r;
    },
    dispose() {
      if (gone) return;
      gone = true;
      points.visible = false;
      geometry.dispose();
      material.dispose();
    },
  };
}
