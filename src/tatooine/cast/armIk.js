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
