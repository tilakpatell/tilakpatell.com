import { Quaternion, Vector3 } from 'three'

const EPS = 1e-7

/** Reusable law-of-cosines solver. Origin, target and pole are in the same space. */
export function createArmIkSolver() {
  const axis = new Vector3()
  const bend = new Vector3()
  const elbow = new Vector3()
  const wrist = new Vector3()
  const result = { elbow, wrist, reached: false }

  return function solve(shoulder, target, pole, upperLength, lowerLength) {
    if (!Number.isFinite(upperLength + lowerLength) || Math.min(upperLength, lowerLength) <= 0) {
      throw new RangeError('Arm length must be positive and finite')
    }
    axis.subVectors(target, shoulder)
    const requested = axis.length()
    if (requested < EPS) axis.set(0, 0, 1)
    else axis.multiplyScalar(1 / requested)

    bend.subVectors(pole, shoulder).addScaledVector(axis, -bend.dot(axis))
    if (bend.lengthSq() < EPS * EPS) {
      if (Math.abs(axis.y) < 0.9) bend.set(0, 1, 0)
      else bend.set(1, 0, 0)
      bend.addScaledVector(axis, -bend.dot(axis))
    }
    bend.normalize()

    const minReach = Math.abs(upperLength - lowerLength)
    const maxReach = upperLength + lowerLength
    const reach = Math.max(minReach, Math.min(maxReach, requested))
    const along = reach < EPS ? 0 : (reach * reach + upperLength ** 2 - lowerLength ** 2) / (2 * reach)
    const height = Math.sqrt(Math.max(0, upperLength ** 2 - along ** 2))
    elbow.copy(shoulder).addScaledVector(axis, along).addScaledVector(bend, height)
    wrist.copy(shoulder).addScaledVector(axis, reach)
    result.reached = requested >= minReach && requested <= maxReach
    return result
  }
}

/** Bind one upper arm, forearm and hand. Run after animation with world-space sockets. */
export function bindArmIk({ upper, lower, hand }) {
  const solve = createArmIkSolver()
  const shoulder = new Vector3()
  const oldElbow = new Vector3()
  const oldWrist = new Vector3()
  const start = new Vector3()
  const end = new Vector3()
  const from = new Vector3()
  const to = new Vector3()
  const rotation = new Quaternion()
  const parentRotation = new Quaternion()
  const delta = new Quaternion()

  function orient(bone, worldRotation) {
    if (bone.parent) {
      bone.parent.getWorldQuaternion(parentRotation).invert()
      bone.quaternion.copy(parentRotation).multiply(worldRotation)
    } else bone.quaternion.copy(worldRotation)
    bone.updateWorldMatrix(false, true)
  }

  function aim(bone, next, position) {
    bone.getWorldPosition(start)
    next.getWorldPosition(end)
    from.subVectors(end, start).normalize()
    to.subVectors(position, start).normalize()
    bone.getWorldQuaternion(rotation)
    delta.setFromUnitVectors(from, to).multiply(rotation)
    orient(bone, delta)
  }

  return function lock(target, pole, socketRotation) {
    upper.getWorldPosition(shoulder)
    lower.getWorldPosition(oldElbow)
    hand.getWorldPosition(oldWrist)
    const result = solve(shoulder, target, pole, shoulder.distanceTo(oldElbow), oldElbow.distanceTo(oldWrist))
    aim(upper, lower, result.elbow)
    aim(lower, hand, result.wrist)
    if (socketRotation) orient(hand, socketRotation)
    return result.reached
  }
}

/** Evaluate both authored sockets before modifying either arm. */
export function bindTwoHandIk(primary, offhand) {
  const lockPrimary = bindArmIk(primary)
  const lockOffhand = bindArmIk(offhand)
  const positionA = new Vector3()
  const positionB = new Vector3()
  const rotationA = new Quaternion()
  const rotationB = new Quaternion()
  const result = { primary: false, offhand: false }
  return (primarySocket, foregripSocket, primaryPole, offhandPole) => {
    primarySocket.getWorldPosition(positionA)
    primarySocket.getWorldQuaternion(rotationA)
    foregripSocket.getWorldPosition(positionB)
    foregripSocket.getWorldQuaternion(rotationB)
    result.primary = lockPrimary(positionA, primaryPole, rotationA)
    result.offhand = lockOffhand(positionB, offhandPole, rotationB)
    return result
  }
}

/**
 * Analytic foot-grounding IK (reuses the law-of-cosines 2-bone solver for thigh/shin/foot).
 * Places the ankle directly on the sampled dune elevation with a forward knee pole.
 */
export function bindFootIk({ thigh, shin, foot }) {
  const lockLeg = bindArmIk({ upper: thigh, lower: shin, hand: foot })
  const target = new Vector3()
  const pole = new Vector3()
  const hipPos = new Vector3()
  return function plantFoot(groundHeight, { forwardX = 0, forwardZ = 1, footSoleOffset = 0.08 } = {}) {
    thigh.getWorldPosition(hipPos)
    foot.getWorldPosition(target)
    const gy = typeof groundHeight === 'function' ? groundHeight(target.x, target.z) : target.y
    if (!Number.isFinite(gy)) return false
    target.y = gy + footSoleOffset
    pole.set(hipPos.x + forwardX * 0.65, (hipPos.y + target.y) * 0.5, hipPos.z + forwardZ * 0.65)
    return lockLeg(target, pole)
  }
}

