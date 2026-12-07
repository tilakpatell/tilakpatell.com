// The light the nose is on twinkles, as a planet picked in the Star Wars
// galaxy does: a small sharp star whose rays swell, turn a little and glint
// as it scintillates, in a thin ring of its colour that closes round it as
// the highlight lands (galaxy.css’s `.galaxy-star[data-lock]`). The owner’s
// ask, 2026-12-06 ([the decision](docs/decisions/2026-12-06-a-highlighted-light-twinkles.md)),
// then 2026-12-07: “Make sure it's not blurry and not massive it should be a
// twinkle and look very hd”. So it is drawn on the page, over the picture, as
// a vector at the screen’s own pixels (an SVG in the tags’ layer, snapped to
// the device’s pixel), never through the post, whose softer steps, bloom,
// upscale, grain and aberration took a point drawn in the sky and smeared it
// ([since 2026-12-07](docs/decisions/2026-12-07-the-highlight-is-drawn-on-the-page.md)).
//
// The universe has no end and its sky is made again as the ship flies, so the
// twinkle follows the light, not a buffer: the light is found by its id when
// the highlight changes (a hand-made world from farStars.js’s FAR_STARS, a
// system round the ship or a star of the sky from the aim’s own lists, else
// the places’ mark) and its place kept, and every frame it is put where that
// place is on the screen. A sky made again, a sector let go or a book of stars
// written over moves nothing. A galaxy beats on its own (galaxyField.js); a
// station, home and the landmarks are not stars. A world or a wonder nearer
// than the light, over its point, hides it, as the labels are hidden
// (`behind`), since a mark on the page has no depth of its own.
//
// TWINKLE → { white, ring: { r, line, from, close, show, beat }, star: { least, most, waist, glint, core },
//   shimmer: { swell, turn, glint, rate }, ping, leave, lock, go } (pixels and seconds)
// RING_CLEAR: how far round the light, in pixels, the ring takes: what a name beside it keeps clear of
// twinkleLook(bright) → { size (the rays’ reach, pixels), gain (the star’s strength, 0 … 1) }: for a light that
//   bright from here (0 … 1)
// ringAt(age, t, live = true) → { scale, alpha, beat }: the ring `age` seconds after the highlight landed, at the
//   clock’s `t`; held at the middle, there at once, with `live` false (reduced motion)
// shimmerAt(t, live = true) → { scale, turn (degrees), glint (0 … 1) }: the star’s twinkle at the clock’s `t`, two
//   beats that never meet; held at the middle with `live` false
// lightOf(id, { lists, mark, tint }) → { id, at, color (hex) | null, tint ([r, g, b], linear) | null, reach | null,
//   seen | null } | null: lists, arrays of the aim’s targets ({ id, at, reach?, color?, seen?, galaxy? }) searched
//   in order; mark(id) → { at, reach } | null for one in none of them; tint(id) → a sky star’s tint, for one with
//   no colour. Its place is a copy: what the lists are written over with doesn’t move it
// lightNow(light, cam) → { dir, bright, k } | null: the way to it from the camera, how bright it is (farStars.js’s
//   brightness by where it’s real, or the book’s `seen` for a star of the sky, which has no reach) and how much of
//   a star it still is (farStars.js’s starK: nothing of it once it’s the real thing)
// The highlight’s motion, the owner’s “improve the universe star animation for jumps and aim of it”, 2026-12-07:
// as the aim lands, a ripple runs out of the light past the closing ring (`ping`); the one let go, or left for
// another, fades and opens out where it was (`leave`, a second mark, shown only while it fades); a jump coming
// round onto it tightens the ring and fills an arc of it clockwise from the top as the nose comes true, its
// twinkle quickening (`lock`); and as the jump goes, the star flares a little and the ring closes into it (`go`).
//
// pingAt(age, live = true) → { scale, alpha }: the ripple `age` seconds after the highlight landed (none, held
//   still)
// leaveAt(age, live = true) → { scale, alpha }: the light let go, `age` seconds on (gone at once, held still)
// lockAt(lock) → { scale, rest, arc, quick }: a jump’s ring at `lock` (0 … 1, aim.js’s jumpLock): how tight, how
//   strong the ring’s unfilled part and its filled arc, how much quicker its twinkle
// goAt(age, live = true) → { size, gain, scale, alpha, k }: the light as its jump goes, `age` seconds on: the
//   star’s size and strength times, the ring’s scale and strength times, and how much of it is left (none past
//   `time`)
// createTwinkle({ box, toScreen, frame, behind, doc }) → { update(cam, light, dt, { t, live, lock, go }), now,
//   dispose() }: box() the element it is drawn in (the tags’ layer; none yet, nothing drawn); toScreen(x, y, z, out)
//   → out { x, y, z }, a place in the map’s space on the canvas (pixels) and its depth; frame() → { w, h }, the
//   canvas; behind(x, y, z, id) → whether something solid nearer covers that point. `now` is what the last update
//   drew ({ on, x, y, alpha, ring, ringAlpha, star, starAlpha, turn, glint, lock, lockOn, rest, ping, pingAlpha,
//   leaving: { on, x, y, scale, alpha } }), for the tests; `t` the sky’s clock (its own, kept from dt, if none);
//   `lock` a jump’s, coming round (null: none); `go`, the jump going (its light held and flared, whatever comes
//   after it)

