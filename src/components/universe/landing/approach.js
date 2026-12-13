// E at a fandom planet, flown: the ship goes in under its own physics, as
// plain numbers (no three.js), so it's tested in Node; scene.js flies it in
// place of the step (as it flies Rick's portal's pull) and hands the end to
// what flying in by hand meets: sceneLanding.js's dive, or the step's crash.
//
// How fast it was going as E was pressed says how it goes in, by the law
// flying in by hand keeps (entry.js's ENTRY.fast, the most a landing allows):
// - at that or under, the glide: the ship comes round onto a line down into
//   the air a little ahead of under it (APPROACH.aim, the way it was going
//   along the ground), gathers speed to the approach's cruise, and brakes
//   so it meets the air's top at APPROACH.entry, coming down through it;
//   there the air takes it as it takes a ship flown in (the dive, the cloud
//   deck, on into the world). Slowly: seconds, from where a ship parks.
// - over it, the plunge: the ship comes round onto the planet's middle and
//   the engines go flat out (APPROACH.burn) on top of the planet's pull, so
//   it's going faster still through the air (too fast for it to take: its
//   line is said) and into the ground, where it's a crash, said as the
//   step says one ({ type: 'crash', id, at, normal, speed }).
//
// The physics: a planet pulls as a mass does, μ/r² toward its middle, μ set
// by its pull at its ground (APPROACH.gravity × its radius²). The ship is a
// point flown nose first: its speed changes by the pull and the engines
// along the nose, and its nose turns by the pull across it (over its
// speed: the path bends as a thrown stone's does) and by the pilot, at no
// more than a turn rate. So ½v² − μ/r changes by just the work the engines
// do (approachEnergy, run.work: the tests hold it to that). Gliding, the
// engines also hold the ship against the pull's sideways part and lend the
// pull's part along the nose back as braking, so the speed is the glide's
// own (the most they're asked for, run.asked, is within APPROACH.thrust).
// The motion is worked out in steps of APPROACH.h whatever the frame rate
// (a frame's time, cut to APPROACH.stall), so a run is the same at any.
//
// approachOf(ship, planet) → a run: { id, mode: 'glide' | 'crash', ... }, or null
// approachStep(run, ship, dt) → { ship, events, over }: the ship dt seconds on, the
//   step's crash in `events` where it hits the ground, and `over` once it's ended:
//   'ground' (that crash), or 'late' (a glide nothing took: down a share of the
//   air, APPROACH.deep, or APPROACH.most seconds on; the ship held still there)
// approachEnergy(run, ship) → ½v² − μ/r, the run's planet's, where the ship is
// pullOf(planet) → μ
//
// The planet is read where it is each step (planet.at: worldsNow.js moves a
// world round its star in place), and the ship where the scene has it (it
// carries a ship at a moving place with it), so the run goes on with both.

import { ENTRY, airTop, velocityOf } from '../entry';
import { SHIP, headingTo, noseOf } from '../ship';

export const APPROACH = {
  gravity: 10, // map units/s²: a planet's pull at its ground, falling off as the square of how far out (a big world's parked ship feels a quarter of it)
  cruise: SHIP.approach, // map units/s: the most a glide comes in at (the approach's, the throttle all the way at a world)
  entry: 6, // map units/s: and the speed it meets the air's top at (ENTRY.fast's 10 is the most the air takes)
  push: 5, // map units/s², net: a glide gathering speed (from a standstill: parked)
  brake: 3, // map units/s², net: and slowing onto the entry (it starts braking where that gets it there: v² = entry² + 2·brake·d)
  hold: 6, // 1/s: how quickly a glide's engines close on the speed they want
  thrust: 16, // map units/s²: the most the engines give, either way (a glide's braking against the pull)
  burn: 10, // map units/s²: the engines flat out, going in too fast, on top of the pull
  turn: SHIP.turn, // rad/s: the nose coming round, gliding (the ship's own at cruise)
  turnFast: SHIP.turn * SHIP.turnFast, // rad/s: and going in fast (the ship's own at the boost)
  aim: 0.25, // radians round from under the ship, the way it's going along the ground, where a glide's line meets the ground
  slow: 1, // map units/s: under this the pull turns the nose as it would at this speed (a ship nearly still)
  level: 3, // 1/s: the bank and the lean let go at
  h: 1 / 240, // s: the step the motion is worked out in
  stall: 0.25, // s: the most of one frame stepped (a hidden tab, a hitch)
  most: 14, // s: the longest a run goes before it gives up
  deep: 0.5, // of the air's depth: a glide this far down into it that nothing took gives up
};

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.sqrt(dot(a, a));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export const pullOf = (planet) => APPROACH.gravity * planet.r * planet.r;

