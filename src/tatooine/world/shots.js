// The Houdini shot cameras, for ?shot=<name>: web-port's export
// (cameras/<version>/cameras.json through the port's manifest), every camera
// by its own name, and the four the site's light is judged on by theirs
// (aerial, canyon, street, orbit). Until the port answers, the four stand in
// from the numbers below (cameras v003). Pure but for loadShots.

/** The four judged shots: their names in the export. */
export const ALIASES = Object.freeze({ aerial: 'far', canyon: 'canyon_walk', street: 'mos_eisley_street', orbit: 'aerial_heartland' })

/** cameras v003's four, as the export gives them (stage frame: x east, y up, z = -north). */
export const STUBS = Object.freeze({
  far: { position: [3800, 2086.562, -300], forward: [0.530048, -0.58021, -0.618389], up: [0.377596, 0.814467, -0.440529], vfovDeg: 32.2688, near: 0.1, far: 200000, light: 'morning' },
  canyon_walk: { position: [5380, 107.614, -1560], forward: [0.293934, 0.032088, -0.955287], up: [-0.009437, 0.999485, 0.030669], vfovDeg: 39.7607, near: 0.1, far: 200000, light: 'morning' },
  mos_eisley_street: { position: [-1366.8, 62.979, -2332], forward: [0.082448, 0.026463, -0.996244], up: [-0.002183, 0.99965, 0.026373], vfovDeg: 39.7607, near: 0.1, far: 200000, light: 'morning' },
  aerial_heartland: { position: [-14000, 38000, 48000], forward: [0, -0.519513, -0.854462], up: [0, 0.854462, -0.519513], vfovDeg: 32.2688, near: 0.1, far: 200000, light: 'morning' },
})

/** A shot's camera from a list (an export's `cameras`, or STUBS), by its name or an alias; null if none. */
export function shotCamera(name, cameras = STUBS) {
  if (!name) return null
  return cameras[name] ?? cameras[ALIASES[name]] ?? null
}

/** The view's yaw and pitch (degrees, view.js's: yaw 0 looks north, -z) of a camera's forward. */
export function yawPitch(forward) {
  const [x, y, z] = forward
  return { yaw: (Math.atan2(x, -z) * 180) / Math.PI, pitch: (Math.asin(Math.max(-1, Math.min(1, y))) * 180) / Math.PI }
}

/** The export's cameras from the port, or STUBS when it does not answer. */
export async function loadShots(base) {
  try {
    const manifest = await fetch(`${base}/manifest.json`).then((r) => r.json())
    const path = manifest.parts?.cameras?.path
    const list = await fetch(`${base}/${path}/cameras.json`).then((r) => r.json())
    return { cameras: list.cameras, from: path }
  } catch {
    return { cameras: STUBS, from: 'stubs' }
  }
}