import * as THREE from 'three';
import { FAR_STARS, brightness, realAt, starK } from '../farStars';
import { LANDMARK_IDS } from '../landmarks';

export const TWINKLE = Object.freeze({
  white: 0.25, // (the light’s colour this far toward white)
  // (the ring: its radius and line in pixels, the scale it closes from and over how long, how long it takes to show,
  // and its beat)
  ring: Object.freeze({ r: 10.5, line: 1.25, from: 1.5, close: 0.25, show: 0.2, beat: 1.3 }),
  // (the star: its rays’ reach either side for the faintest light and the brightest, how thin they are at the middle
  // (of the reach), its diagonal glints’ reach (of the rays’), and its white core’s radius, pixels)
  star: Object.freeze({ least: 5, most: 7.5, waist: 0.12, glint: 0.5, core: 1.5 }),
  // (its twinkle: how much it swells and turns (degrees) either way, how much the glints come and go, how quick)
  shimmer: Object.freeze({ swell: 0.14, turn: 7, glint: 0.6, rate: 1.7 }),
  // (the ripple as the aim lands: out to `to` times the ring over `time`, at `strength`)
  ping: Object.freeze({ to: 2.1, time: 0.45, strength: 0.6 }),
  // (let go: opened out to `grow` as it fades over `fade`)
  leave: Object.freeze({ grow: 1.3, fade: 0.2 }),
  // (a jump coming round: the ring tightened to `tight`, the line not yet filled at `rest` of its strength and the
  // filled arc at `arc` of its width, and the twinkle `quick` times as quick, at the lock)
  lock: Object.freeze({ tight: 0.8, rest: 0.4, arc: 1.6, quick: 3 }),
  // (the jump going: over `time`, the star `grow` times as big and `gain` as strong, the ring closed into it)
  go: Object.freeze({ time: 0.45, grow: 1.5, gain: 1.25 }),
});
// (how far round the light a highlighted one takes on the screen: what a name beside it keeps clear of)
export const RING_CLEAR = Math.ceil(TWINKLE.ring.r + TWINKLE.ring.line + 2);

const clamp01 = (x) => (x > 0 ? Math.min(1, x) : 0);
// (eased toward `to` by `k` of the way, and there once within a thousandth)
const toward = (v, to, k) => (Math.abs(to - v) < 1e-3 ? to : v + (to - v) * k);
const smooth = (x) => x * x * (3 - 2 * x);
const TAU = Math.PI * 2;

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
  const { least, most } = TWINKLE.star;
  return { size: least + (most - least) * b, gain: 0.75 + 0.25 * b };
}

export function ringAt(age, t, live = true) {
  if (!live) return { scale: 1, alpha: 1, beat: 0.5 };
  const { from, close, show, beat } = TWINKLE.ring;
  return {
    scale: 1 + (from - 1) * (1 - smooth(clamp01(age / close))),
    alpha: clamp01(age / show),
    beat: 0.5 - 0.5 * Math.cos((TAU * t) / beat),
  };
}

