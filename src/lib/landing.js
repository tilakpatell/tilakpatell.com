// A ship you flew in on from the universe map, brought down into a world live, as the world draws it,
// from the moment it breaks out of the cloud to the moment you stand beside it (the decision:
// docs/decisions/2026-12-12-arrivals-are-flown-not-filmed.md). Each world that lands one says where
// and how (its ground, where the crash strikes, the smooth one's waypoints, the camera's numbers,
// where you stand), and this is the rest, the same for all of them. Two ways down:
//   smooth  flown through the world's waypoints (lib/cutscene/flight.js), slowed to a hover and set
//           down on its gear;
//   crash   come in too fast and out of hand: falling, rolling and smoking, a strike, a bounce, a long
//           plough and a slew round to rest.
// The crash is not keyed by hand. It is a small simulation (gravity, the air’s drag, a lift that
// fails, the ground’s blow, its friction, the hull rocking to rest on it), run once at a fixed step
// and sampled, so the fall is a fall, the ground is the world’s own, and every run is the same; it is
// aimed by moving its start till it strikes where the world says. The camera is the same rig for
// both: a chase that lags (in the crash, one that cannot keep up and watches it go in), or a watcher
// at a spot, then a glide round onto the world's own first frame of you, so the hand-over has no jump.
// Pure.
//
// The ship’s frame: its origin is the bottom of its hull under the hull’s middle; heading, pitch and
// bank are three’s ‘YXZ’ turns of a ship whose nose is −z. Its size is the stock Falcon’s (FALCON)
// times the world's `scale`.
//
//   makeLanding(world) → { LIFT, MIDDLE, SPAN, LONG, GLIDE, landingPlan, landingAt, shakeAt, smokeAt,
//     cloudAt, dustAt, scarOf, solidsOf }
//   world: {
//     ground(x, z) → y,
//     scale (1),
//     stand(rest) → { walker: { at: [x, z], yaw }, end: { at, look, fov } }: where you stand by the
//       ship at rest (its [x, y, z]), and the camera's last frame, the world's first of you,
//     crash: { hit: [x, z], out (m over the ground it comes out of the cloud), v (m/s), camera(c) },
//       c: { impact, rest, hit, way, right } → { back(t), up(t), side(t), w(t), watch, fov },
//     smooth: { keys (flight.js's), down (s: on its gear), gear: [from, over], pad (y of its
//       downwash, else the ground's), camera(rest) },
//     cloud: { eye: whether the cloud stands round the eye's first second and a half too (true),
//       size (1) },
//     above(x, z) → y: the least height the camera keeps to there (over the world's woods: none by
//       default),
//     smoke (`scale`): how big its smoke is, the trail and the wreck's column (a small ship in a small
//       world still burns as a ship does) }
//   landingPlan(outcome) → { outcome, T, step, ship[], camera[], walker, rest, impact, still,
//     contacts } (null for an outcome the world has no way down for)
//     ship[i]: { at, heading, pitch, bank, gear, speed } and camera[i]: { at, look, fov }, every `step`
//     seconds from 0 (out of the cloud) to T (yours); impact: the blow’s time (crash), still: when it stops
//   landingAt(plan, t) → { ship, camera } at t, blended between steps and held past the ends; the
//     camera with its shake in it
//   smokeAt(plan, t), dustAt(plan, t), cloudAt(plan, t) → [{ at, size, opacity, turn }] the puffs now:
//     the smoke it trails and the column off the wreck (on past T, thinning), the earth it throws up
//     or the downwash, the cloud it comes out of
//   scarOf(plan) → [{ at: [x, y, z], t }] the furrow’s line along the ground from the blow, each point
//     with the time the ship ploughed it (empty for a set-down)
//   solidsOf(plan) → [{ at: [x, z], r }] the ship where it came to rest, as the walk’s circles

import { curveAt, flown } from './cutscene/flight';

