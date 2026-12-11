// The flight's keys, pure: the ship's (KEYS, AXES, and inputOf, which reads
// the runtime's snapshot into its four axes) and the shared world's
// (SHARED_KEYS: build, take down, fire). module.js and shared.js hand them
// out as they always have; they live here, importing nothing, so the
// landing's rules (./landing.js) read them without three.js or the durable
// world, and without a cycle through module.js.
//
//   KEYS, AXES: the runtime's input tables for the ship
//   SHARED_KEYS: what the shared world adds to them
//   inputOf(snap) → { pitch, roll, yaw, throttle }, each −1…1, the touch stick added in

export const KEYS = {
  noseDown: ['KeyW', 'ArrowUp'],
  noseUp: ['KeyS', 'ArrowDown'],
  rollLeft: ['KeyA'],
  rollRight: ['KeyD'],
  yawLeft: ['KeyQ', 'ArrowLeft'],
  yawRight: ['KeyE', 'ArrowRight'],
  faster: ['ShiftLeft', 'ShiftRight', 'KeyR'],
  // (Ctrl alone: the input drops a key held with Ctrl, so F is the one that works)
  slower: ['KeyF', 'ControlLeft', 'ControlRight'],
};
// (pitch −1 is the nose down, yaw +1 a turn to the left: flightRules.js's)
export const AXES = { pitch: ['noseDown', 'noseUp'], roll: ['rollLeft', 'rollRight'], yaw: ['yawRight', 'yawLeft'], throttle: ['slower', 'faster'] };

export const SHARED_KEYS = { build: ['KeyB'], unbuild: ['KeyX'], fire: ['Space'] };

// the input snapshot as the ship's four axes, the touch stick added in
export function inputOf(snap) {
  const stick = snap?.stick ?? { x: 0, y: 0 };
  const pad = snap?.pad;
  const clamp = (v) => Math.max(-1, Math.min(1, v));
  return {
    pitch: clamp((snap?.axis?.('pitch') ?? 0) + stick.y + (pad?.ly ?? 0)),
    roll: clamp((snap?.axis?.('roll') ?? 0) + stick.x + (pad?.lx ?? 0)),
    yaw: clamp((snap?.axis?.('yaw') ?? 0) - (pad?.rx ?? 0)),
    throttle: clamp((snap?.axis?.('throttle') ?? 0) + (pad?.rtv ?? 0) - (pad?.ltv ?? 0)),
  };
}
