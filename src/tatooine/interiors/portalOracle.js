import { CAPSULE_R, MAX_STEP_M, MIN_HEADROOM_M, WAIST_M, walkProbe } from './interiorSite.js'
import { add, dot, norm, scale, subtract, unit } from './portalGeometry.js'

export { CAPSULE_H, CAPSULE_R, GRID_CELL_M, InteriorSite, MAX_STEP_M, MIN_HEADROOM_M, WAIST_M } from './interiorSite.js'
export { closestPointOnTriangle, parseTerrainCutouts, TerrainCutout } from './portalGeometry.js'

function faceId([x, y, z]) {
  const a = Math.abs(x), b = Math.abs(y), c = Math.abs(z)
  if (a >= b && a >= c) return x >= 0 ? 0 : 1
  if (b >= c) return y >= 0 ? 2 : 3
  return z >= 0 ? 4 : 5
}

const round = (n, digits) => n === null || !Number.isFinite(n) ? null : Number(n.toFixed(digits))
const certified = (hit) => hit.certified ?? (hit.radiusM != null && ['COLLISION_MESH', 'REGIONAL_LAND', 'CERTIFIED_TILE'].includes(hit.authority))

// Drop-in radial oracle wrapper. Public names use JavaScript casing. Walk, hit,
// and trace return values keep the Python contract's semantics and tuple order.
export class InteriorPortalOracle {
  constructor(base, sites) {
    this.base = base
    this.spec = base.spec
    this.sites = [...sites]
    for (const site of this.sites) {
      if (site.bound) continue
      const ground = base.queryDir(unit(this.spec.usdWorldToECEF([site.anchorX, 0, site.anchorZ])))
      site.bind(this.spec, ground.radiusM ?? this.spec.radiusM)
    }
    this.epochPin = `${base.epochPin}|interiors:${sites.map((site) => site.id).join(',')}`
    this.recordStep(null, null, null)
  }

  get tileStore() {
    return this.base.tileStore
  }

  site(id) {
    const site = this.sites.find((entry) => entry.id === id)
    if (!site) throw new RangeError(`Unknown interior site id: ${id}`)
    return site
  }

  siteAtDir(direction) {
    for (const site of this.sites) {
      const xz = site.dirToLocalXZ(direction)
      if (xz && (site.inFootprint(...xz) || site.cutoutAtXZ(...xz))) return [site, ...xz]
    }
    return null
  }

  siteAtECEF(point) {
    for (const site of this.sites) {
      const local = site.ecefToLocal(point)
      const [x, y, z] = local
      if (Math.abs(y) < 250 && (site.inFootprint(x, z) || site.cutoutAtXZ(x, z))) return [site, local]
    }
    return null
  }

  cutoutAtDir(direction) {
    const loc = this.siteAtDir(direction)
    if (!loc) return null
    const [site, x, z] = loc
    const cutout = site.cutoutAtXZ(x, z)
    return cutout ? [site, cutout, x, z] : null
  }

  hit(site, x, y, z, direction, reason = '') {
    const pointECEF = site.localToECEF([x, y, z])
    return {
      authority: 'COLLISION_MESH', radiusM: norm(pointECEF), pointECEF,
      normalECEF: site.localDirToECEF([0, 1, 0]), surfaceType: site.surfaceType, providerId: `interior-${site.id}`,
      faceId: faceId(direction), edgeCrossed: false, splitGapM: 0, epochPin: this.epochPin, reason, certified: true,
    }
  }

  uncovered(site, direction, cutout = null) {
    const providerId = cutout ? `cutout-${site.id}:${cutout.id}` : `interior-${site.id}`
    const reason = cutout ? `terrain-cutout-masked:${cutout.id}` : 'no floor under waist'
    return {
      authority: 'UNCOVERED', radiusM: null, pointECEF: null, normalECEF: null, surfaceType: null,
      providerId, faceId: faceId(direction), edgeCrossed: false, splitGapM: 0, epochPin: this.epochPin, reason, certified: false,
    }
  }

  queryDir(direction) {
    const d = unit(direction)
    const loc = this.siteAtDir(d)
    if (loc) {
      const [site, x, z] = loc
      const cutout = site.cutoutAtXZ(x, z)
      const y = site.topmost(x, z)
      if (y !== null) return this.hit(site, x, y, z, d, cutout ? `cutout:${cutout.id}` : '')
      if (cutout) return this.uncovered(site, d, cutout)
    }
    return this.base.queryDir(d)
  }

  queryLayered(feetECEF) {
    const d = unit(feetECEF)
    const loc = this.siteAtECEF(feetECEF)
    if (!loc) return this.base.queryDir(d)
    const [site, [x, y, z]] = loc
    const cutout = site.cutoutAtXZ(x, z)
    const floor = site.floorBelow(x, z, y + WAIST_M)
    if (!floor) return this.uncovered(site, d, cutout)
    return this.hit(site, x, floor[0], z, d, cutout ? `cutout:${cutout.id}` : '')
  }