export function shimmerAt(t, live = true) {
  const { swell, turn, glint, rate } = TWINKLE.shimmer;
  if (!live || !Number.isFinite(t)) return { scale: 1, turn: 0, glint: 1 - glint / 2 };
  // (two beats a little apart in time and never in step, as a star's light comes through air: never twice the same)
  const a = Math.sin(TAU * rate * t);
  const b = Math.sin(TAU * rate * 1.618 * t + 1.1);
  return { scale: 1 + swell * (0.6 * a + 0.4 * b), turn: turn * Math.sin(TAU * rate * 0.53 * t + 0.4), glint: 1 - glint * (0.5 + 0.5 * b) };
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

// ── Drawn on the page ──

const SVG = 'http://www.w3.org/2000/svg';
const HALF = 26; // (the mark's half-width, pixels: room for the ripple at its widest, and the flare)
const R = TWINKLE.ring;
const STAR = TWINKLE.star;
const UNIT = 10; // (the star's path is drawn with rays this long, and scaled to its size)
// a star of four rays, thin as needles at their tips and a waist at the middle
const rays = (l, w) => `M0,${-l}C${w},${-w} ${w},${-w} ${l},0C${w},${w} ${w},${w} 0,${l}C${-w},${w} ${-w},${w} ${-l},0C${-w},${-w} ${-w},${-w} 0,${-l}Z`;
const STAR_PATH = rays(UNIT, UNIT * STAR.waist);
const WHITE = new THREE.Color('#ffffff');
const shade = new THREE.Color();
const n3 = (v) => Math.round(v * 1000) / 1000;

function markOf(doc) {
  const el = doc.createElement('div');
  el.className = 'universe-twinkle';
  const svg = doc.createElementNS(SVG, 'svg');
  const part = (tag, attrs, parent) => {
    const n = doc.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
    parent.appendChild(n);
    return n;
  };
  for (const [k, v] of Object.entries({ width: HALF * 2, height: HALF * 2, viewBox: `${-HALF} ${-HALF} ${HALF * 2} ${HALF * 2}`, 'aria-hidden': 'true' })) svg.setAttribute(k, String(v));
  el.appendChild(svg);
  const all = part('g', {}, svg);
  const ping = part('circle', { r: R.r, class: 'universe-twinkle-ping' }, all);
  const ring = part('g', {}, all);
  const line = part('circle', { r: R.r, class: 'universe-twinkle-line' }, ring);
  // (pathLength 1: the arc's dash is how far round it has filled; from the top, clockwise)
  const arc = part('circle', { r: R.r, class: 'universe-twinkle-arc', pathLength: 1, transform: 'rotate(-90)' }, ring);
  const star = part('g', {}, all);
  const glint = part('path', { d: STAR_PATH, class: 'universe-twinkle-glint', transform: `rotate(45) scale(${STAR.glint})` }, star);
  part('path', { d: STAR_PATH, class: 'universe-twinkle-rays' }, star);
  part('circle', { r: STAR.core / (STAR.least / UNIT), class: 'universe-twinkle-core' }, star);
  // (what was written last, so a frame writes only what moved)
  const was = new Map();
  const put = (node, key, value) => {
    const k = `${key}`;
    let w = was.get(node);
    if (!w) was.set(node, (w = {}));
    if (w[k] === value) return;
    w[k] = value;
    if (key === 'on') node.toggleAttribute('data-on', value);
    else if (key.startsWith('--')) node.style.setProperty(key, value);
    else if (key === 'transform' && node === el) node.style.transform = value;
    else if (key === 'opacity' && node === el) node.style.opacity = value;
    else node.setAttribute(key, value);
  };
  return { el, all, ping, ring, line, arc, star, glint, put };
}

export function createTwinkle({ box = () => null, toScreen = null, frame = () => ({ w: 0, h: 0 }), behind = () => false, doc = null } = {}) {
  let litId = null;
  let age = 0;
  let clock = 0;
  let gone = false;
  let shown = null; // (the light drawn last, for its fade when it's let go)
  let beatBy = 0; // (how far a jump's quicker twinkle has run its clock on)
  let lockShown = 0;
  let lockOn = 0;
  let goAge = null; // (seconds since its jump went)
  const was = { light: null, age: 0, alpha: 1 };
  const at = { x: 0, y: 0, z: 0 };
  let host = null;
  let main = null;
  let leaving = null;
  const now = { on: false, x: 0, y: 0, alpha: 0, ring: 1, ringAlpha: 0, star: 0, starAlpha: 0, turn: 0, glint: 0, lock: 0, lockOn: 0, rest: 1, ping: 1, pingAlpha: 0, leaving: { on: false, x: 0, y: 0, scale: 1, alpha: 0 } };

  // (its marks made in the tags' layer once there is one, under the tags; moved if the layer is made again)
  const marks = () => {
    const b = box?.() ?? null;
    if (b !== host) {
      main?.el.remove?.();
      leaving?.el.remove?.();
      main = leaving = null;
      host = b;
      if (b) {
        const d = doc ?? b.ownerDocument;
        main = markOf(d);
        leaving = markOf(d);
        b.insertBefore ? b.insertBefore(leaving.el, b.firstChild ?? null) : b.appendChild(leaving.el);
        b.insertBefore ? b.insertBefore(main.el, b.firstChild ?? null) : b.appendChild(main.el);
      }
    }
    return main;
  };
  // where a light is on the canvas, on a whole device pixel (a vector put between two is drawn soft), or null
  const ratio = () => (host?.ownerDocument?.defaultView?.devicePixelRatio || doc?.defaultView?.devicePixelRatio || 1);
  const place = (light) => {
    if (!toScreen || !light) return null;
    toScreen(light.at[0], light.at[1], light.at[2], at);
    const { w, h } = frame();
    if (!(at.z > 0) || at.x < -HALF || at.y < -HALF || at.x > w + HALF || at.y > h + HALF) return null;
    if (behind(at.x, at.y, at.z, light.id)) return null;
    const r = ratio();
    return { x: Math.round(at.x * r) / r, y: Math.round(at.y * r) / r };
  };
  const colourOf = (light) => {
    if (light.tint) shade.setRGB(light.tint[0], light.tint[1], light.tint[2]);
    else shade.set(light.color ?? '#ffffff');
    return `#${shade.lerp(WHITE, TWINKLE.white).getHexString()}`;
  };
  const hide = (m, into) => {
    into.on = false;
    m?.put(m.el, 'on', false);
  };

  const fade = (cam, step, live) => {
    const into = now.leaving;
    if (!was.light) return hide(leaving, into);
    was.age += step;
    const l = leaveAt(was.age, live);
    const sky = l.alpha > 0 ? lightNow(was.light, cam) : null;
    const p = sky && sky.k > 0 ? place(was.light) : null;
    if (!p) {
      was.light = null;
      return hide(leaving, into);
    }
    Object.assign(into, { on: true, x: p.x, y: p.y, scale: l.scale, alpha: l.alpha * sky.k * was.alpha });
    if (!leaving) return;
    leaving.put(leaving.el, 'on', true);
    leaving.put(leaving.el, 'transform', `translate(${p.x - HALF}px, ${p.y - HALF}px)`);
    leaving.put(leaving.el, 'opacity', `${n3(into.alpha)}`);
    leaving.put(leaving.all, 'transform', `scale(${n3(l.scale)})`);
  };

  return {
    now,
    update(cam, light, dt = 0, { t = null, live = true, lock = null, go = false } = {}) {
      if (gone) return;
      const m = marks();
      const step = Math.max(0, dt) || 0;
      clock += step;
      const id = light?.id ?? null;
      if (id !== litId) {
        // (not one its jump took: that one flared out)
        if (shown && goAge === null && live) {
          was.light = shown;
          was.age = 0;
          was.alpha = now.alpha;
          if (leaving && main) {
            // (the one let go keeps the look it had: its colour, its ring and its star as they were)
            for (const [key, part] of [['transform', 'ring'], ['opacity', 'ring'], ['transform', 'star'], ['opacity', 'star'], ['opacity', 'line'], ['opacity', 'glint']]) leaving.put(leaving[part], key, main[part].getAttribute(key) ?? '');
            leaving.put(leaving.el, '--tw', colourOf(shown));
            leaving.put(leaving.arc, 'opacity', '0');
            leaving.put(leaving.ping, 'opacity', '0');
          }
        }
        litId = id;
        age = 0;
        beatBy = 0;
        lockShown = 0;
        lockOn = 0;
        goAge = null;
        if (light && m) m.put(m.el, '--tw', colourOf(light));
      } else age += step;
      fade(cam, step, live);
      if (go && light) goAge = goAge === null ? 0 : goAge + step;
      const sky = lightNow(light, cam);
      const g = goAge === null ? null : goAt(goAge, live);
      const p = sky && sky.k > 0 && !(g && !(g.k > 0)) ? place(light) : null;
      if (!p) {
        hide(m, now);
        shown = null;
        return;
      }
      // a jump coming round: the lock eased toward where it has come (no step from a frame's angle), whole as it goes
      const ease = live ? 1 - Math.exp(-step * 14) : 1;
      lockOn = toward(lockOn, lock !== null || g ? 1 : 0, ease);
      lockShown = toward(lockShown, g ? 1 : lock !== null ? clamp01(lock) : lockShown, ease);
      const lk = lockAt(lockShown);
      if (live) beatBy += step * (lk.quick - 1) * lockOn;
      const tt = (t ?? clock) + beatBy;
      const look = twinkleLook(sky.bright);
      const ring = ringAt(age, tt, live);
      const ping = pingAt(age, live);
      const sh = shimmerAt(tt, live);
      const tight = 1 + (lk.scale - 1) * lockOn;
      Object.assign(now, {
        on: true,
        x: p.x,
        y: p.y,
        alpha: sky.k * (g ? g.k : 1),
        ring: ring.scale * tight * (g ? g.scale : 1),
        ringAlpha: ring.alpha * (g ? g.alpha : 1),
        star: (look.size / UNIT) * sh.scale * (g ? g.size : 1),
        starAlpha: Math.min(1, look.gain * (g ? g.gain : 1)),
        turn: sh.turn,
        glint: sh.glint,
        lock: lockShown,
        lockOn,
        rest: lk.rest,
        ping: ping.scale,
        pingAlpha: ping.alpha * TWINKLE.ping.strength,
      });
      shown = light;
      if (!m) return;
      // (the beat: the line a little stronger and weaker; a jump's lock: the line fainter but for the arc filled)
      const lineAlpha = (0.72 + 0.28 * ring.beat) * (1 + (lk.rest - 1) * lockOn);
      m.put(m.el, 'on', true);
      m.put(m.el, 'transform', `translate(${p.x - HALF}px, ${p.y - HALF}px)`);
      m.put(m.el, 'opacity', `${n3(now.alpha)}`);
      m.put(m.ring, 'transform', `scale(${n3(now.ring)})`);
      m.put(m.ring, 'opacity', `${n3(now.ringAlpha)}`);
      m.put(m.line, 'opacity', `${n3(lineAlpha)}`);
      m.put(m.arc, 'opacity', `${n3(lockOn)}`);
      m.put(m.arc, 'stroke-dasharray', `${n3(lockShown)} 1`);
      m.put(m.star, 'transform', `rotate(${n3(now.turn)}) scale(${n3(now.star)})`);
      m.put(m.star, 'opacity', `${n3(now.starAlpha)}`);
      m.put(m.glint, 'opacity', `${n3(now.glint)}`);
      m.put(m.ping, 'transform', `scale(${n3(now.ping)})`);
      m.put(m.ping, 'opacity', `${n3(now.pingAlpha)}`);
    },
    dispose() {
      if (gone) return;
      gone = true;
      main?.el.remove?.();
      leaving?.el.remove?.();
      main = leaving = host = null;
    },
  };
}
