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
// The highlight’s motion, the owner’s “improve the universe star animation for jumps and aim of it”, 2026-12-07:
// as the aim lands, a ripple of its colour runs out of the light past the closing ring (`ping`); the one let go,
// or left for another, fades and opens out where it was (`leave`, a second point, drawn only while it fades);
// a jump coming round onto it tightens the ring and fills an arc of it clockwise from the top as the nose comes
// true, its glow beating quicker (`lock`); and as the jump goes, the light flares and the ring closes into it
// (`go`), under the jump’s own picture.
//
// pingAt(age, live = true) → { scale, alpha }: the ripple `age` seconds after the highlight landed (none, held
//   still)
// leaveAt(age, live = true) → { scale, alpha }: the light let go, `age` seconds on (gone at once, held still)
// lockAt(lock) → { scale, rest, arc, quick }: a jump’s ring at `lock` (0 … 1, aim.js’s jumpLock): how tight, how
//   strong the ring’s unfilled part and its filled arc, how much quicker its beat
// goAt(age, live = true) → { size, gain, scale, alpha, k }: the light as its jump goes, `age` seconds on: the
//   light’s size and gain times, the ring’s scale and strength times, and how much of it is left (none past `time`)
// createTwinkle({ radius }) → { points, leaving, update(cam, light, dt, { t, live, lock, go }), setRatio(r),
//   dispose() }: one point, drawn while there is a light and it is still a star, and `leaving`, drawn while the
//   one let go fades; `t` the sky’s clock (its own, kept from dt, if none); `lock` a jump’s, coming round (null:
//   none); `go`, the jump going (its light held and flared, whatever comes after it)

import * as THREE from 'three';
import { BEACON_GLSL } from '../../../lib/three/beaconLook';
import { FAR_STARS, brightness, realAt, starK } from '../farStars';
import { LANDMARK_IDS } from '../landmarks';

export const TWINKLE = Object.freeze({
  white: 0.25, // (the light’s colour this far toward white: a named beacon’s)
  // (the ring’s glow fainter than the CSS one’s sums: the map’s bloom spreads it, and a bright one hazed the names)
  ring: Object.freeze({ r: 16.25, line: 1.5, wide: Object.freeze([5, 8]), inner: Object.freeze([3, 4]), glow: Object.freeze([0.06, 0.14]), inset: Object.freeze([0.04, 0.08]), beat: 1.3, from: 1.6, close: 0.25, show: 0.2 }),
  // (the ripple as the aim lands: out to `to` times the ring over `time`, at `strength` of its line, `width` pixels)
  ping: Object.freeze({ to: 2.6, time: 0.5, strength: 0.7, width: 2.2 }),
  // (let go: opened out to `grow` as it fades over `fade`)
  leave: Object.freeze({ grow: 1.35, fade: 0.22 }),
  // (a jump coming round: the ring tightened to `tight`, the arc not yet filled at `rest` and the filled at `arc`
  // of the line, and the beat `quick` times as quick, at the lock)
  lock: Object.freeze({ tight: 0.78, rest: 0.4, arc: 1.8, quick: 3 }),
  // (the jump going: over `time`, the light `grow` times as big and `gain` as bright, the ring closed into it)
  go: Object.freeze({ time: 0.55, grow: 2.4, gain: 2.2 }),
});
// (how far round the ring a highlighted light takes on the screen: what a name beside it keeps clear of)
export const RING_CLEAR = Math.ceil(TWINKLE.ring.r + TWINKLE.ring.line + TWINKLE.ring.wide[0]);
const RADIUS = 5200 * 0.97; // (galaxy/sky.js’s beacons’: inside the stars and the galaxies)

const clamp01 = (x) => (x > 0 ? Math.min(1, x) : 0);
// (eased toward `to` by `k` of the way, and there once within a thousandth)
const toward = (v, to, k) => (Math.abs(to - v) < 1e-3 ? to : v + (to - v) * k);
const smooth = (x) => x * x * (3 - 2 * x);

export function pingAt(age, live = true) {
  const { to, time } = TWINKLE.ping;
  if (!live || !(age >= 0) || age >= time) return { scale: 1, alpha: 0 };
  const u = age / time;
  return { scale: 1 + (to - 1) * (1 - (1 - u) * (1 - u)), alpha: (1 - u) * (1 - u) };
}

export function leaveAt(age, live = true) {
  const { grow, fade } = TWINKLE.leave;
  if (!live || !(age >= 0) || age >= fade) return { scale: grow, alpha: 0 };
  const u = smooth(age / fade);
  return { scale: 1 + (grow - 1) * u, alpha: 1 - u };
}

