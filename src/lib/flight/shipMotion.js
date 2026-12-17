// How a ship of its size can move, and the steps a drawn ship made that it
// could not. Pure: no three.js, no scene.
//
// limitsFor(metres) → { accel (m/s², along the nose), turn (rad/s, the nose
//   swung), roll (rad/s, about the nose), slip (rad, the way it goes off its
//   nose) }. A fighter of 12 m changes speed at about 9 g and swings its nose
//   two radians a second; a 150 m corvette at about 1.5 g and a sixth of a
//   radian; a 1.6 km Star Destroyer at a third of a g and a thirtieth. Both
//   fall as the length to the 0.7: bigger is heavier and slower to answer.
//
// auditTrack(samples, { metres, metre }) → { frames, worst, faults }: a
// drawn ship's frames ({ t seconds, p [x, y, z] in map units, nose and top
// unit-ish vectors, s its drawn scale, on whether it is drawn }), `metres`
// its length and `metre` a metre in map units. A fault is a frame it could
// not have flown, { i, t, why, value, limit }:
// - 'jump': its place moved further than any thrust or turn could carry it
//   (a teleport, a re-seat, a lost frame of time);
// - 'thrust': its speed changed faster than its size allows;
// - 'turn', 'roll': its nose swung, or it rolled, faster than its size allows;
// - 'slip': it went somewhere its nose does not point (a bob with the nose
//   held level, a slide);
// - 'flat': it turned on its wings' edge, its top not leaned into the turn
//   (a ship turns by pulling its nose up into the turn, banked);
// - 'blink': hidden a moment while flying, and back;
// - 'pop': its drawn size jumped in a frame (a model swapped for another).
// `worst` holds the largest of each, over the frames where it applies.

const G = 9.81;
const REF = 12; // metres: a fighter
const MARGIN = 1.5; // what a frame may go past a limit before it's a fault (finite differences, rounding)

export function limitsFor(metres) {
  const k = Math.pow(Math.max(1, metres) / REF, -0.7);
  return { accel: 9 * G * k, turn: 2 * k, roll: 6 * k, slip: 0.1 };
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.sqrt(dot(a, a));
const unit = (a) => {
  const l = len(a);
  return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0];
};
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(unit(a), unit(b)))));

export function auditTrack(samples, { metres, metre }) {
  const lim = limitsFor(metres);
  const L = metres * metre; // its length in map units
  const accel = lim.accel * metre; // map units/s²
  const faults = [];
  const worst = { speed: 0, accel: 0, turn: 0, roll: 0, slip: 0, flat: 0 };
  const fault = (i, t, why, value, limit) => faults.push({ i, t, why, value, limit });
  let vPrev = null;
  let dtPrev = 0;
  let hiddenAt = null;
  let sMax = 0;
  for (const f of samples) if (f.on) sMax = Math.max(sMax, f.s ?? 1);
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1];
    const b = samples[i];
    const dt = b.t - a.t;
    if (!(dt > 0)) continue;
    // a blink: hidden for under a second, then drawn again
    if (a.on && !b.on) hiddenAt = b.t;
    if (!a.on && b.on && hiddenAt != null) {
      if (b.t - hiddenAt < 1) fault(i, b.t, 'blink', b.t - hiddenAt, 1);
      hiddenAt = null;
    }
    if (!a.on || !b.on) {
      vPrev = null;
      continue;
    }
    // a pop: its drawn size jumped in a frame (a steady fade is no pop)
    const ds = Math.abs((b.s ?? 1) - (a.s ?? 1)) / (sMax || 1);
    if (ds > 0.08 && ds / dt > 4) fault(i, b.t, 'pop', ds, 0.08);
    const v = sub(b.p, a.p).map((x) => x / dt);
    const speed = len(v);
    worst.speed = Math.max(worst.speed, speed);
    const nose = unit(b.nose);
    const top = unit(b.top);
    const right = unit(cross(top, nose));
    // its nose and its roll, a frame on
    const turn = angle(a.nose, b.nose) / dt;
    worst.turn = Math.max(worst.turn, turn);
    if (turn > lim.turn * MARGIN) fault(i, b.t, 'turn', turn, lim.turn);
    // roll: the top's swing about the nose, less what the nose's own swing carried
    const topSeen = unit(
      sub(
        a.top,
        nose.map((x) => x * dot(a.top, nose)),
      ),
    );
    const roll = Math.abs(Math.atan2(dot(cross(topSeen, top), nose), dot(topSeen, top))) / dt;
    worst.roll = Math.max(worst.roll, roll);
    if (roll > lim.roll * MARGIN) fault(i, b.t, 'roll', roll, lim.roll);
    // slip: going where it doesn't point (only once it's going: a ship at rest points anywhere)
    if (speed > 0.2 * L) {
      const slip = angle(v, nose);
      worst.slip = Math.max(worst.slip, slip);
      if (slip > lim.slip) fault(i, b.t, 'slip', slip, lim.slip);
    }
    if (vPrev) {
      const acc = sub(v, vPrev).map((x) => x / ((dt + dtPrev) / 2)); // (each velocity is its frame's middle's: a long frame beside a short one is no jolt)
      const along = dot(acc, nose);
      const up = dot(acc, top);
      const side = dot(acc, right);
      const total = len(acc);
      worst.accel = Math.max(worst.accel, Math.abs(along) / metre);
      // no thrust and no turn its size has could carry it there in a frame
      if (total > 6 * (accel + speed * lim.turn)) fault(i, b.t, 'jump', total / metre, (accel + speed * lim.turn) / metre);
      else {
        if (Math.abs(along) > accel * MARGIN) fault(i, b.t, 'thrust', Math.abs(along) / metre, lim.accel);
        // flat: a real turn's pull is on its top, not out of its side
        const across = Math.hypot(up, side);
        if (across > 0.25 * accel) {
          const flat = Math.abs(side) / across;
          worst.flat = Math.max(worst.flat, flat);
          if (flat > 0.5) fault(i, b.t, 'flat', flat, 0.5);
        }
      }
    }
    vPrev = v;
    dtPrev = dt;
  }
  return { frames: samples.length, worst, faults };
}