/**
 * Samples terrain height at center and 4 rotated footprint corners (lengthM along local +Z,
 * widthM along local +X) so rigid foundations and quadrupeds never float on desert slopes.
 */
export function sampleFootprintGround(groundHeight, x, z, yaw = 0, lengthM = 1.0, widthM = 1.0) {
  const sample = (px, pz) => {
    const y = typeof groundHeight === 'function' ? groundHeight(px, pz) : 0
    return Number.isFinite(y) ? y : 0
  }
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  const hx = Math.max(0.15, widthM * 0.5)
  const hz = Math.max(0.15, lengthM * 0.5)
  const centerY = sample(x, z)
  // Front (+Z), back (-Z), right (+X), left (-X) in yaw-rotated actor frame
  const fY = sample(x + s * hz, z + c * hz)
  const bY = sample(x - s * hz, z - c * hz)
  const rY = sample(x + c * hx, z - s * hx)
  const lY = sample(x - c * hx, z + s * hx)
  const corners = [
    sample(x + c * hx + s * hz, z - s * hx + c * hz),
    sample(x - c * hx + s * hz, z + s * hx + c * hz),
    sample(x + c * hx - s * hz, z - s * hx - c * hz),
    sample(x - c * hx - s * hz, z + s * hx - c * hz),
  ]
  const all = [centerY, fY, bY, rY, lY, ...corners]
  const minY = Math.min(...all)
  const maxY = Math.max(...all)
  const meanY = all.reduce((a, b) => a + b, 0) / all.length
  const pitch = Math.atan2(-(fY - bY), 2 * hz)
  const roll = Math.atan2(lY - rY, 2 * hx)
  const nx = -(rY - lY) / (2 * hx)
  const nz = -(fY - bY) / (2 * hz)
  const nLen = Math.hypot(nx, 1, nz)
  return {
    centerY,
    minY,
    maxY,
    meanY,
    maxRelief: maxY - minY,
    pitch,
    roll,
    normal: [nx / nLen, 1 / nLen, nz / nLen],
  }
}

/**
 * Grounds any 3D actor, creature, vehicle or landmark onto terrain with zero floating bases.
 * - `mode: 'seat_lowest'` (default for buildings/props): sets Y to minCornerY - sinkM so
 *   every edge seats firmly into sand with zero air gaps even on sloped dunes.
 * - `mode: 'slope_align'` (quadrupeds/vehicles): aligns pitch & roll to terrain normal
 *   (clamped to maxTiltRad) and seats at min(centerY, meanY) - sinkM.
 * - `mode: 'biped'`: seats feet cleanly at centerY - sinkM with upright posture.
 */
export function alignActorToGround(object, groundHeight, {
  x = object?.position?.x ?? 0,
  z = object?.position?.z ?? 0,
  yaw = object?.rotation?.y ?? 0,
  lengthM = 1.0,
  widthM = 1.0,
  sinkM = 0.04,
  hoverM = 0,
  mode = 'biped',
  maxTiltRad = 0.34,
} = {}) {
  if (mode === 'biped') {
    const raw = typeof groundHeight === 'function' ? groundHeight(x, z) : 0
    const centerY = Number.isFinite(raw) ? raw : 0
    const groundedY = centerY - sinkM + hoverM
    if (object) {
      object.position.set(x, groundedY, z)
      object.rotation.order = 'YXZ'
      object.rotation.set(0, yaw, 0)
    }
    const airGapM = hoverM > 0 ? 0 : Math.max(0, groundedY - centerY)
    return {
      groundedY, centerY, minCornerY: centerY, maxCornerY: centerY, maxRelief: 0,
      airGapM, pitch: 0, roll: 0, floating: airGapM > 0.08,
    }
  }

  const fp = sampleFootprintGround(groundHeight, x, z, yaw, lengthM, widthM)
  let groundedY = fp.minY - sinkM + hoverM
  let pitch = 0
  let roll = 0
  let refFloorY = fp.minY

  if (mode === 'slope_align') {
    pitch = Math.max(-maxTiltRad, Math.min(maxTiltRad, fp.pitch))
    roll = Math.max(-maxTiltRad, Math.min(maxTiltRad, fp.roll))
    refFloorY = Math.min(fp.centerY, fp.meanY)
    groundedY = refFloorY - sinkM + hoverM
  }

  if (object) {
    object.position.set(x, groundedY, z)
    object.rotation.order = 'YXZ'
    object.rotation.set(pitch, yaw, roll)
  }

  // Positive airGapM > 0 means a grounded (non-hovering) object floats above its reference ground plane
  const airGapM = hoverM > 0 ? 0 : Math.max(0, groundedY - refFloorY)
  return {
    groundedY,
    centerY: fp.centerY,
    minCornerY: fp.minY,
    maxCornerY: fp.maxY,
    maxRelief: fp.maxRelief,
    airGapM,
    pitch,
    roll,
    floating: airGapM > 0.08,
  }
}
