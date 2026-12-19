import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, Vector3, Vector4 } from 'three/webgpu'
import {
  abs, clamp, cross, dot, float, Fn, If, instanceIndex, instancedArray, int, length, Loop, max, min,
  normalize, select, storage, transformNormalToView, uniform, uniformArray, vec3, vec4, vertexIndex,
} from 'three/tsl'
import {
  buildClothGrid, CLOTH_COLUMNS, CLOTH_ROWS, computeDesertClothWind, CONSTRAINT_ITERATIONS,
  createHeroCloth, MAX_BODY_CAPSULES,
} from './clothSim.js'
import { createMultiLobeMaterial } from './multiLobeMaterial.js'

const COUNT = CLOTH_COLUMNS * CLOTH_ROWS
const NEIGHBORS = 12
const MAX_TIMESTEP = 1 / 60

function positions4(positions) {
  return Float32Array.from({ length: COUNT * 4 }, (_, i) => i % 4 < 3 ? positions[(i >> 2) * 3 + i % 4] : 0)
}

function neighborBuffer(constraints) {
  const edges = Array.from({ length: COUNT }, () => [])
  for (const { a, b, rest, massA, massB } of constraints) {
    if (massA) edges[a / 3].push([b / 3, rest, 1 / (massA + massB), 1])
    if (massB) edges[b / 3].push([a / 3, rest, 1 / (massA + massB), 1])
  }
  const data = new Float32Array(COUNT * NEIGHBORS * 4)
  edges.forEach((neighbors, i) => {
    neighbors.forEach((edge, j) => data.set(edge, (i * NEIGHBORS + j) * 4))
  })
  const buffer = instancedArray(data, 'vec4')
  return storage(buffer.value, 'vec4', COUNT * NEIGHBORS).toReadOnly()
}

function applyCapsules(position, starts, ends) {
  Loop(MAX_BODY_CAPSULES, ({ i }) => {
    const start = starts.element(i)
    const end = ends.element(i).xyz
    const axis = end.sub(start.xyz).toVar()
    const factor = clamp(dot(position.sub(start.xyz), axis).div(max(1e-8, dot(axis, axis))), 0, 1)
    const nearest = start.xyz.add(axis.mul(factor)).toVar()
    const radial = position.sub(nearest).toVar()
    const distance = length(radial).toVar()
    If(distance.lessThan(start.w), () => {
      const fallback = select(abs(axis.x).greaterThan(abs(axis.z)), vec3(0, 0, 1), vec3(1, 0, 0))
      const perpendicular = cross(axis, fallback)
      const normal = select(distance.greaterThan(1e-6), radial.div(max(distance, 1e-6)),
        select(length(axis).greaterThan(1e-6), normalize(perpendicular), vec3(0, 0, 1)))
      position.assign(nearest.add(normal.mul(start.w)))
    })
  })
}

