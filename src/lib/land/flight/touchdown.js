// Setting a ship down on a planet's flat ground, and lifting it off again.
//
// The flight lands where the ground lets it: low and slow (canLand), over
// the nearest flat dry point the field has within LAND.reach (flatSpot). The
// landing is a path on a clock, never physics: a glide to over the spot,
// eased, its nose turned to it and its height kept LAND.hover over whatever
// ground is under it on the way, so a ridge between is flown over; then a
// settle straight down to LAND.rest over the ground. Lifting off is the
// reverse: straight up, level, then a climb away, the nose easing up and the
// speed coming back. leaving says when a ship has climbed out of the air.
//
// Each path's at(t) is a pure function of the time since it began, so the
// flight runs it on the wall clock, whatever the frame rate. Heights are the
// flight's metres; a ship is the flight's ({ x, y, z, pitch, yaw, roll,
// speed }), its nose (−sin yaw, −cos yaw) on the ground's plane. `groundAt`
// is the ground drawn (the finest leaf in under a point, else the field):
// NaN where none is in, which never lands a ship nor reads as out of the air.
//
// Pure: runs in Node and in a worker. (The ship's own rules are the flight's
// components', so the slowest it flies is handed to liftPath.)
//
//   LAND → { alt, speed, reach, step, foot, slope, dry, hover, glide, settle, rest }: metres,
//     metres a second, a rise over a run, seconds
//   LIFT → { up, rise, climb }: metres, seconds
//   LEAVE → { alt }: metres over the ground
//   canLand(ship, groundAt) → whether the ship is low and slow enough over ground that's in
//   flatSpot(field, [x, z], { water }) → { x, z, h } | null: the nearest flat dry point on a
//     grid LAND.step apart within LAND.reach (ties by angle from +x, toward +z)
//   landPath(ship, spot, groundAt) → { T, at(t) → ship }: the glide and the settle
//   liftPath(ship, groundAt, speedMin) → { T, at(t) → ship }: the rise and the climb
//   leaving(ship, groundAt) → whether the ship is LEAVE.alt or more over the ground
//   flatUnder(groundAt, [x, z], { water, slope }) → whether the ground drawn there is dry and as
//     flat as `slope` (LAND.foot either way; LAND.slope unless said): where a pilot may let down
//     by hand, whose eye is let a steeper slope (TOUCH_SLOPE) than L's search
//   touchPath(ship, groundAt) → { T, at(t) → ship }: a ship let down by hand, settled onto the
//     ground under it in TOUCH seconds, level, stopped
//   risePath(ship, groundAt) → { T, at(t) → ship }: straight up LIFT.up off the ground and held
//     there, stopped, for a pilot who'd rather hover than climb away
//   climbOn(ship, dt, speedMin) → ship: a ship that has left, dt seconds further up its climb: the
//     nose brought up to the climb's pitch (CLIMB_TURN rad/s, never past it), the wings levelled,
//     the speed brought up to the climb's (CLIMB_PUSH of it a second, a faster ship kept as it
//     is), and moved along its nose. It goes on for as long as it is asked: the way out to orbit
//     is flown while the map is made behind it (expanse/flight/ascent.js), never held still

export const LAND = { alt: 450, speed: 160, reach: 700, step: 25, foot: 9, slope: 0.12, dry: 2, hover: 30, glide: 3.5, settle: 2, rest: 2.5 };
export const LIFT = { up: 60, rise: 2, climb: 5 };
export const LEAVE = { alt: 4000 };
export const TOUCH = 0.8; // s: a hand landing's last settle
export const TOUCH_SLOPE = 0.2; // the steepest a hand landing sets down on (the parked ship's rest covers it)

const CLIMB_PITCH = 0.9; // rad: the nose at the climb's end
const CLIMB_SPEED = 3; // times the slowest the ship flies, at the climb's end
const TURN = 0.5; // of the glide: the nose is on the spot by then
const CLIMB_TURN = 0.6; // rad/s: how fast a ship that has left brings its nose up to the climb's pitch
const CLIMB_PUSH = 0.5; // of the climb's speed, gained a second, by a ship that has left slower than it
const STEPS = 48; // the climb's path summed in this many steps (Simpson's), whatever its length

