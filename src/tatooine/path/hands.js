// The hands on Tatooine's path, by the foot's rows (#3001 7801113866): the
// keys, the mouse and a standard controller, read into what the character's
// intent.js takes. W A S D and the left stick move against the camera; a full
// push runs, Shift or L3 (a toggle, let go when the stick rests) sprints, Alt
// held walks (half a push: the rows have no walk, and a proof must walk by
// keys); Space or A jumps; Z or LT aims; F or RT fires; E or X acts; the
// mouse, the arrows and the right stick look. Pure: the page's keys, mouse
// and pad are handed in.
//
//   handsOf(prev, { keys, mouse: [dx, dy] px, pad, dt }) → { hands, latch, l3 }

export const PAD = Object.freeze({ burst: 0, power: 1, act: 2, cycle: 3, prev: 4, next: 5, aim: 6, fire: 7, run: 10 })
const DEAD = 0.15
const MOUSE = 0.0025 // rad a pixel
const ARROWS = 2.2 // rad/s
const STICK = 3 // rad/s at full tilt

/** The hands at rest. */
export function newHands() {
  return { hands: null, latch: false, l3: false }
}

// a stick's two axes past the dead zone, rescaled so the edge of the zone is nought
function stick(x, y) {
  const r = Math.hypot(x, y)
  if (r <= DEAD) return [0, 0]
  const k = Math.min(1, (r - DEAD) / (1 - DEAD)) / r
  return [x * k, y * k]
}

const held = (pad, i) => Boolean(pad?.buttons?.[i]?.pressed)

/** The hands from this frame's keys, mouse and pad, and the last frame's (`prev`). */
export function handsOf(prev, { keys, mouse = [0, 0], pad = null, dt = 0 }) {
  const k = (c) => keys.has(c)
  let mx = (k('KeyD') ? 1 : 0) - (k('KeyA') ? 1 : 0), my = (k('KeyW') ? 1 : 0) - (k('KeyS') ? 1 : 0)
  const kl = Math.hypot(mx, my)
  if (kl > 0) {
    const s = (k('AltLeft') || k('AltRight') ? 0.5 : 1) / kl
    mx *= s
    my *= s
  }
  const [lx, ly] = pad ? stick(pad.axes[0] ?? 0, pad.axes[1] ?? 0) : [0, 0]
  const [rx, ry] = pad ? stick(pad.axes[2] ?? 0, pad.axes[3] ?? 0) : [0, 0]
  // the stick wins over the keys when it is pushed further
  const move = Math.hypot(lx, ly) > Math.hypot(mx, my) ? [lx, -ly] : [mx, my]
  // L3: pressed once, a sprint held till the stick rests
  const l3 = held(pad, PAD.run)
  const resting = Math.hypot(lx, ly) === 0
  const latch = (prev.latch && !resting) || (l3 && !prev.l3)
  const look = [
    mouse[0] * MOUSE + ((k('ArrowRight') ? 1 : 0) - (k('ArrowLeft') ? 1 : 0)) * ARROWS * dt + rx * STICK * dt,
    -mouse[1] * MOUSE + ((k('ArrowUp') ? 1 : 0) - (k('ArrowDown') ? 1 : 0)) * ARROWS * dt - ry * STICK * dt,
  ]
  const hands = {
    move,
    look,
    run: k('ShiftLeft') || k('ShiftRight') || latch,
    burst: k('Space') || held(pad, PAD.burst),
    aim: k('KeyZ') || held(pad, PAD.aim),
    fire: k('KeyF') || held(pad, PAD.fire),
    act: k('KeyE') || k('Enter') || held(pad, PAD.act),
    power: k('KeyG') || held(pad, PAD.power),
    second: k('KeyX'),
    cycle: k('KeyR') || held(pad, PAD.cycle),
    swap: k('KeyV'),
    target: (k('KeyT') || held(pad, PAD.next) ? 1 : 0) - (k('KeyQ') || held(pad, PAD.prev) ? 1 : 0),
  }
  return { hands, latch, l3 }
}