/** GPU Verlet cape on WebGPU. Use the CPU solver or the PCA node on the WebGL backend. */
export function createGpuHeroCloth({ width = 1.15, height = 1.5, origin = new Vector3() } = {}) {
  const { positions, indices, constraints } = buildClothGrid(width, height, origin)
  const positionsActive = instancedArray(positions4(positions), 'vec4')
  const previous = instancedArray(positions4(positions), 'vec4')
  const work = [instancedArray(COUNT, 'vec4'), instancedArray(COUNT, 'vec4')]
  const neighbors = neighborBuffer(constraints)
  const pinned = Array.from({ length: CLOTH_COLUMNS }, (_, i) => new Vector3().fromArray(positions, i * 3))
  const pinsNode = uniformArray(pinned, 'vec3')
  const starts = Array.from({ length: MAX_BODY_CAPSULES }, () => new Vector4())
  const ends = Array.from({ length: MAX_BODY_CAPSULES }, () => new Vector4())
  const startNode = uniformArray(starts, 'vec4')
  const endNode = uniformArray(ends, 'vec4')
  const stepSeconds = uniform(MAX_TIMESTEP)
  const damping = uniform(0.985)
  const acceleration = uniform(new Vector3(0, -9.81, 0))
  const impulseNode = uniform(new Vector3())
  const index = int(instanceIndex)
  const impulse = new Vector3()

  const integrate = Fn(() => {
    const p = positionsActive.element(index).xyz.toVar()
    const before = previous.element(index).xyz
    const next = p.add(p.sub(before).mul(damping)).add(acceleration.mul(stepSeconds.mul(stepSeconds)))
      .add(impulseNode.mul(stepSeconds))
    If(index.lessThan(CLOTH_COLUMNS), () => {
      work[0].element(index).assign(vec4(pinsNode.element(index), 0))
    }).Else(() => {
      work[0].element(index).assign(vec4(next, 0))
    })
    previous.element(index).assign(vec4(p, 0))
  })().compute(COUNT, [64])
  const solvePass = (source, target) => Fn(() => {
    If(index.lessThan(CLOTH_COLUMNS), () => {
      target.element(index).assign(source.element(index))
    }).Else(() => {
      const p = source.element(index).xyz.toVar()
      const correction = vec3(0).toVar()
      const weight = float(0).toVar()
      Loop(NEIGHBORS, ({ i }) => {
        const edge = neighbors.element(index.mul(NEIGHBORS).add(i))
        const delta = source.element(int(edge.x)).xyz.sub(p)
        const distance = length(delta)
        const strain = distance.sub(edge.y).div(max(1e-6, distance))
        correction.addAssign(delta.mul(strain).mul(edge.z))
        weight.addAssign(edge.w)
      })
      p.addAssign(correction.mul(float(1.7).div(max(1, weight))))
      applyCapsules(p, startNode, endNode)
      target.element(index).assign(vec4(p, 0))
    })
  })().compute(COUNT, [64])
  const relax = Array.from({ length: CONSTRAINT_ITERATIONS }, (_, iteration) => solvePass(
    work[iteration % 2], iteration === CONSTRAINT_ITERATIONS - 1 ? positionsActive : work[1 - iteration % 2],
  ))
  const computePasses = [integrate, ...relax]

  const renderPositions = storage(positionsActive.value, 'vec4', COUNT).toReadOnly()
  const vertex = int(vertexIndex)
  const positionNode = renderPositions.element(vertex).xyz
  const column = vertex.mod(CLOTH_COLUMNS)
  const previousColumn = vertex.sub(min(column, 1))
  const nextColumn = vertex.add(min(int(CLOTH_COLUMNS - 1).sub(column), 1))
  const previousRow = select(vertex.lessThan(CLOTH_COLUMNS), vertex, vertex.sub(CLOTH_COLUMNS))
  const nextRow = select(vertex.greaterThanEqual(COUNT - CLOTH_COLUMNS), vertex, vertex.add(CLOTH_COLUMNS))
  const horizontal = renderPositions.element(nextColumn).xyz.sub(renderPositions.element(previousColumn).xyz)
  const vertical = renderPositions.element(previousRow).xyz.sub(renderPositions.element(nextRow).xyz)
  const normalNode = transformNormalToView(normalize(cross(horizontal, vertical)).toVarying())

  let elapsed = MAX_TIMESTEP
  function step(renderer, dt, { wind, capsules = [], pins } = {}) {
    if (!Number.isFinite(dt) || dt <= 0) return
    if (!renderer.backend?.isWebGPUBackend) throw new Error('GPU cape requires the WebGPU backend')
    if (capsules.length > MAX_BODY_CAPSULES) throw new RangeError('Too many body capsules')
    if (pins) {
      if (pins.length !== CLOTH_COLUMNS * 3) throw new RangeError('Expected one XYZ pin per column')
      pinned.forEach((pin, i) => pin.fromArray(pins, i * 3))
    }
    for (let i = 0; i < MAX_BODY_CAPSULES; i++) {
      const capsule = capsules[i]
      if (!capsule) starts[i].set(0, 0, 0, 0)
      else {
        starts[i].set(capsule.start.x, capsule.start.y, capsule.start.z, capsule.radius)
        ends[i].set(capsule.end.x, capsule.end.y, capsule.end.z, 0)
      }
    }
    const dtClamped = Math.min(dt, MAX_TIMESTEP * 4)
    const substeps = Math.ceil(dtClamped / MAX_TIMESTEP)
    const dtSubstep = dtClamped / substeps
    stepSeconds.value = dtSubstep
    acceleration.value.set(wind?.x ?? 0, (wind?.y ?? 0) - 9.81, wind?.z ?? 0)
    for (let i = 0; i < substeps; i++) {
      damping.value = Math.pow(0.985, dtSubstep / MAX_TIMESTEP) * dtSubstep / elapsed
      impulseNode.value.copy(impulse)
      renderer.compute(computePasses)
      elapsed = dtSubstep
      impulse.set(0, 0, 0)
    }
  }

  return {
    positions, indices, positionNode, normalNode, computePasses, step,
    impulse: (velocityDelta) => impulse.add(velocityDelta),
    dispose: () => computePasses.forEach((pass) => pass.dispose()),
  }
}