const finite = (v) => typeof v === 'number' && Number.isFinite(v);
const ease = (k) => {
  const c = Math.min(1, Math.max(0, k));
  return c * c * (3 - 2 * c);
};
const lerp = (a, b, k) => a + (b - a) * k;
// the turn from a to b the short way round, in −π…π
const turnTo = (a, b) => {
  const d = (b - a) % (2 * Math.PI);
  return d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d;
};

export function canLand(ship, groundAt) {
  const g = groundAt(ship.x, ship.z);
  return finite(g) && ship.y - g <= LAND.alt && ship.speed <= LAND.speed;
}

export function leaving(ship, groundAt) {
  const g = groundAt(ship.x, ship.z);
  return finite(g) && ship.y - g >= LEAVE.alt;
}

// the grid's offsets within reach, nearest first, ties by angle from +x toward +z
const OFFSETS = (() => {
  const n = Math.floor(LAND.reach / LAND.step);
  const out = [];
  for (let i = -n; i <= n; i++) {
    for (let j = -n; j <= n; j++) {
      const d2 = i * i + j * j;
      if (d2 * LAND.step * LAND.step <= LAND.reach * LAND.reach) out.push({ i, j, d2, a: (Math.atan2(j, i) + 2 * Math.PI) % (2 * Math.PI) });
    }
  }
  return out.sort((p, q) => p.d2 - q.d2 || p.a - q.a).map(({ i, j }) => [i * LAND.step, j * LAND.step]);
})();

export function flatSpot(field, [x, z], { water = null } = {}) {
  const dry = (water?.level ?? -Infinity) + LAND.dry;
  const f = LAND.foot;
  for (const [dx, dz] of OFFSETS) {
    const px = x + dx;
    const pz = z + dz;
    const h = field.heightAt(px, pz);
    if (!finite(h) || h < dry) continue;
    const sx = Math.abs(field.heightAt(px + f, pz) - field.heightAt(px - f, pz));
    const sz = Math.abs(field.heightAt(px, pz + f) - field.heightAt(px, pz - f));
    // (a NaN either way fails the test, so ground that isn't in never passes)
    if (Math.max(sx, sz) / (2 * f) <= LAND.slope) return { x: px, z: pz, h };
  }
  return null;
}

export function landPath(ship, spot, groundAt) {
  const T = LAND.glide + LAND.settle;
  // the ship comes to rest over the ground drawn under the spot, or over the field's until that's
  // in: read as the path runs, so a finer leaf that comes in on the way down is the one it rests on
  const floorAt = () => {
    const under = groundAt(spot.x, spot.z);
    return finite(under) ? under : spot.h;
  };
  const dx = spot.x - ship.x;
  const dz = spot.z - ship.z;
  const yaw = Math.hypot(dx, dz) > 1e-6 ? ship.yaw + turnTo(ship.yaw, Math.atan2(-dx, -dz)) : ship.yaw;
  // the clearance kept over the ground on the way: from what the ship has at the start (so a
  // ship that was low doesn't jump) to LAND.hover over the spot
  const g0 = groundAt(ship.x, ship.z);
  const c0 = finite(g0) ? Math.min(LAND.hover, Math.max(LAND.rest, ship.y - g0)) : LAND.hover;
  const at = (t) => {
    if (t >= LAND.glide) {
      const k = ease((t - LAND.glide) / LAND.settle);
      const floor = floorAt();
      return { ...ship, x: spot.x, y: lerp(floor + LAND.hover, floor + LAND.rest, k), z: spot.z, pitch: 0, yaw, roll: 0, speed: 0 };
    }
    const k = ease(t / LAND.glide);
    const x = lerp(ship.x, spot.x, k);
    const z = lerp(ship.z, spot.z, k);
    const g = groundAt(x, z);
    const line = lerp(ship.y, floorAt() + LAND.hover, k);
    const y = finite(g) ? Math.max(line, g + lerp(c0, LAND.hover, k)) : line;
    return { ...ship, x, y, z, pitch: ship.pitch * (1 - k), yaw: lerp(ship.yaw, yaw, ease(t / (LAND.glide * TURN))), roll: ship.roll * (1 - k), speed: ship.speed * (1 - k) };
  };
  return { T, at: (t) => at(Math.max(0, Math.min(T, t))) };
}

