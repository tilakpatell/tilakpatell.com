// Where the camera starts and how it flies: read from the address, so a
// proof can name a viewpoint and a moment (?x=&z=&eye=&yaw=&pitch=&q=&pin=&t=), and moved by the
// keys and a drag. Pure: the world applies it to its camera.

export const QUALITIES = Object.freeze(['ultra', 'high', 'mid', 'low'])
// The light lane's proof moments (sky/state.js's proofPin): a clear day at these hours.
export const PINS = Object.freeze(['noon', 'low', 'sunset', 'night'])

// The viewpoints every slice's pictures are taken from (#3001, the land's design).
export const VIEWS = Object.freeze({
  crest: Object.freeze({ x: 6400, z: 300, eye: 2, yaw: -90, pitch: -6 }),
  near: Object.freeze({ x: 0, z: 0, eye: 100, yaw: 0, pitch: -12 }),
  km: Object.freeze({ x: 0, z: 0, eye: 1000, yaw: 30, pitch: -18 }),
  orbit: Object.freeze({ x: 0, z: 0, eye: 30000, yaw: 0, pitch: -89 }),
  pan: Object.freeze({ x: -200, z: 0, eye: 1.7, yaw: 90, pitch: 1 }),
})

const num = (v, fallback, lo = -Infinity, hi = Infinity) => {
  const n = Number(v)
  return v !== null && v !== '' && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback
}

/** The starting view from a URLSearchParams: a named view, then any number overriding it. */
export function viewFrom(params) {
  const base = VIEWS[params.get('view')] ?? VIEWS.pan
  const q = params.get('q')
  return {
    x: num(params.get('x'), base.x, -40000, 40000),
    z: num(params.get('z'), base.z, -40000, 40000),
    eye: num(params.get('eye'), base.eye, 0.3, 200000),
    yaw: num(params.get('yaw'), base.yaw),
    pitch: num(params.get('pitch'), base.pitch, -89.9, 89.9),
    quality: QUALITIES.includes(q) ? q : 'high',
    pin: PINS.includes(params.get('pin')) ? params.get('pin') : null,
    // a proof's instant, seconds since the epoch, so every run shoots the same day
    t: num(params.get('t'), null, 0, 1e11),
  }
}

/** The direction the camera looks, from yaw and pitch in degrees: yaw 0 looks north (-z). */
export function lookDirection(yaw, pitch) {
  const y = (yaw * Math.PI) / 180, p = (pitch * Math.PI) / 180
  return [Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p)]
}

/**
 * One step of flight: `keys` a Set of KeyboardEvent codes held, dt in
 * seconds; speed grows with height above the ground, so a crest and an orbit
 * both fly well. Returns the new [x, z, eye].
 */
export function fly(state, keys, dt) {
  const speed = Math.max(4, state.eye * 0.8) * (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 4 : 1)
  const y = (state.yaw * Math.PI) / 180
  const fx = Math.sin(y), fz = -Math.cos(y)
  let ahead = 0, side = 0, up = 0
  if (keys.has('KeyW') || keys.has('ArrowUp')) ahead += 1
  if (keys.has('KeyS') || keys.has('ArrowDown')) ahead -= 1
  if (keys.has('KeyD') || keys.has('ArrowRight')) side += 1
  if (keys.has('KeyA') || keys.has('ArrowLeft')) side -= 1
  if (keys.has('KeyE') || keys.has('Space')) up += 1
  if (keys.has('KeyQ') || keys.has('ControlLeft')) up -= 1
  const s = speed * dt
  return [state.x + (fx * ahead - fz * side) * s, state.z + (fz * ahead + fx * side) * s, Math.max(0.3, state.eye * (1 + up * dt))]
}