// its gear holds its hull this high over the ground; the hull’s middle is `middle` over its bottom;
// the saucer’s half-width and the nose’s and tail’s reach from the middle (the stock Falcon’s, m)
export const FALCON = { lift: 1.1, middle: 3.6, span: 12.8, long: 17 };
const STEP = 1 / 60;
const G = 9.81;
const UP = [0, 1, 0];

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth01 = (k) => {
  const u = clamp(k, 0, 1);
  return u * u * (3 - 2 * u);
};
const mix = (a, b, k) => a + (b - a) * k;
const mix3 = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const turn = (from, to) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from));
export const headingOf = (vx, vz) => Math.atan2(-vx, -vz);
const back = (h) => [Math.sin(h), 0, Math.cos(h)];
// a small seeded wobble: the same each run
const wob = (t, f, s) => Math.sin(t * f + s) * 0.6 + Math.sin(t * f * 2.3 + s * 1.7) * 0.4;
const rand = (i, k) => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

// a pace that sets off gently and settles slowly (a cubic-bezier ease)
const PACE = [0.42, 0, 0.2, 1];
const bez = (a, b, k) => 3 * a * k * (1 - k) ** 2 + 3 * b * k * k * (1 - k) + k ** 3;
function paced(k) {
  let u = clamp(k, 0, 1);
  for (let i = 0; i < 8; i++) {
    const x = bez(PACE[0], PACE[2], u) - k;
    const dx = 3 * PACE[0] * (1 - u) ** 2 + 6 * (PACE[2] - PACE[0]) * u * (1 - u) + 3 * (1 - PACE[2]) * u * u;
    if (Math.abs(dx) < 1e-6) break;
    u = clamp(u - x / dx, 0, 1);
  }
  return bez(PACE[1], PACE[3], u);
}

// the air’s drag (a·|v|², terminal near 115 m/s), a lift that fails over its first `fail` seconds;
// the blow (what it keeps of its way along the ground, what bounces), the plough (its friction, how
// deep it digs) and the rock to rest
const FALL = { drag: 7.4e-4, lift: 4.2, fail: 3.4 };
const BLOW = { keep: 0.62, again: 0.88, bounce: 0.13, least: 3 };
const PLOUGH = { mu: 0.85, sink: 0.55, stop: 0.35 };
const ROCK = { bank: 0.1, pitch: -0.035, w: 6.5, damp: 0.32 };
const CLOUD = { n: 26, until: 1.5, clear: [0.5, 2.2] };
const EVERY = 1 / 15;