export function liftPath(ship, groundAt, speedMin) {
  const T = LIFT.rise + LIFT.climb;
  const top = ship.y + LIFT.up;
  const sin = Math.sin(ship.yaw);
  const cos = Math.cos(ship.yaw);
  const pitchAt = (s) => CLIMB_PITCH * ease(s / LIFT.climb);
  const speedAt = (s) => speedMin * CLIMB_SPEED * ease(s / LIFT.climb);
  // how far the climb has gone, along and up, s seconds in (Simpson's rule over STEPS)
  const gone = (s) => {
    let along = 0;
    let up = 0;
    for (let i = 0; i <= STEPS; i++) {
      const u = (s * i) / STEPS;
      const w = i === 0 || i === STEPS ? 1 : i % 2 ? 4 : 2;
      const v = speedAt(u);
      along += w * v * Math.cos(pitchAt(u));
      up += w * v * Math.sin(pitchAt(u));
    }
    return [(along * s) / (3 * STEPS), (up * s) / (3 * STEPS)];
  };
  const at = (t) => {
    if (t <= LIFT.rise) return { ...ship, y: lerp(ship.y, top, ease(t / LIFT.rise)), pitch: 0, roll: 0, speed: 0 };
    const s = t - LIFT.rise;
    const [along, up] = gone(s);
    const x = ship.x - sin * along;
    const z = ship.z - cos * along;
    const g = groundAt(x, z);
    // (over a hill ahead, kept LAND.hover over it, as the glide is)
    const y = finite(g) ? Math.max(top + up, g + LAND.hover) : top + up;
    return { ...ship, x, y, z, pitch: pitchAt(s), roll: 0, speed: speedAt(s) };
  };
  return { T, at: (t) => at(Math.max(0, Math.min(T, t))) };
}

export function flatUnder(groundAt, [x, z], { water = null, slope = LAND.slope } = {}) {
  const h = groundAt(x, z);
  if (!finite(h) || h < (water?.level ?? -Infinity) + LAND.dry) return false;
  const f = LAND.foot;
  const sx = Math.abs(groundAt(x + f, z) - groundAt(x - f, z));
  const sz = Math.abs(groundAt(x, z + f) - groundAt(x, z - f));
  // (a NaN either way fails, as flatSpot's does)
  return Math.max(sx, sz) / (2 * f) <= slope;
}

export function touchPath(ship, groundAt) {
  const floor = () => {
    const g = groundAt(ship.x, ship.z);
    return finite(g) ? g : ship.y - LAND.rest;
  };
  const at = (t) => {
    const k = ease(t / TOUCH);
    return { ...ship, y: lerp(ship.y, floor() + LAND.rest, k), pitch: ship.pitch * (1 - k), roll: ship.roll * (1 - k), speed: 0, vy: 0 };
  };
  return { T: TOUCH, at: (t) => at(Math.max(0, Math.min(TOUCH, t))) };
}

export function risePath(ship, groundAt) {
  const up = liftPath(ship, groundAt, 0);
  return { T: LIFT.rise, at: (t) => ({ ...up.at(Math.max(0, Math.min(LIFT.rise, t))), vy: 0 }) };
}

export function climbOn(ship, dt, speedMin) {
  const step = Math.max(0, finite(dt) ? dt : 0);
  const top = speedMin * CLIMB_SPEED;
  const was = finite(ship.pitch) ? ship.pitch : 0;
  const pitch = was < CLIMB_PITCH ? Math.min(CLIMB_PITCH, was + CLIMB_TURN * step) : was;
  const had = finite(ship.speed) ? ship.speed : 0;
  const speed = had < top ? Math.min(top, had + top * CLIMB_PUSH * step) : had;
  const along = speed * Math.cos(pitch) * step;
  const roll = (finite(ship.roll) ? ship.roll : 0) * Math.max(0, 1 - 2 * step);
  return { ...ship, x: ship.x - Math.sin(ship.yaw) * along, y: ship.y + speed * Math.sin(pitch) * step, z: ship.z - Math.cos(ship.yaw) * along, pitch, roll, speed, vy: 0 };
}
