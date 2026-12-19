// The hands, as intent: what a visitor means, as plain data. The character
// reads no key; each ground maps its own hands (keys, a controller, a
// tablet's thumbs) to this, by the foot's rows (#3001, 7801113866).
//
//   move    [x, y]   the left stick or W A S D: x right, y forward, inside the unit circle
//   look    [dx, dy] the mouse, the arrows or the right stick this frame: dx right, dy up
//   run     held: the run (a sprint, the keys running by default)
//   burst   pressed: a jump; a dodge with a weapon raised or a foe locked
//   fire, aim, act, power, second, cycle, swap   held or pressed, as their rows say
//   target  -1 the last target, +1 the next, 0 none this frame
//
// Pure: no three.js, no DOM, no clock.

export const INTENT_KEYS = Object.freeze(['move', 'look', 'run', 'burst', 'fire', 'aim', 'act', 'power', 'second', 'cycle', 'target', 'swap'])

const PRESSES = ['run', 'burst', 'fire', 'aim', 'act', 'power', 'second', 'cycle', 'swap']

export const NO_INTENT = Object.freeze({
  move: Object.freeze([0, 0]),
  look: Object.freeze([0, 0]),
  run: false,
  burst: false,
  fire: false,
  aim: false,
  act: false,
  power: false,
  second: false,
  cycle: false,
  target: 0,
  swap: false,
})

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
const pair = (p) => (Array.isArray(p) ? [num(p[0]), num(p[1])] : [0, 0])

/** Intent from what a ground hands over: filled, clamped and checked. A new object. */
export function intentOf(hands = {}) {
  const move = pair(hands.move)
  const m = Math.hypot(move[0], move[1])
  if (m > 1) {
    move[0] /= m
    move[1] /= m
  }
  const out = { move, look: pair(hands.look) }
  for (const k of PRESSES) out[k] = Boolean(hands[k])
  const t = num(hands.target)
  out.target = t > 0 ? 1 : t < 0 ? -1 : 0
  // the face's order, so every ground's intent reads alike
  return Object.fromEntries(INTENT_KEYS.map((k) => [k, out[k]]))
}

/** What is wrong with `intent` as the face, a line each; empty when it is intent. */
export function checkIntent(intent) {
  if (!intent || typeof intent !== 'object') return ['intent: an object']
  const wrong = []
  for (const k of ['move', 'look']) {
    const p = intent[k]
    if (!Array.isArray(p) || p.length !== 2 || !p.every((v) => typeof v === 'number' && Number.isFinite(v))) wrong.push(`${k}: two numbers`)
  }
  if (Array.isArray(intent.move) && Math.hypot(intent.move[0], intent.move[1]) > 1 + 1e-9) wrong.push('move: inside the unit circle')
  for (const k of PRESSES) if (typeof intent[k] !== 'boolean') wrong.push(`${k}: true or false`)
  if (![-1, 0, 1].includes(intent.target)) wrong.push('target: -1, 0 or 1')
  for (const k of Object.keys(intent)) if (!INTENT_KEYS.includes(k)) wrong.push(`${k}: not a hand`)
  return wrong
}