export function makeLanding(world) {
  const ground = world.ground;
  const s = world.scale ?? 1;
  const LIFT = FALCON.lift * s;
  const MIDDLE = FALCON.middle * s;
  const SPAN = FALCON.span * s;
  const LONG = FALCON.long * s;
  const GLIDE = world.glide ?? 3.4; // s round onto your view
  const AFTER = world.after ?? 1.1; // s it is watched still before the camera comes round
  const cloudSize = world.cloud?.size ?? 1;
  const cloudEye = world.cloud?.eye ?? true;
  const SMOKE = world.smoke ?? s;
  const above = world.above ?? null;
  // (the camera kept over the world's least height for it, rising off it, never pushed down)
  const kept = (at) => (above && at[1] < above(at[0], at[2]) ? [at[0], above(at[0], at[2]), at[2]] : at);

  // how far the hull reaches under its middle tilted so: the nose or tail down by the pitch, a rim by
  // the bank (the larger, with a little of the other)
  const reachDown = (pitch, bank) => {
    const p = LONG * Math.abs(Math.sin(pitch));
    const b = SPAN * Math.abs(Math.sin(bank));
    return Math.max(p, b) + 0.35 * Math.min(p, b);
  };

  // ── the crash: the fall, simulated ──
  function fallRun(start) {
    const crash = world.crash;
    let p = [...start];
    let v = [...crash.v];
    let heading = headingOf(v[0], v[2]);
    let pitch = 0;
    let bank = 0;
    let rates = { h: 0, p: 0, b: 0 };
    let down = false;
    let impact = null;
    let still = null;
    let sink = 0;
    let hop = null; // (after the blow, its hop off the ground: { h, v })
    let lastFall = 0;
    const out = [];
    const contacts = [];
    for (let i = 0; still == null || out.length * STEP < still + 0.05; i++) {
      const t = i * STEP;
      if (t > 30) break;
      if (still == null) {
        if (!down && hop == null) {
          // the air: gravity, the drag, a lift failing; its attitude the way it falls, its nose a little
          // low, the roll it can’t hold growing, a slip and a yaw wandering
          const speed = len(v);
          const lift = FALL.lift * (1 - smooth01(t / FALL.fail));
          const a = [-FALL.drag * speed * v[0], -G + lift - FALL.drag * speed * v[1], -FALL.drag * speed * v[2]];
          // (the roll turns its way a little, as a wing dropped does)
          const flat = Math.hypot(v[0], v[2]);
          const swing = flat > 1 ? (0.22 * G * Math.tan(bank)) / flat : 0;
          const [vx, vz] = [v[0] * Math.cos(swing * STEP) + v[2] * Math.sin(swing * STEP), -v[0] * Math.sin(swing * STEP) + v[2] * Math.cos(swing * STEP)];
          v = [vx + a[0] * STEP, v[1] + a[1] * STEP, vz + a[2] * STEP];
          p = add(p, v, STEP);
          const was = { h: heading, p: pitch, b: bank };
          heading = turn(heading, headingOf(v[0], v[2]) + 0.1 * wob(t, 0.8, 4));
          pitch = 0.82 * Math.atan2(v[1], Math.hypot(v[0], v[2])) + 0.07 * wob(t, 2.1, 1);
          bank = 0.16 * wob(t, 1.5, 2) + 0.42 * smooth01(t / 5.2);
          rates = { h: (heading - was.h) / STEP, p: (pitch - was.p) / STEP, b: (bank - was.b) / STEP };
          const floor = ground(p[0], p[2]);
          if (p[1] - reachDown(pitch, bank) <= floor) {
            // the blow: the nose or the rim takes it; the hull is slammed down level on it and a slew
            // begun the way the low side drags; what’s left of its fall throws it a little back up
            impact = t;
            contacts.push(t);
            v = [v[0] * BLOW.keep, 0, v[2] * BLOW.keep];
            hop = { h: 0, v: Math.abs(lastFall) * BLOW.bounce };
            rates = { h: rates.h * 0.3 + Math.sign(bank || 1) * 0.95, p: 1.6, b: -bank * 4 };
            p[1] = floor + reachDown(pitch, bank);
          }
          lastFall = v[1];
        } else if (hop) {
          // after the blow: pivoting down level onto the ground on its low point (its middle comes down
          // as the hull swings level, not as a fall from where its nose struck), hopping a little off it
          hop.v -= G * STEP;
          hop.h += hop.v * STEP;
          p = [p[0] + v[0] * STEP, p[1], p[2] + v[2] * STEP];
          heading += rates.h * STEP;
          rates.h *= Math.exp(-0.5 * STEP);
          rates.p += (-49 * pitch - 8 * rates.p) * STEP;
          rates.b += (-49 * bank - 8 * rates.b) * STEP;
          pitch += rates.p * STEP;
          bank += rates.b * STEP;
          const floor = ground(p[0], p[2]);
          p[1] = floor + reachDown(pitch, bank) + Math.max(0, hop.h);
          if (hop.h <= 0 && hop.v < 0) {
            // down again: a second, smaller blow, and on into the plough
            contacts.push(t);
            v = [v[0] * BLOW.again, 0, v[2] * BLOW.again];
            rates.h += Math.sign(bank || 1) * 0.3;
            rates.p += 0.5;
            const up = Math.abs(hop.v) * 0.3;
            hop = up > BLOW.least * s ? { h: 0, v: up } : null;
            if (!hop) down = true;
          }
        } else {
          // the plough: along the ground, its friction slowing it, its nose slewing on round as it goes
          // (its way kept: it slides on sideways), digging in, the hull rocking down onto its rest
          const flat = Math.hypot(v[0], v[2]);
          const slow = PLOUGH.mu * G * STEP;
          const k = flat > slow ? (flat - slow) / flat : 0;
          v = [v[0] * k, 0, v[2] * k];
          p = add(p, v, STEP);
          rates.h *= Math.exp(-1.1 * STEP);
          heading += rates.h * STEP;
          rates.p += (-ROCK.w * ROCK.w * (pitch - ROCK.pitch) - 2 * ROCK.damp * ROCK.w * rates.p) * STEP;
          rates.b += (-ROCK.w * ROCK.w * (bank - ROCK.bank) - 2 * ROCK.damp * ROCK.w * rates.b) * STEP;
          pitch += rates.p * STEP;
          bank += rates.b * STEP;
          sink = Math.min(PLOUGH.sink * s, sink + 0.6 * s * STEP);
          p[1] = ground(p[0], p[2]) - sink + reachDown(pitch, bank) * 0.5;
          if (k === 0 || flat < PLOUGH.stop) {
            v = [0, 0, 0];
            still = t;
          }
        }
      }
      out.push({ at: [...p], heading, pitch, bank, gear: 0, speed: len(v) });
    }
    return { out, impact, still, contacts };
  }

  // the fall aimed: run once from over the hit, then moved by however far off it came down, a few times
  function aimedFall() {
    const { hit, out: high, v } = world.crash;
    let start = [hit[0] - v[0] * 5, 0, hit[1] - v[2] * 5];
    start[1] = ground(hit[0], hit[1]) + high;
    let run = fallRun(start);
    for (let n = 0; n < 4; n++) {
      const at = run.out[Math.round(run.impact / STEP)].at;
      start = [start[0] + hit[0] - at[0], start[1], start[2] + hit[1] - at[2]];
      run = fallRun(start);
    }
    return run;
  }

  // ── the camera: a chase that lags, then round to you ──
  // a critically damped spring after where the chase would be (`back` m behind the ship along its way,
  // `up` over it, `side` to its right), looking a little ahead of it; `watch` from `at` on: a spot it
  // eases to and watches from instead; then over GLIDE s from `from` (in time), round onto your view
  function chased(ship, { back: b, up, side, w, watch = null, from, end, fov0 }) {
    const cam = [];
    const mid = (q) => [q.at[0], q.at[1] + MIDDLE, q.at[2]];
    const way = (i) => {
      const a = ship[Math.max(0, i - 6)].at;
      const c = ship[Math.min(ship.length - 1, i + 6)].at;
      const d = [c[0] - a[0], 0, c[2] - a[2]];
      return Math.hypot(d[0], d[2]) > 0.3 ? unit(d) : null;
    };
    let dir = way(0) ?? [0, 0, -1];
    const want = (i, t) => {
      const q = ship[i];
      dir = way(i) ?? dir;
      const right = [-dir[2], 0, dir[0]];
      if (watch && t >= watch.at) return watch.spot;
      return add(add(add(mid(q), dir, -b(t)), right, side(t)), UP, up(t));
    };
    let at = want(0, 0);
    let vel = watch && watch.at <= 0 ? [0, 0, 0] : [0, 1, 2].map((j) => (ship[1].at[j] - ship[0].at[j]) / STEP);
    let look = mid(ship[0]);
    for (let i = 0; i < ship.length; i++) {
      const t = i * STEP;
      const target = want(i, t);
      const ww = watch && t >= watch.at ? watch.w : w(t);
      const acc = [0, 1, 2].map((j) => ww * ww * (target[j] - at[j]) - 2 * ww * vel[j]);
      vel = add(vel, acc, STEP);
      at = add(at, vel, STEP);
      const lifted = kept(at);
      if (lifted !== at) {
        at = lifted;
        vel = [vel[0], Math.max(0, vel[1]), vel[2]];
      }
      const q = ship[i];
      const lead = q.speed > 1 ? unit(add([0, 0, 0], dir, 1)) : [0, 0, 0];
      const aim = add(mid(q), lead, Math.min(10 * s, q.speed * 0.12));
      look = mix3(look, aim, 1 - Math.exp(-7 * STEP));
      cam.push({ at, look, fov: fov0 });
    }
    // round onto your view: from `from` on the chase is blended into it, at a pace that sets off and settles
    const n = cam.length;
    return cam.map((c, i) => {
      const t = i * STEP;
      if (t <= from) return c;
      const k = paced((t - from) / (n * STEP - STEP - from));
      return { at: k >= 1 ? end.at : kept(mix3(c.at, end.at, k)), look: mix3(c.look, end.look, k), fov: mix(c.fov, end.fov, k) };
    });
  }

  function crashPlan() {
    const run = aimedFall();
    const T = run.still + AFTER + GLIDE;
    const ship = [...run.out];
    while (ship.length * STEP <= T + STEP / 2) ship.push({ ...ship[ship.length - 1] });
    const rest = ship[ship.length - 1];
    const { walker, end } = world.stand(rest.at);
    // (the world's camera: from where it is as it hits, along the plough and across it)
    const hit = ship[Math.round(run.impact / STEP)];
    const way = unit([rest.at[0] - hit.at[0], 0, rest.at[2] - hit.at[2]]);
    const right = [-way[2], 0, way[0]];
    const own = world.crash.camera({ impact: run.impact, rest: rest.at, hit: hit.at, way, right });
    const camera = chased(ship, { ...own, from: run.still + AFTER, end, fov0: own.fov ?? 52 });
    return { outcome: 'crash', T, step: STEP, ship, camera, walker, rest: { ...rest }, impact: run.impact, still: run.still, contacts: run.contacts };
  }

  // ── the smooth one: flown through the world's waypoints and set down on its gear ──
  function smoothPlan() {
    const { keys: path, down, gear = [5.0, 0.9] } = world.smooth;
    const keys = flown(path, { step: STEP, pin: 0.7 });
    const T = down + 1.2 + GLIDE;
    const ship = [];
    for (let i = 0; i * STEP <= T + STEP / 2; i++) {
      const t = i * STEP;
      const k = keys.findIndex((q) => q.t >= t);
      const q = k <= 0 ? keys[Math.max(0, k)] : keys[k];
      const p = k > 0 ? keys[k - 1] : q;
      const f = q.t > p.t ? (t - p.t) / (q.t - p.t) : 0;
      const v = curveAt(keys, t).v;
      ship.push({
        at: mix3(p.at, q.at, f),
        heading: mix(p.heading, turn(p.heading, q.heading), f),
        pitch: mix(p.pitch, q.pitch, f),
        bank: mix(p.bank, q.bank, f),
        gear: smooth01((t - gear[0]) / gear[1]),
        speed: len(v),
      });
    }
    const rest = ship[ship.length - 1];
    const { walker, end } = world.stand(rest.at);
    const own = world.smooth.camera(rest.at);
    const camera = chased(ship, { ...own, from: down + 1.2, end, fov0: own.fov ?? 52 });
    return { outcome: 'smooth', T, step: STEP, ship, camera, walker, rest: { ...rest }, impact: null, still: down, contacts: [] };
  }

  function landingPlan(outcome) {
    if (outcome === 'crash' && world.crash) return crashPlan();
    if (outcome === 'smooth' && world.smooth) return smoothPlan();
    return null;
  }

  // ── at a moment ──
  function sampled(list, t) {
    const f = clamp(t / STEP, 0, list.length - 1);
    const i = Math.floor(f);
    return [list[i], list[Math.min(list.length - 1, i + 1)], f - i];
  }
  function shakeAt(plan, t) {
    // (the air’s buffet as it falls, then the blow, dying away; a set-down only a touch as it lands)
    const hard = plan.outcome === 'crash';
    let k = hard ? 0.18 * smooth01(t / 1.5) * (plan.impact != null && t > plan.impact ? 0 : 1) : 0;
    for (const c of plan.contacts) if (t >= c) k += (c === plan.impact ? 1.5 : 0.5) * Math.exp(-(t - c) * 2.4);
    if (!hard && t > plan.still - 0.1) k += 0.08 * Math.exp(-(t - plan.still) * 4);
    return [wob(t, 37, 1) * k, wob(t, 43, 2) * k * 0.8, wob(t, 31, 3) * k * 0.5];
  }
  function landingAt(plan, t) {
    const [a, b, f] = sampled(plan.ship, t);
    const ship = { at: mix3(a.at, b.at, f), heading: mix(a.heading, turn(a.heading, b.heading), f), pitch: mix(a.pitch, b.pitch, f), bank: mix(a.bank, b.bank, f), gear: mix(a.gear, b.gear, f), speed: mix(a.speed, b.speed, f) };
    const [c, d, g] = sampled(plan.camera, t);
    const fade = 1 - smooth01((t - (plan.T - GLIDE)) / GLIDE); // (still by the time it is your view)
    const k = shakeAt(plan, t);
    const camera = { at: add(mix3(c.at, d.at, g), k, fade * Math.min(1, s * 2)), look: mix3(c.look, d.look, g), fov: mix(c.fov, d.fov, g) };
    return { ship, camera };
  }

  // ── what it throws into the air ──
  const shipAt = (plan, t) => sampled(plan.ship, t)[0];
  const sternOf = (q) => add(add(q.at, back(q.heading), LONG * 0.72), UP, MIDDLE * 0.8);

  function smokeAt(plan, t) {
    if (plan.outcome !== 'crash') return [];
    const out = [];
    // the trail, off its stern, from the cloud to the blow and a little after
    const trailTo = Math.min(t, plan.still);
    for (let i = Math.max(0, Math.ceil((t - 2.4) / EVERY)); i * EVERY <= trailTo; i++) {
      const born = i * EVERY;
      const age = t - born;
      const life = born < plan.impact ? 2.4 : 1.8;
      if (age > life) continue;
      const at = sternOf(shipAt(plan, born));
      const k = age / life;
      out.push({ at: [at[0] + ((rand(i, 3) - 0.5) * 3 + age * 1.2) * SMOKE, at[1] + age * 2.4 * SMOKE, at[2] + (rand(i, 4) - 0.5) * 3 * SMOKE], size: (5 + age * 10) * SMOKE, opacity: 0.8 * (1 - k) * Math.min(1, age * 8), turn: rand(i, 5) * 6.283 });
    }
    // the column off the wreck once it is still: puffs every quarter second, rising and drifting east
    // on the wind, thinning over the next minute and a half
    const still = plan.still;
    const LIFE = 7;
    const EV = 0.25;
    for (let i = Math.max(0, Math.ceil((t - still - LIFE) / EV)); still + i * EV <= t; i++) {
      const born = still + i * EV;
      const age = t - born;
      if (age > LIFE) continue;
      const thin = 1 - smooth01((born - still) / 90);
      if (thin <= 0) continue;
      const base = sternOf(plan.rest);
      const k = age / LIFE;
      out.push({ at: [base[0] + ((rand(i, 6) - 0.5) * 4 + age * 2.2) * SMOKE, base[1] + (-1 + age * 3.6) * SMOKE, base[2] + (rand(i, 7) - 0.5) * 4 * SMOKE], size: (6 + age * 5) * SMOKE, opacity: 0.7 * thin * (1 - k) * Math.min(1, age * 4), turn: rand(i, 8) * 6.283 });
    }
    return out;
  }

  // the cloud it comes out of: big puffs standing where the ship (and the eye, `cloud.eye`) were in
  // their first second and a half, which both pass out through, gone by the end of `clear`; none
  // within a few metres of the eye, where a card the size of a house would fill the view flat
  function cloudAt(plan, t) {
    const thin = 1 - smooth01((t - CLOUD.clear[0]) / (CLOUD.clear[1] - CLOUD.clear[0]));
    if (thin <= 0) return [];
    const eye = sampled(plan.camera, t)[0].at;
    const out = [];
    for (let i = 0; i < CLOUD.n; i++) {
      const by = rand(i, 21) * CLOUD.until;
      const base = cloudEye && i % 3 === 0 ? sampled(plan.camera, by)[0].at : shipAt(plan, by).at;
      const at = [base[0] + (rand(i, 22) - 0.5) * 70 * cloudSize, base[1] + (rand(i, 23) - 0.5) * 30 * cloudSize, base[2] + (rand(i, 24) - 0.5) * 70 * cloudSize];
      const near = smooth01((Math.hypot(at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]) - 10 * cloudSize) / (25 * cloudSize));
      if (near <= 0) continue;
      out.push({ at, size: (30 + rand(i, 25) * 34) * cloudSize, opacity: 0.9 * thin * near, turn: rand(i, 26) * 6.283 });
    }
    return out;
  }

  function dustAt(plan, t) {
    const out = [];
    if (plan.outcome === 'crash') {
      // the earth thrown up where it ploughs, either side and ahead, from the blow to where it stops
      if (t < plan.impact) return out;
      for (let i = Math.ceil(plan.impact / EVERY); i * EVERY <= Math.min(t, plan.still); i++) {
        const born = i * EVERY;
        const age = t - born;
        if (age > 2.6) continue;
        const q = shipAt(plan, born);
        const k = age / 2.6;
        const big = born - plan.impact < 0.35 ? 1.8 : 1;
        for (const side of [-1, 1]) {
          const r = [Math.cos(q.heading) * side, 0, -Math.sin(q.heading) * side];
          const at = add(add(q.at, r, SPAN * 0.8 + age * 3 * s), UP, (1.5 + age * 2.6 * big) * s);
          out.push({ at: [at[0] + (rand(i, side + 7) - 0.5) * 4 * s, at[1], at[2] + (rand(i, side + 9) - 0.5) * 4 * s], size: (6 + age * 8) * big * s, opacity: 0.85 * (1 - k) * Math.min(1, age * 10), turn: rand(i, side + 11) * 6.283 });
        }
      }
      return out;
    }
    // a set-down’s downwash: the grass’s dust blown out from under it as it comes low and lands
    const pad = world.smooth?.pad;
    const from = plan.still - 1.6;
    for (let i = Math.max(Math.ceil(from / EVERY), Math.ceil((t - 1.8) / EVERY)); i * EVERY <= Math.min(t, plan.still + 0.4); i++) {
      const born = i * EVERY;
      const age = t - born;
      if (age > 1.8) continue;
      const q = shipAt(plan, born);
      const a = rand(i, 1) * 6.283;
      const r = (8 + age * 14) * s;
      const x = q.at[0] + Math.cos(a) * r;
      const z = q.at[2] + Math.sin(a) * r;
      out.push({ at: [x, (pad ?? ground(x, z)) + (0.8 + age * 1.4) * s, z], size: (4 + age * 6) * s, opacity: 0.5 * (1 - age / 1.8) * Math.min(1, age * 8), turn: rand(i, 2) * 6.283 });
    }
    return out;
  }

  function scarOf(plan) {
    if (plan.outcome !== 'crash') return [];
    const out = [];
    let last = null;
    for (let i = Math.round(plan.impact / STEP); i * STEP <= plan.still + STEP / 2; i++) {
      const q = plan.ship[i];
      if (last && Math.hypot(q.at[0] - last[0], q.at[2] - last[2]) < 0.8 * s) continue;
      last = q.at;
      out.push({ at: [q.at[0], ground(q.at[0], q.at[2]), q.at[2]], t: i * STEP });
    }
    return out;
  }

  function solidsOf(plan) {
    const r = plan.rest;
    const f = [-Math.sin(r.heading), -Math.cos(r.heading)];
    // (the saucer, and the mandibles out ahead of it)
    return [
      { at: [r.at[0], r.at[2]], r: SPAN - s },
      { at: [r.at[0] + f[0] * (SPAN + 2 * s), r.at[2] + f[1] * (SPAN + 2 * s)], r: 5 * s },
    ];
  }

  return { LIFT, MIDDLE, SPAN, LONG, GLIDE, landingPlan, landingAt, shakeAt, smokeAt, cloudAt, dustAt, scarOf, solidsOf };
}
