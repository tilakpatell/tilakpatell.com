// How the ship handles past its rates and its speeds (ship.js's step): the
// flight assist. Pure, so it's tested in Node.
//
// The assist is a share, 0 … 1 (`input.assist`; the flight settings' Flight
// assist, all of it as it comes; the autopilot flies with all of it, its
// turns on their own easing, unbraked, as its steering was tuned: `stop`).
// All of it is how the ship always flew, tightened where it overshot: it
// flies where its nose points (no slide), and a turn let go stops, quickly,
// rather than carrying on (with the stick let go, or eased back, each turn's
// rate is braked as well as eased, so the nose ends where the pilot let go:
// 3° to 6° past at a full swing, where it had been 12° to 17°). Turned down, the ship keeps more of what it had:
// - a turn carries on further once it's let go (the stop is less of itself);
// - the speed it had is no longer swung round with the nose at once. What
//   the nose turned away from goes on as a slide (`slip`, [x, y, z], map
//   units a second in the map's own frame), swung round onto the nose at
//   `grip` a second, its speed kept: a skid at 0.9, a long drift at 0, so it
//   can be flown sideways past a station, turning to face it;
// - and let off the throttle, it coasts further (its coasting, times `coast`).
// Fittings that change how it handles (outfit.js's statsOf, through
// `input.tune`) come in through the agility as ever: the stop is a share of
// each turn's own easing, so a quicker ship stops quicker too.

import { NOSE, fromAngles, rotate, toAngles, turnToward } from './orient';

export const HANDLING = {
  stop: 3.5, // all of the assist: a turn coming to rest is braked by this many times its easing, radians a second, a second
  grip: [0.35, 8], // a second the slide's swung onto the nose at: with none of the assist, and with all of it but a breath (and at once with all of it)
  coast: [0.25, 1], // of its coasting, with none of the assist and with all of it
};