export function lockAt(lock) {
  const { tight, rest, arc, quick } = TWINKLE.lock;
  const k = smooth(clamp01(lock));
  // (the unfilled part of the ring comes up to the whole line over the last of the turn, the lock made)
  return { scale: 1 - (1 - tight) * k, rest: rest + (1 - rest) * smooth(clamp01((clamp01(lock) - 0.9) / 0.1)), arc, quick: 1 + (quick - 1) * k };
}

export function goAt(age, live = true) {
  const { time, grow, gain } = TWINKLE.go;
  if (!(age >= 0) || age >= time) return { size: 1, gain: 1, scale: 1, alpha: 0, k: 0 };
  if (!live) return { size: 1, gain: 1, scale: 1, alpha: 1, k: 1 };
  const u = age / time;
  const flare = Math.sin(Math.PI * Math.min(1, u * 1.25)); // (up, and back down as it goes)
  const shut = smooth(clamp01(u * 1.6));
  return { size: 1 + (grow - 1) * flare, gain: 1 + (gain - 1) * flare, scale: 1 - 0.85 * shut, alpha: 1 - shut, k: 1 - smooth(clamp01((u - 0.55) / 0.45)) };
}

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
const PING = TWINKLE.ping;
const LOCK = TWINKLE.lock;

const VERT = /* glsl */ `
uniform vec3 uDir;
uniform float uSize;
uniform float uScale;
uniform float uBeat;
uniform float uTime;
uniform float uLive;
uniform float uDpr;
uniform float uPing;
varying float vPx;
varying float vStar;
varying float vR;
varying float vWide;
varying float vIn;
${BEACON_GLSL}
void main() {
  // the light, throbbing as the galaxy’s picked beacon does; the point as big as that, the ring and its glow, or the ripple
  float star = uSize * beaconPulse(1.0, uTime, uLive);
  vR = ${f(R.r)} * uScale;
  vWide = mix(${f(R.wide[0])}, ${f(R.wide[1])}, uBeat);
  vIn = mix(${f(R.inner[0])}, ${f(R.inner[1])}, uBeat);
  vStar = star;
  vPx = max(max(star, 2.0 * (vR + 3.0 * vWide)), 2.0 * (${f(R.r)} * uPing + ${f(3 * PING.width)}));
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
uniform float uPing;
uniform float uPingA;
uniform float uLock;
uniform float uLockOn;
uniform float uRest;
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
  float px = length(q) * vPx * 0.5;
  float off = px - vR;
  float line = 1.0 - smoothstep(${f(R.line / 2 - 0.5)}, ${f(R.line / 2 + 0.5)}, abs(off));
  float glow = off > 0.0
    ? exp(-0.5 * off * off / (vWide * vWide)) * mix(${f(R.glow[0])}, ${f(R.glow[1])}, uBeat)
    : exp(-0.5 * off * off / (vIn * vIn)) * mix(${f(R.inset[0])}, ${f(R.inset[1])}, uBeat);
  // a jump coming round: the arc filled clockwise from the top as far as it has come, the rest of the line fainter
  float turn = atan(q.x, -q.y);
  turn = turn < 0.0 ? turn + 6.2831853 : turn;
  float filled = 1.0 - smoothstep(uLock * 6.2831853 - 0.05, uLock * 6.2831853 + 0.05, turn);
  line *= mix(1.0, mix(uRest, ${f(LOCK.arc)}, filled), uLockOn);
  c += uRing * (line + glow) * uAlpha;
  // the ripple as the aim lands
  float po = px - ${f(R.r)} * uPing;
  c += uRing * exp(-0.5 * po * po / ${f(PING.width * PING.width)}) * uPingA;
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
    uPing: { value: 1 },
    uPingA: { value: 0 },
    uLock: { value: 0 },
    uLockOn: { value: 0 },
    uRest: { value: 1 },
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
  const drawn = (mat, name) => {
    const p = new THREE.Points(geometry, mat);
    p.name = name;
    p.frustumCulled = false;
    p.renderOrder = -17; // (after the stars, -19, and the galaxies, -19.5: galaxy/sky.js’s beacons’ place)
    p.visible = false;
    return p;
  };
  const points = drawn(material, 'sky-twinkle');
  // (the one let go, fading: the same shaders, so the same program, uniforms of its own)
  const leavingMaterial = material.clone();
  const lu = leavingMaterial.uniforms;
  const leaving = drawn(leavingMaterial, 'sky-twinkle-leaving');
  let litId = null;
  let age = 0;
  let clock = 0;
  let gone = false;
  let shown = null; // (the light drawn last, for its fade when it's let go)
  let beatBy = 0; // (how far a jump’s quicker beat has run the glow’s clock on)
  let lockShown = 0;
  let lockOn = 0;
  let goAge = null; // (seconds since its jump went)
  const was = { light: null, age: 0, scale: 1, k: 1 };

  // the one let go: what it showed, kept, and faded where it was on the sky
  const letGo = (light) => {
    was.light = light;
    was.age = 0;
    was.scale = uniforms.uScale.value;
    was.k = uniforms.uK.value;
    for (const key of ['uSize', 'uBeat', 'uTime', 'uLive', 'uAlpha']) lu[key].value = uniforms[key].value;
    lu.uColor.value.copy(uniforms.uColor.value);
    lu.uRing.value.copy(uniforms.uRing.value);
    lu.uPingA.value = 0;
    lu.uLockOn.value = 0;
  };
  const fade = (cam, step, live) => {
    if (!was.light) return;
    was.age += step;
    const l = leaveAt(was.age, live);
    const now = l.alpha > 0 ? lightNow(was.light, cam) : null;
    if (!now || !(now.k > 0)) {
      was.light = null;
      leaving.visible = false;
      return;
    }
    lu.uDir.value.fromArray(now.dir);
    lu.uScale.value = was.scale * l.scale;
    lu.uK.value = Math.min(was.k, now.k) * l.alpha;
    leaving.visible = true;
  };

  return {
    points,
    leaving,
    update(cam, light, dt = 0, { t = null, live = true, lock = null, go = false } = {}) {
      if (gone) return;
      const step = Math.max(0, dt) || 0;
      clock += step;
      const id = light?.id ?? null;
      if (id !== litId) {
        // (not one its jump took: that one flared out)
        if (shown && goAge === null) letGo(shown);
        litId = id;
        age = 0;
        beatBy = 0;
        lockShown = 0;
        lockOn = 0;
        goAge = null;
      } else age += step;
      fade(cam, step, live);
      if (go && light) goAge = goAge === null ? 0 : goAge + step;
      const now = lightNow(light, cam);
      const g = goAge === null ? null : goAt(goAge, live);
      if (!now || !(now.k > 0) || (g && !(g.k > 0))) {
        points.visible = false;
        shown = null;
        return;
      }
      // a jump coming round: the lock eased toward where it has come (no step from a frame’s angle), whole as it goes
      const ease = live ? 1 - Math.exp(-step * 14) : 1;
      lockOn = toward(lockOn, lock !== null || g ? 1 : 0, ease);
      lockShown = toward(lockShown, g ? 1 : lock !== null ? clamp01(lock) : lockShown, ease);
      const lk = lockAt(lockShown);
      const tight = 1 + (lk.scale - 1) * lockOn;
      if (live) beatBy += step * (lk.quick - 1) * lockOn;
      const look = twinkleLook(now.bright);
      const ring = ringAt(age, (t ?? clock) + beatBy, live);
      const ping = pingAt(age, live);
      uniforms.uDir.value.fromArray(now.dir);
      uniforms.uK.value = now.k * (g ? g.k : 1);
      uniforms.uSize.value = look.size * (g ? g.size : 1);
      if (light.tint) uniforms.uRing.value.setRGB(light.tint[0], light.tint[1], light.tint[2]);
      else uniforms.uRing.value.set(light.color ?? '#ffffff');
      uniforms.uRing.value.lerp(WHITE, TWINKLE.white);
      uniforms.uColor.value.copy(uniforms.uRing.value).multiplyScalar(look.gain * (g ? g.gain : 1));
      uniforms.uScale.value = ring.scale * tight * (g ? g.scale : 1);
      uniforms.uAlpha.value = ring.alpha * (g ? g.alpha : 1);
      uniforms.uBeat.value = ring.beat;
      uniforms.uTime.value = t ?? clock;
      uniforms.uLive.value = live ? 1 : 0;
      uniforms.uPing.value = ping.scale;
      uniforms.uPingA.value = ping.alpha * PING.strength;
      uniforms.uLock.value = lockShown;
      uniforms.uLockOn.value = lockOn;
      uniforms.uRest.value = lk.rest;
      points.visible = true;
      shown = light;
    },
    setRatio(r) {
      uniforms.uDpr.value = r;
      lu.uDpr.value = r;
    },
    dispose() {
      if (gone) return;
      gone = true;
      points.visible = false;
      leaving.visible = false;
      geometry.dispose();
      material.dispose();
      leavingMaterial.dispose();
    },
  };
}
