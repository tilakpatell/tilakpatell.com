// Shared wind-vorticle ring buffer for Tatooine's live desert atmosphere.
// Speeder wakes, dust devils, and haboob outflow gusts write active vorticles
// here each frame; scrub, cloth, and saltation ribbons can query
// `sampleWindAndVorticles(x, y, z, baseWind, out)` to couple seamlessly with
// transient desert eddies without allocating per-frame objects. Pure; no three.js.

export const MAX_VORTICLES = 24

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))

/**
 * Create a fixed-size ring buffer of live 3D wind vorticles.
 */
export function createWindVorticles(maxCount = MAX_VORTICLES) {
  const slots = Array.from({ length: maxCount }, () => ({
    active: false,
    kind: 'wake',
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    radius: 4,
    height: 8,
    spin: 0,
    strength: 0,
    age: 0,
    ttl: 1,
  }))
  let cursor = 0
  let activeCount = 0

  /** Push a transient vorticle (e.g., speeder wake vortex or dust burst). */
  function push({
    kind = 'wake',
    x = 0,
    y = 0,
    z = 0,
    vx = 0,
    vy = 0,
    vz = 0,
    radius = 5,
    height = 6,
    spin = 1,
    strength = 1,
    ttl = 1.6,
  } = {}) {
    const s = slots[cursor]
    cursor = (cursor + 1) % maxCount
    s.active = true
    s.kind = kind
    s.x = x
    s.y = y
    s.z = z
    s.vx = vx
    s.vy = vy
    s.vz = vz
    s.radius = Math.max(0.5, radius)
    s.height = Math.max(1, height)
    s.spin = spin
    s.strength = strength
    s.age = 0
    s.ttl = Math.max(0.1, ttl)
    return s
  }

  /** Sync live dust devils and haboob front into the vorticle field each frame. */
  const persistent = []
  function syncAtmosphere({ devils = [], groundHeight = () => 0, haboob = null, frontS = 0, storm = 0 } = {}) {
    persistent.length = 0
    for (let i = 0; i < Math.min(devils.length, 10); i++) {
      const d = devils[i]
      if (!d || d.strength <= 0.01) continue
      persistent.push({
        kind: 'devil',
        x: d.x,
        y: groundHeight(d.x, d.z),
        z: d.z,
        vx: 0,
        vy: 3.5 * d.strength,
        vz: 0,
        radius: d.radius * 2.8,
        height: d.height,
        spin: d.spin * 11 * d.strength,
        strength: d.strength,
      })
    }
    if (haboob && storm > 0.02) {
      persistent.push({
        kind: 'haboob',
        x: haboob.dir[0] * frontS,
        y: 0,
        z: haboob.dir[1] * frontS,
        vx: haboob.dir[0] * haboob.speed * storm,
        vy: 1.8 * storm,
        vz: haboob.dir[1] * haboob.speed * storm,
        radius: 650,
        height: haboob.height,
        spin: 0,
        strength: storm,
      })
    }
  }

  /** Advance transient vorticles and prune expired entries. */
  function step(dt) {
    const h = clamp(dt || 0, 0, 0.1)
    let count = persistent.length
    for (let i = 0; i < maxCount; i++) {
      const s = slots[i]
      if (!s.active) continue
      s.age += h
      if (s.age >= s.ttl) {
        s.active = false
        continue
      }
      s.x += s.vx * h
      s.y += s.vy * h
      s.z += s.vz * h
      s.radius += 1.4 * h
      count++
    }
    activeCount = count
    return count
  }

  /**
   * Sample combined local wind + nearby vorticle swirl/slipstream at (x, y, z).
   * Writes `[vx, vy, vz]` into `out` and returns `out`.
   */
  function sampleWindAndVorticles(x, y, z, baseWind = [0, 0, 0], out = [0, 0, 0]) {
    let wx = baseWind[0] ?? 0
    let wy = baseWind[1] ?? 0
    let wz = baseWind[2] ?? 0

    const apply = (v, fade) => {
      const dx = x - v.x
      const dz = z - v.z
      const dy = y - v.y
      if (dy < -4 || dy > v.height) return
      const r2 = dx * dx + dz * dz
      const R = v.radius
      if (r2 >= R * R) return
      const r = Math.sqrt(r2) + 1e-4
      const w = (1 - r / R) * (1 - r / R) * v.strength * fade
      // Tangential swirl (-dz/r, dx/r) + translational wake + mild updraft
      const tx = -dz / r
      const tz = dx / r
      wx += (tx * v.spin + v.vx) * w
      wy += (v.vy + Math.abs(v.spin) * 0.25) * w
      wz += (tz * v.spin + v.vz) * w
    }

    for (let i = 0; i < persistent.length; i++) apply(persistent[i], 1)
    for (let i = 0; i < maxCount; i++) {
      const s = slots[i]
      if (!s.active) continue
      apply(s, 1 - s.age / s.ttl)
    }

    out[0] = wx
    out[1] = wy
    out[2] = wz
    return out
  }

  return {
    get count() {
      return activeCount
    },
    push,
    syncAtmosphere,
    step,
    sampleWindAndVorticles,
  }
}