  verifyCutoutUnblocked(siteId, { rayStartY = 30, minDepthBelowGradeM = 0.5, raiseOnFail = true } = {}) {
    const site = this.site(siteId)
    const gradeY = site.gradeY
    const thresholdY = gradeY - minDepthBelowGradeM
    const cutouts = site.terrainCutouts.map((cutout) => {
      const [x, z] = cutout.centroidXZ
      const hits = site.rayDownAllTris(x, z, rayStartY)
      let firstHitY = hits.walkable[0] ?? null
      const overhead = hits.ceiling[0] > gradeY ? hits.ceiling[0] : null
      let blockingTris = hits.walkable.filter((y) => y >= thresholdY).length
      const hit = this.queryDir(site.localToECEF([x, rayStartY, z]))
      let oracleLocalY = hit.pointECEF ? site.ecefToLocal(hit.pointECEF)[1] : null
      const exteriorLeaked = !hit.providerId.startsWith(`interior-${siteId}`) && !hit.providerId.startsWith(`cutout-${siteId}:`)
      const openShaftVoid = firstHitY === null && blockingTris === 0 && !exteriorLeaked && hit.authority === 'UNCOVERED'
      if (openShaftVoid) {
        const [x0, x1, z0, z1] = cutout.bboxXZ
        for (const a of [0.25, 0.50, 0.75]) for (const b of [0.25, 0.50, 0.75]) {
          const sx = x0 + (x1 - x0) * a, sz = z0 + (z1 - z0) * b
          if (!cutout.containsXZ(sx, sz)) continue
          const floors = site.rayDownAllTris(sx, sz, rayStartY).walkable
          blockingTris += floors.filter((y) => y >= thresholdY).length
          if (floors.length) firstHitY = Math.max(firstHitY ?? -Infinity, floors[0])
        }
        if (firstHitY !== null) oracleLocalY = firstHitY
      }
      const belowGrade = firstHitY !== null && firstHitY < thresholdY && oracleLocalY !== null && oracleLocalY < thresholdY
      const ok = blockingTris === 0 && !exteriorLeaked && (belowGrade || (openShaftVoid && firstHitY === null))
      return {
        id: cutout.id, centroidXZ: [round(x, 3), round(z, 3)], depthM: cutout.depthM,
        firstHitY: round(firstHitY, 4), firstWalkableY: round(firstHitY, 4), overheadCeilingY: round(overhead, 4),
        oracleLocalY: round(oracleLocalY, 4), oracleProvider: hit.providerId, openShaftVoid, blockingTris, exteriorLeaked, ok,
      }
    })
    const ok = cutouts.every((cutout) => cutout.ok)
    if (raiseOnFail && !ok) {
      throw new Error(`Cutout verification failed for site '${siteId}': ${cutouts.filter((cutout) => !cutout.ok).map((cutout) => cutout.id).join(', ')}`)
    }
    return { siteId, gradeY, thresholdY, rayStartY, cutoutCount: cutouts.length, blockingTriCount: cutouts.reduce((n, p) => n + p.blockingTris, 0), ok, cutouts }
  }

  recordStep(probe, id, local, deltaY = 0) {
    this.lastProbe = probe
    this.lastSiteId = id
    this.lastLocalXYZ = local
    this.lastStepDeltaY = deltaY
  }

  walkStep(feetECEF, stepECEF) {
    this.recordStep(null, null, null)
    const current = this.siteAtECEF(feetECEF)
    const candidate = current ?? this.siteAtECEF(add(feetECEF, stepECEF))
    if (!candidate) return [false, feetECEF, null, 'outside-interiors']
    const site = candidate[0]
    const [x, y, z] = current?.[1] ?? site.ecefToLocal(feetECEF)
    const dx = dot(stepECEF, site.frame.east), dz = dot(stepECEF, site.frame.south)
    const nx = x + dx, nz = z + dz
    const probe = site.probe(nx, nz, y)
    if (probe.ok) return this.acceptStep(site, nx, nz, y, probe)
    if (probe.reason.startsWith('wall')) {
      const slide = site.tryWallSlide(x, z, y, dx, dz, { candidateFloorY: probe.floorY })
      if (slide) return this.acceptStep(site, slide[0], slide[1], y, slide[2], true)
    }
    if (probe.reason === 'no-floor' && !site.cutoutAtXZ(nx, nz)) {
      if (!current) return [false, feetECEF, null, 'outside-interiors']
      const hit = this.base.queryDir(unit(site.localToECEF([nx, y, nz])))
      if (certified(hit) && hit.pointECEF) {
        const baseY = site.ecefToLocal(hit.pointECEF)[1]
        if (Math.abs(baseY - y) <= MAX_STEP_M + 1e-6) {
          const clear = site.wallClearance(nx, baseY, nz)
          const ceiling = site.ceilingAbove(nx, nz, baseY + 0.02)
          const head = ceiling === null ? Infinity : ceiling - baseY
          if (clear >= 0 && head >= MIN_HEADROOM_M) {
            this.recordStep(walkProbe(true, baseY, head, clear, 'exterior-transition'),
              site.inFootprint(nx, nz) ? site.id : null, [nx, baseY, nz], baseY - y)
            return [true, hit.pointECEF, hit, 'walking-exterior-transition']
          }
        }
      }
    }
    this.recordStep(probe, site.id, [x, y, z])
    return [true, feetECEF, null, `walk-blocked-${probe.reason}`]
  }