// `dir` (a unit vector) turned toward `to` (a unit vector) by `most` radians at
// the most, in place: round the great circle between them
function turnToward(dir, to, most) {
  const c = clamp(dot(dir, to), -1, 1);
  const angle = Math.acos(c);
  if (angle < 1e-9) return;
  if (angle <= most) {
    dir[0] = to[0];
    dir[1] = to[1];
    dir[2] = to[2];
    return;
  }
  // the way round from dir toward to (dead against it, any way round: over the top, or sideways)
  let w = [to[0] - c * dir[0], to[1] - c * dir[1], to[2] - c * dir[2]];
  if (len(w) < 1e-6) w = Math.abs(dir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const wd = dot(w, dir);
  w = [w[0] - wd * dir[0], w[1] - wd * dir[1], w[2] - wd * dir[2]];
  const wl = len(w);
  const cs = Math.cos(most);
  const sn = Math.sin(most);
  for (let i = 0; i < 3; i++) dir[i] = dir[i] * cs + (w[i] / wl) * sn;
  const l = len(dir);
  for (let i = 0; i < 3; i++) dir[i] /= l;
}

export function approachOf(ship, planet) {
  if (!ship || !planet) return null;
  const p = [ship.x - planet.at[0], ship.y - planet.at[1], ship.z - planet.at[2]];
  const r = len(p);
  if (!(r > 1e-6)) return null;
  const mode = len(velocityOf(ship)) > ENTRY.fast ? 'crash' : 'glide';
  const dir = noseOf(ship);
  // a glide's line: down onto the ground a little ahead of under the ship, the way it's going along it
  const up = p.map((v) => v / r);
  const along = dir.map((v, i) => v - dot(dir, up) * up[i]);
  const al = len(along);
  const aim = al > 1e-3 ? up.map((v, i) => v * Math.cos(APPROACH.aim) + (along[i] / al) * Math.sin(APPROACH.aim)) : up;
  return {
    id: planet.id,
    mode,
    planet,
    mu: pullOf(planet),
    R: planet.r,
    top: airTop(planet),
    aim: aim.map((v) => v * planet.r), // (in the planet's frame: the point the glide flies at)
    speed: Math.max(0, ship.speed || 0),
    dir,
    t: 0,
    work: 0, // the engines' work so far, per unit mass: ∫ thrust along the nose × speed dt
    asked: 0, // the engines' pull last step (all of it, before any was held back: the glide's against the pull)
    over: null,
  };
}

export const approachEnergy = (run, ship) => {
  const at = run.planet.at;
  const r = Math.hypot(ship.x - at[0], ship.y - at[1], ship.z - at[2]);
  return 0.5 * (ship.speed || 0) ** 2 - run.mu / r;
};

// the speed a glide wants `d` out from the air's top: what braking at APPROACH.brake from
// there brings down to the entry at it, and no more than its cruise
const wantAt = (d) => Math.min(APPROACH.cruise, Math.sqrt(APPROACH.entry ** 2 + 2 * APPROACH.brake * Math.max(0, d)));

export function approachStep(run, ship, dt) {
  const at = run.planet.at;
  if (run.over) return { ship, events: [], over: run.over };
  const time = clamp(dt, 0, APPROACH.stall);
  const n = Math.max(1, Math.ceil(time / APPROACH.h - 1e-9));
  const h = time / n;
  const p = [ship.x - at[0], ship.y - at[1], ship.z - at[2]];
  const { dir, mu, R } = run;
  const glide = run.mode === 'glide';
  const ground = R + SHIP.radius;
  const events = [];
  const to = [0, 0, 0];
  for (let k = 0; k < n && time > 0; k++) {
    const r = len(p);
    // the pull: μ/r² toward the middle, read half a step on (so the step is good to its square)
    const half = 0.5 * run.speed * h;
    const m = [p[0] + dir[0] * half, p[1] + dir[1] * half, p[2] + dir[2] * half];
    const rm = len(m);
    const gk = -mu / (rm * rm * rm);
    const g = [m[0] * gk, m[1] * gk, m[2] * gk];
    const ga = dot(g, dir);
    // where it's heading: a glide, its line onto the ground ahead; going in fast, the middle
    const aim = glide ? run.aim : [0, 0, 0];
    for (let i = 0; i < 3; i++) to[i] = aim[i] - p[i];
    const tl = len(to);
    for (let i = 0; i < 3; i++) to[i] /= tl;
    const facing = Math.max(0, dot(dir, to)); // (the engines go once the nose is round toward it)
    let thrust;
    if (glide) {
      // the speed it wants here, closed on at `hold`, gathering no faster than `push` and only nose in
      const want = wantAt(r - run.top) * (run.speed > 0.05 || facing > 0.7 ? 1 : 0);
      const net = clamp(APPROACH.hold * (want - run.speed), -2 * APPROACH.brake, APPROACH.push * facing);
      thrust = net - ga;
      // (and the pull's sideways part held off too: the most the engines give, the rest of the brake let go)
      const side = Math.max(0, dot(g, g) - ga * ga);
      run.asked = Math.sqrt(thrust * thrust + side);
      const room = Math.sqrt(Math.max(0, APPROACH.thrust ** 2 - side));
      thrust = clamp(thrust, -room, room);
    } else {
      thrust = APPROACH.burn * facing;
      run.asked = thrust;
    }
    const v0 = run.speed;
    run.speed = Math.max(0, v0 + (ga + thrust) * h);
    // (on along the nose the speed was worked out along, at the step's mean speed: so what the pull
    // and the engines gave it is what it has, ½v² − μ/r kept to the engines' work)
    const v = 0.5 * (v0 + run.speed);
    for (let i = 0; i < 3; i++) p[i] += dir[i] * v * h;
    // the pull across the nose bends the way (the glide's engines hold it off), then the pilot's turn
    if (!glide) {
      const bend = h / Math.max(run.speed, APPROACH.slow);
      for (let i = 0; i < 3; i++) dir[i] += (g[i] - ga * dir[i]) * bend;
      const l = len(dir);
      for (let i = 0; i < 3; i++) dir[i] /= l;
    }
    turnToward(dir, to, (glide ? APPROACH.turn : APPROACH.turnFast) * h);
    run.work += thrust * v * h;
    run.t += h;
    const out = len(p);
    if (out <= ground) {
      // into the ground: where it hits, at the speed it's going into it
      const normal = p.map((c) => c / out);
      for (let i = 0; i < 3; i++) p[i] = normal[i] * ground;
      if (glide) run.over = 'late';
      else {
        run.over = 'ground';
        events.push({ type: 'crash', id: run.id, at: [at[0] + p[0], at[1] + p[1], at[2] + p[2]], normal, speed: Math.max(0, -dot(dir, normal)) * run.speed });
      }
      break;
    }
    if (run.t >= APPROACH.most || (glide && out < run.top - APPROACH.deep * (run.top - R))) {
      run.over = 'late';
      break;
    }
  }
  if (run.over === 'late') run.speed = 0; // (given up: the engines hold it where it is)
  const level = Math.hypot(dir[0], dir[2]);
  const ease = Math.exp(-APPROACH.level * time);
  const speed = run.speed;
  return {
    ship: {
      ...ship,
      x: at[0] + p[0],
      y: at[1] + p[1],
      z: at[2] + p[2],
      heading: level > 1e-4 ? headingTo(dir[0], dir[2]) : ship.heading,
      pitch: Math.asin(clamp(dir[1], -1, 1)),
      bank: (ship.bank || 0) * ease,
      lean: (ship.lean || 0) * ease,
      speed,
      vy: dir[1] * speed,
      slip: [0, 0, 0], // (the run owns the whole motion)
      lift: 0,
      rate: 0,
      tipRate: 0,
      rollRate: 0,
    },
    events,
    over: run.over,
  };
}
