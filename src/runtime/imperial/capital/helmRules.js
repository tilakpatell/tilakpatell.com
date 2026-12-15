// The helm's hands: what the keys and the stick ask of the ship, as lib/capital/orders.js's `course`
// order, and what its console reads. Pure.
//
//   THROTTLE_RATE: how fast the throttle lever moves while held, a share a second
//   courseFrom(course, input, dt) → { yaw, pitch, throttle }
//     input: { yaw, pitch } −1 … 1 (the wheel held over), throttle −1 | 0 | 1 (the lever pushed or pulled).
//     The wheel springs back when let go; the lever stays where it is left.
//   sameCourse(a, b) → bool
//   helmRows(ship, pose) → the console's rows: heading, speed, turn, throttle

export const THROTTLE_RATE = 0.4;

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const round = (x) => Math.round(x * 100) / 100;

export function courseFrom(course, input = {}, dt = 0) {
  return {
    yaw: round(clamp(input.yaw ?? 0, -1, 1)),
    pitch: round(clamp(input.pitch ?? 0, -1, 1)),
    throttle: round(clamp((course?.throttle ?? 0) + Math.sign(input.throttle ?? 0) * THROTTLE_RATE * Math.max(0, dt), 0, 1)),
  };
}

export const sameCourse = (a, b) => a.yaw === b.yaw && a.pitch === b.pitch && a.throttle === b.throttle;

const deg = (r) => (r * 180) / Math.PI;
const three = (n) => String(Math.round(n)).padStart(3, '0');

export function helmRows(ship, pose) {
  const heading = ((deg(pose.yaw) % 360) + 360) % 360;
  const { speed, yawRate } = ship.motion;
  return [
    { label: 'Heading', value: `${three(Math.round(heading) % 360)}°` },
    { label: 'Speed', value: `${Math.round(speed)} m/s`, bar: speed / ship.helm.speedMax },
    { label: 'Turn', value: `${deg(yawRate) >= 0 ? '+' : '−'}${Math.abs(deg(yawRate)).toFixed(1)}°/s`, bar: Math.abs(yawRate) / ship.helm.turnMax },
    { label: 'Throttle', value: `${Math.round(ship.course.throttle * 100)}%`, bar: ship.course.throttle },
  ];
}