/**
 * Wind-coupled dusty-woven cloth mesh (cape, cloak, headscarf, or market banner).
 * Uses WebGPU compute Verlet (`createGpuHeroCloth`) when a WebGPU renderer is supplied,
 * and falls back seamlessly to the matching CPU Verlet solver (`createHeroCloth`) otherwise.
 */
export function createWindCapeMesh({
  width = 0.72,
  height = 1.05,
  color = 0x8f6b48,
  origin = new Vector3(0, 1.38, -0.14),
  renderer = null,
  phase = 0,
  name = 'tatooine-wind-cloth',
} = {}) {
  const useGpu = Boolean(renderer?.backend?.isWebGPUBackend)
  const sim = useGpu ? createGpuHeroCloth({ width, height, origin }) : createHeroCloth({ width, height, origin })
  const geometry = new BufferGeometry()
  const posAttr = new BufferAttribute(sim.positions, 3)
  geometry.setAttribute('position', posAttr)
  geometry.setIndex(new BufferAttribute(sim.indices, 1))
  geometry.computeVertexNormals()

  const material = createMultiLobeMaterial('robes', {
    color,
    side: DoubleSide,
    ...(useGpu ? { positionNode: sim.positionNode, normalNode: sim.normalNode } : {}),
  })
  const mesh = new Mesh(geometry, material)
  mesh.name = name
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.frustumCulled = false

  const windVec = new Vector3()
  const localWind = new Vector3()
  const bodyCapsule = {
    start: new Vector3(origin.x, origin.y - 0.16, origin.z + 0.14),
    end: new Vector3(origin.x, origin.y - height * 0.72, origin.z + 0.14),
    radius: Math.max(0.11, width * 0.2),
  }

  function update(dt, {
    time = 0, windDir = [0.94, 0.34], windSpeed = 8, haboobIntensity = 0,
    sheltered = false, actorYaw = 0, activeRenderer = renderer,
  } = {}) {
    if (!Number.isFinite(dt) || dt <= 0) return
    computeDesertClothWind({ windDir, windSpeed, haboobIntensity, time, phase, sheltered, out: windVec })
    // Rotate world wind into actor-local space so billowing aligns with actual desert wind direction
    const c = Math.cos(-actorYaw)
    const s = Math.sin(-actorYaw)
    localWind.set(windVec.x * c - windVec.z * s, windVec.y, windVec.x * s + windVec.z * c)
    if (useGpu && activeRenderer?.backend?.isWebGPUBackend) {
      sim.step(activeRenderer, dt, { wind: localWind, capsules: [bodyCapsule] })
    } else if (!useGpu) {
      sim.step(dt, { wind: localWind, capsules: [bodyCapsule] })
      posAttr.needsUpdate = true
      geometry.computeVertexNormals()
    }
  }

  function dispose() {
    geometry.dispose()
    material.dispose()
    if (useGpu) sim.dispose()
  }

  return { mesh, sim, useGpu, update, dispose }
}