  acceptStep(site, x, z, previousY, probe, slide = false) {
    const y = probe.floorY
    const point = site.localToECEF([x, y, z])
    this.recordStep(probe, site.id, [x, y, z], y - previousY)
    return [true, point, this.hit(site, x, y, z, unit(point), slide ? 'wallslide' : ''),
      slide ? 'walking-interior-wallslide' : 'walking-interior']
  }

  traceSphere(startECEF, endECEF, radiusM = CAPSULE_R, { excludeSeparatingStart = false, stepM = 0.5 } = {}) {
    const delta = subtract(endECEF, startECEF)
    const steps = Math.max(1, Math.ceil(norm(delta) / Math.max(0.05, stepM)))
    for (let i = 0; i <= steps; i++) {
      const fraction = i / steps
      const center = add(startECEF, scale(delta, fraction))
      const hit = this.queryDir(center)
      if (hit.authority === 'UNCOVERED' || hit.radiusM === null || hit.normalECEF === null) {
        return { state: 'unknown', fraction, hit, penetrationM: 0, reason: hit.reason || 'uncovered' }
      }
      if (!certified(hit)) return { state: 'unknown', fraction, hit, penetrationM: 0, reason: `visual-only:${hit.providerId}` }
      const clearance = norm(center) - radiusM - hit.radiusM
      if (clearance > 0) continue
      if (excludeSeparatingStart && i === 0 && clearance >= -1e-4 && dot(delta, hit.normalECEF) > 0) continue
      return { state: 'hit', fraction, hit, penetrationM: Math.max(0, -clearance), reason: hit.providerId }
    }
    return { state: 'clear', fraction: 1, hit: null, penetrationM: 0, reason: '' }
  }
}

export function marchWaypoints(site, waypoints, { stepM = 0.10, yTolerance = 0.35, allowWallSlide = false } = {}) {
  if (!waypoints.length) return []
  let [x, y, z] = waypoints[0].xyz
  const start = site.floorBelow(x, z, y + WAIST_M)
  if (!start) return [{ seg: `start:${waypoints[0].id}`, ok: false, reason: 'no floor at start' }]
  y = start[0]
  const result = []
  for (let i = 1; i < waypoints.length; i++) {
    const [bx, by, bz] = waypoints[i].xyz
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - x, bz - z) / stepM))
    const sx = (bx - x) / steps, sz = (bz - z) / steps
    let minHead = Infinity, minClear = Infinity, lo = y, hi = y
    let slides = 0, reason = 'ok'
    for (let s = 0; s < steps; s++) {
      const probe = site.probe(x + sx, z + sz, y)
      const slide = allowWallSlide && !probe.ok && probe.reason.startsWith('wall')
        ? site.tryWallSlide(x, z, y, sx, sz, { candidateFloorY: probe.floorY }) : null
      if (slide) slides++
      const [nx, nz, hit] = slide ?? [x + sx, z + sz, probe]
      if (!hit.ok) {
        reason = `${hit.reason} at (${nx.toFixed(2)},${y.toFixed(2)},${nz.toFixed(2)})`
        break
      }
      x = nx
      z = nz
      y = hit.floorY
      minHead = Math.min(minHead, hit.headroomM)
      minClear = Math.min(minClear, hit.wallClearM)
      lo = Math.min(lo, y)
      hi = Math.max(hi, y)
    }
    if (reason === 'ok' && Math.abs(y - by) > yTolerance) reason = `arrived floor y=${y.toFixed(3)} but waypoint y=${by.toFixed(3)}`
    const ok = reason === 'ok'
    result.push({
      seg: `${waypoints[i - 1].id}->${waypoints[i].id}`, ok, reason, steps, wallSlides: slides,
      minHeadroomM: round(minHead, 3), minWallClearM: round(minClear, 3),
      yRange: [round(lo, 3), round(hi, 3)], endXYZ: [round(x, 3), round(y, 3), round(z, 3)],
    })
    if (!ok) {
      x = bx
      z = bz
      y = site.floorBelow(x, z, by + WAIST_M)?.[0] ?? by
    }
  }
  return result
}
