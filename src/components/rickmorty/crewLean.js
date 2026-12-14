// A damped response about the seat, independent of the clip and the camera.
// The extra angle stays inside the headroom left by the dome fit.
export function crewLean(prev, dt, { turn = 0, boost = 0, throttle = 0, dive = 0, climb = 0 }) {
  const limited = (x) => Math.max(-1, Math.min(x, 1));
  const approach = (x, target, speed) => target + (x - target) * Math.exp(-speed * dt);
  return {
    roll: approach(prev?.roll ?? 0, -.072 * limited(turn), 7),
    pitch: approach(prev?.pitch ?? 0, .058 * limited(dive - .62 * boost - .4 * throttle - .6 * climb), 5),
  };
}