// Boost-cancel micro-drift ("power slide"): releasing boost or braking hard
// from above 1.15 × cruise while deflecting turn/climb > 0.55 opens a 0.65 s
// low-grip drift window that smoothly decays back to full assist grip.
export const DRIFT = {
  window: 0.65, // seconds the micro-drift grip drop lasts
  minBoostSpeed: 1.15, // multiple of hull cruise speed required
  minStick: 0.55, // turn/climb magnitude required
  gripDrop: 0.72, // share of assist grip transiently shed at drift start
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;

export function driftStep(wasDrift, { wasBoosting = false, boosting = false, braking = false, speed = 0, cruise = 1, stickMag = 0, dt = 0 } = {}) {
  const trigger = ((wasBoosting && !boosting) || braking) && Math.abs(speed) > cruise * DRIFT.minBoostSpeed && stickMag > DRIFT.minStick;
  if (trigger) return DRIFT.window;
  return Math.max(0, (Number.isFinite(wasDrift) ? wasDrift : 0) - Math.max(0, dt));
}

export function driftAssist(baseAssist, drift) {
  if (!(drift > 0) || !(baseAssist > 0)) return baseAssist;
  const t = clamp(drift / DRIFT.window, 0, 1);
  return baseAssist * (1 - DRIFT.gripDrop * t * t);
}

// the assist an input asks for, held to 0 … 1 (all of it, unless it says)
export const assistOf = (input) => {
  const a = input?.assist;
  return typeof a === 'number' && Number.isFinite(a) ? clamp(a, 0, 1) : 1;
};

// how much of the brake on a turn coming to rest (easeRate's `assist`): the
// assist's, unless the input says (`input.stop`, 0 … 1: the autopilot's 0,
// flying on the easing its steering was tuned on)
export const stopOf = (input, assist = assistOf(input)) => {
  const k = input?.stop;
  return typeof k === 'number' && Number.isFinite(k) ? clamp(k, 0, 1) : assist;
};

// One turn's rate eased toward what the stick asks (`to`) at `k` a second
// over `dt`, as it always was; and coming to rest (let go, eased back, or
// pushed the other way, as far as still), braked as well: never less than
// HANDLING.stop × k × assist radians a second, a second, off it. A steady
// brake rather than a quicker ease: it stops in less of a turn for the same
// hardest frame (a quarter of the turn's rate a sixtieth of a second, at the
// most, so it's never a snap).
export function easeRate(from, to, k, assist, dt) {
  const eased = from + (to - from) * (1 - Math.exp(-k * dt));
  const resting = Math.abs(to) < Math.abs(from) || to * from < 0;
  if (!resting || assist <= 0) return eased;
  const still = to * from < 0 ? 0 : to; // (pushed the other way: braked as far as still, and the ease from there)
  const braked = from > still ? Math.max(still, from - HANDLING.stop * k * assist * dt) : Math.min(still, from + HANDLING.stop * k * assist * dt);
  return Math.abs(braked - to) < Math.abs(eased - to) ? braked : eased;
}

// how quickly the slide's swung onto the nose, a second, at an assist (Infinity: at once)
export const gripOf = (assist) => (assist >= 1 ? Infinity : lerp(HANDLING.grip[0], HANDLING.grip[1], assist * assist));
// how much of its coasting it has, at an assist
export const coastOf = (assist) => lerp(HANDLING.coast[0], HANDLING.coast[1], assist);

// The slide after a step: the ship's way (the speed along the nose before,
// `f0`, and its slide, `slip`), and the nose after (`f`). Its way is split
// along the new nose and across it; what's across is the slide, and the
// assist swings it round onto the nose at its grip a second, keeping its
// speed (what the nose turned away from isn't lost, it's turned). With all
// of the assist it's all swung round at once: the speed goes round with the
// nose, as it always did. Returns the speed along the new nose; the slide is
// written into `out`.
export function slide(slip, f0, f, speed, assist, dt, out = [0, 0, 0]) {
  const s0 = slip?.[0] || 0;
  const s1 = slip?.[1] || 0;
  const s2 = slip?.[2] || 0;
  const v0 = f0[0] * speed + s0;
  const v1 = f0[1] * speed + s1;
  const v2 = f0[2] * speed + s2;
  const along = v0 * f[0] + v1 * f[1] + v2 * f[2];
  const l0 = v0 - f[0] * along;
  const l1 = v1 - f[1] * along;
  const l2 = v2 - f[2] * along;
  const across2 = l0 * l0 + l1 * l1 + l2 * l2;
  // (how much of the slide is left after the step: none with all of the assist)
  // (at once is none left, whatever the frame: Infinity × a frame of 0 is no number)
  const grip = gripOf(assist);
  const keep = grip === Infinity ? 0 : Math.exp(-grip * dt);
  out[0] = l0 * keep;
  out[1] = l1 * keep;
  out[2] = l2 * keep;
  // (a breath of a slide is none: a ship at rest has no slide left over)
  if (across2 * keep * keep < 1e-10) out[0] = out[1] = out[2] = 0;
  const left2 = out[0] * out[0] + out[1] * out[1] + out[2] * out[2];
  return (along < 0 ? -1 : 1) * Math.sqrt(along * along + across2 - left2);
}

// The slide off a solid it's touching on `n` (a unit vector out of it): what
// it had into it bounces back a little, as the ship's own speed does
export function slideOff(slip, n) {
  const into = slip[0] * n[0] + slip[1] * n[1] + slip[2] * n[2];
  if (into >= 0) return slip;
  for (let i = 0; i < 3; i++) slip[i] -= 1.3 * into * n[i];
  return slip;
}

// The longest frame one step takes (the runtime's own cap, 0.05 s): a
// longer one is flown as that many steps of it (ship.js's step), so a slow
// device's ship keeps the wall clock, up to STEP.most a frame (a tab coming
// back doesn't leap)
export const STEP = { each: 0.05, most: 0.15 };
export const stepsFor = (dt) => (dt > STEP.each ? Math.ceil(Math.min(dt, STEP.most) / STEP.each - 1e-9) : 1);
// How many times the frame's own time (`ms`, the runtime's, held to its cap)
// the ship's step is given, for the wall clock's (`wallMs`, since the frame
// before): 1 as long as the device keeps up, more where its frames run past
// the cap (under twenty a second), up to STEP.most's worth
export const catchUp = (ms, wallMs) => (ms > 0 && wallMs > ms ? Math.min(wallMs, STEP.most * 1000) / ms : 1);
// The fight round the ship (the hunters, a wing, a skirmish, the shots) on
// the ship's clock: a frame of `dt` seconds, given `k` times its time
// (catchUp's), as `n` steps of `each` seconds, at most STEP.each each and
// STEP.most in all, as the ship's own step is flown. A frame the device kept
// up with is one step of its own time (n 1, each dt, the same number), so a
// full-speed frame is as it was; a slow one is the wall clock's, in steps
// short enough for a shot to be met. `out` is written and returned.
export function fightSteps(dt, k, out = { n: 1, each: 0 }) {
  const t = Number.isFinite(dt) && dt > 0 ? dt : 0;
  const total = k > 1 && Number.isFinite(k) ? Math.min(t * k, STEP.most) : t;
  out.n = total > STEP.each ? stepsFor(total) : 1;
  out.each = out.n > 1 ? total / out.n : total;
  return out;
}

// Meeting a solid, not too fast to be a crash (ship.js's step): `f` the nose,
// `n` the way out of it (unit vectors), `v` the speed along the nose.
// - Come at it slantwise (within GLANCE.most of its face), it glances off:
//   the nose is turned along the face and a little out from it, and goes on
//   at the share of its speed that was along it, less a scrape.
// - Steeper, it bounces back off it, as it always did (what it had into it,
//   the other way and smaller), unless it came in softer than GLANCE.soft:
//   then it's pressed against it from the first.
// - Still pressed against it after that (`pressed`: the throttle held into
//   it), the face works the nose round along it, GLANCE.press radians a
//   second (`dt`), so it scrapes off it rather than sticking; dead on, there's
//   no way along it, and it stays till the pilot turns.
// Returns { to, turn, speed }: the way the nose is turned to (null: left as
// it is), as far as `turn` radians, and the speed along the nose after.
// (`quiet`: a touch closing slower than this is told as no bump at all, the
// hit law's own quiet (lib/impact.js's 15, at the ship's mass of 50);
// `soft`: one slower than this doesn't bounce, it's pressed against the face,
// so a ship nosing back into a face it bounced off settles against it rather
// than bouncing off it again and again)
export const GLANCE = { most: (50 * Math.PI) / 180, out: 0.08, scrape: 0.12, back: 1.3, press: 2.5, quiet: 0.3, soft: 1.2 };
export function glance(f, n, v, { pressed = false, dt = 0 } = {}) {
  const ahead = f[0] * n[0] + f[1] * n[1] + f[2] * n[2]; // (< 0: into it)
  if (ahead >= 0 || v <= 0) return { to: null, turn: 0, speed: v };
  const slant = Math.asin(Math.min(1, -ahead));
  const t = [f[0] - n[0] * ahead, f[1] - n[1] * ahead, f[2] - n[2] * ahead];
  const tl = Math.hypot(t[0], t[1], t[2]);
  const c = Math.cos(GLANCE.out) / Math.max(tl, 1e-9);
  const s = Math.sin(GLANCE.out);
  const along = tl < 1e-3 ? null : [t[0] * c + n[0] * s, t[1] * c + n[1] * s, t[2] * c + n[2] * s];
  if (pressed) return { to: along, turn: GLANCE.press * dt, speed: v };
  if (slant <= GLANCE.most && along) return { to: along, turn: Math.PI, speed: v * Math.cos(slant) * (1 - GLANCE.scrape) };
  // (steeper, and too soft to bounce: pressed against it from the first)
  if (-ahead * v < GLANCE.soft) return { to: along, turn: GLANCE.press * dt, speed: v };
  return { to: null, turn: 0, speed: v * (1 - GLANCE.back * ahead * ahead) };
}

// A ship (ship.js's) met on `n`, the way out of what it met (a unit vector),
// put just against it already (where it touches): `glance` applied to it,
// its nose turned and its speed and slide taken as it says. Returns { ship,
// into }: the ship after (a new one), and how fast it was closing on it
// (along its nose and its slide; 0 or less, going away from it). For what
// the step doesn't meet itself: the rocks (rockHits.js) and the big ships'
// hulls (lib/combat/keepOut.js).
export function glanceShip(s, n, { pressed = false, dt = 0 } = {}) {
  const q = fromAngles(s.heading, s.pitch || 0, s.bank || 0);
  const f = rotate(q, NOSE);
  const slip = s.slip ? [...s.slip] : [0, 0, 0];
  const v = s.speed || 0;
  const into = -(f[0] * n[0] + f[1] * n[1] + f[2] * n[2]) * v + Math.max(0, -(slip[0] * n[0] + slip[1] * n[1] + slip[2] * n[2]));
  if (into <= 0) return { ship: s, into };
  const g = glance(f, n, v, { pressed, dt });
  const out = { ...s, speed: g.speed, slip: slideOff(slip, n) };
  if (g.to) Object.assign(out, toAngles(turnToward(q, g.to, g.turn)));
  return { ship: out, into };
}

// Strafe (the flight settings' A and D set to Strafe, and so a controller's
// left stick side to side): a sideways speed the pilot asks for, along the
// ship's own right, apart from the slide (so the assist never swings it onto
// the nose). It eases toward `STRAFE.share` of the cruise (less at the boost,
// as the turns are: ship.js's turnAt) at `STRAFE.ease` a second, and let go
// it's braked back to still as a turn is (easeRate's brake, the assist's
// share). The ship reports it inside its `slip`, so whatever reads its way
// (the velocity marker, the boost's streaks) sees it. The autopilot never
// asks for it. `input.strafe`, −1 … 1 (left −, right +).
export const STRAFE = { share: 0.4, ease: 4 };
export function strafeStep(side, strafe, most, stop, dt) {
  const want = (typeof strafe === 'number' && Number.isFinite(strafe) ? Math.max(-1, Math.min(1, strafe)) : 0) * most;
  const out = easeRate(Number.isFinite(side) ? side : 0, want, STRAFE.ease, stop, dt);
  return Math.abs(out) < 1e-6 && !want ? 0 : out;
}
