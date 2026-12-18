// The solids a ground hands the character, seen from above (x, z): a circle
// (a pillar, a person), a box turned by its yaw (a crate, a hull's foot) and
// a wall as a segment. What is near and what a ray meets. Pure: no three.js.
//
//   { kind: 'circle', x, z, r }
//   { kind: 'box', x, z, hx, hz, yaw }     half sizes; yaw turns it as a body is turned
//   { kind: 'wall', ax, az, bx, bz }
//
// Each may carry `bottom` and `top` (m): what is under a body's step or over
// its head is not met.

/**
 * The nearest point of `s` to (x, z), written to `out` [x, z]; returns the
 * signed distance to it (negative inside a circle or a box).
 */
export function closestOn(s, x, z, out) {
  if (s.kind === 'circle') {
    const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz)
    const k = d > 0 ? s.r / d : 0
    out[0] = d > 0 ? s.x + dx * k : s.x + s.r
    out[1] = d > 0 ? s.z + dz * k : s.z
    return d - s.r
  }
  if (s.kind === 'box') {
    const c = Math.cos(s.yaw ?? 0), n = Math.sin(s.yaw ?? 0)
    // into the box's frame: its local x is along (cos, -sin), its local z along (sin, cos)
    const dx = x - s.x, dz = z - s.z
    const lx = dx * c - dz * n, lz = dx * n + dz * c
    const ox = Math.abs(lx) - s.hx, oz = Math.abs(lz) - s.hz
    let px, pz, d
    if (ox > 0 || oz > 0) {
      px = Math.max(-s.hx, Math.min(s.hx, lx))
      pz = Math.max(-s.hz, Math.min(s.hz, lz))
      d = Math.hypot(Math.max(ox, 0), Math.max(oz, 0))
    } else if (ox > oz) {
      px = Math.sign(lx || 1) * s.hx
      pz = lz
      d = ox
    } else {
      px = lx
      pz = Math.sign(lz || 1) * s.hz
      d = oz
    }
    out[0] = s.x + px * c + pz * n
    out[1] = s.z - px * n + pz * c
    return d
  }
  const ex = s.bx - s.ax, ez = s.bz - s.az, l2 = ex * ex + ez * ez
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - s.ax) * ex + (z - s.az) * ez) / l2)) : 0
  out[0] = s.ax + ex * t
  out[1] = s.az + ez * t
  return Math.hypot(x - out[0], z - out[1])
}

// where the ray (px, pz) + t (dx, dz), d a unit vector, first comes within ρ of the segment a→b
function rayCapsule(ax, az, bx, bz, px, pz, dx, dz, rho) {
  let best = Infinity
  const circle = (cx, cz) => {
    const ox = px - cx, oz = pz - cz
    const b = ox * dx + oz * dz, c = ox * ox + oz * oz - rho * rho
    if (c <= 0) return 0
    const disc = b * b - c
    if (disc < 0 || b > 0) return Infinity
    return -b - Math.sqrt(disc)
  }
  best = Math.min(best, circle(ax, az), circle(bx, bz))
  const ex = bx - ax, ez = bz - az, l = Math.hypot(ex, ez)
  if (l > 0) {
    const ux = ex / l, uz = ez / l, nx = -uz, nz = ux
    const along = (px - ax) * ux + (pz - az) * uz
    const off = (px - ax) * nx + (pz - az) * nz
    if (Math.abs(off) <= rho && along >= 0 && along <= l) return 0
    const dn = dx * nx + dz * nz
    if (dn !== 0) {
      // the side facing the ray's start
      const side = off >= 0 ? rho : -rho
      const t = (side - off) / dn
      if (t >= 0) {
        const at = along + t * (dx * ux + dz * uz)
        if (at >= 0 && at <= l) best = Math.min(best, t)
      }
    }
  }
  return best
}

/**
 * How far along the ray from (px, pz) in the unit direction (dx, dz), up to
 * `len`, it first comes within `pad` of `s`; Infinity when it does not.
 */
export function rayHit(s, px, pz, dx, dz, len, pad) {
  let t = Infinity
  if (s.kind === 'circle') {
    const ox = px - s.x, oz = pz - s.z, r = s.r + pad
    const b = ox * dx + oz * dz, c = ox * ox + oz * oz - r * r
    if (c <= 0) t = 0
    else {
      const disc = b * b - c
      if (disc >= 0 && b <= 0) t = -b - Math.sqrt(disc)
    }
  } else if (s.kind === 'wall') {
    t = rayCapsule(s.ax, s.az, s.bx, s.bz, px, pz, dx, dz, pad)
  } else {
    const c = Math.cos(s.yaw ?? 0), n = Math.sin(s.yaw ?? 0)
    const ox = px - s.x, oz = pz - s.z
    const lx = ox * c - oz * n, lz = ox * n + oz * c
    const ldx = dx * c - dz * n, ldz = dx * n + dz * c
    if (Math.abs(lx) <= s.hx && Math.abs(lz) <= s.hz) t = 0
    else {
      const { hx, hz } = s
      const edges = [
        [-hx, -hz, hx, -hz],
        [hx, -hz, hx, hz],
        [hx, hz, -hx, hz],
        [-hx, hz, -hx, -hz],
      ]
      for (const [ax, az, bx, bz] of edges) t = Math.min(t, rayCapsule(ax, az, bx, bz, lx, lz, ldx, ldz, pad))
    }
  }
  return t <= len ? t : Infinity
}
