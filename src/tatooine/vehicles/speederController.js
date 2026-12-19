// Playable Tatooine hover-speeder traversal (Star Wars Outlaws / Mad Max feel):
// wired directly to physics/tatooinePhysicsWorld.js's speeder() repulsorlift
// solver and physics/surfacePhysics.js's seven terrain classes. Computes
// 4-corner hover suspension, smooth turn banking, crest airtime, surface-scaled
// sand wake parameters, dynamic chase FOV camera, and clean mount/dismount
// without disturbing walking or starship flight. Pure; no three.js.

import { kickUp, slopeOf, surfaceOf } from '../physics/surfacePhysics.js'

const DEG = Math.PI / 180

/** Centralized RTX 5090 Ultra knobs for speeder feel, wake & chase camera. */
export const SPEEDER_ULTRA = Object.freeze({
  mass: 1650,
  baseThrust: 11200,
  boostThrust: 19200,
  reverseThrust: 6800,
  cdA: 1.25,
  turnRateDeg: 78,
  driftTurnMult: 1.55,
  hoverHeight: 1.05,
  springK: 42,
  damping: 8.5,
  maxBankDeg: 26,
  maxPitchDeg: 11,
  boostDrainPerSec: 0.28,
  boostRegenPerSec: 0.22,
  baseFov: 54,
  maxFov: 74,
  chaseDistance: 6.4,
  chaseHeight: 2.35,
  chaseLookAhead: 8.5,
  chaseMinClearance: 0.9,
  roosterCount: 512,
  ribbonCount: 12,
  ribbonPoints: 28,
})

/** Surface-class sand wake RGB tints (linear Rec.709) and plume multipliers. */
export const SURFACE_WAKE_STYLE = Object.freeze({
  1: Object.freeze({ tint: [0.84, 0.67, 0.44], plumeScale: 1.05, ribbonScale: 1.0 }),   // sand
  2: Object.freeze({ tint: [0.90, 0.69, 0.40], plumeScale: 1.35, ribbonScale: 1.25 }),  // dune_sand
  3: Object.freeze({ tint: [0.58, 0.50, 0.41], plumeScale: 0.35, ribbonScale: 0.45 }),  // gravel
  4: Object.freeze({ tint: [0.76, 0.64, 0.49], plumeScale: 0.55, ribbonScale: 0.65 }),  // hardpan
  5: Object.freeze({ tint: [0.88, 0.83, 0.72], plumeScale: 0.48, ribbonScale: 0.55 }),  // salt_crust
  6: Object.freeze({ tint: [0.42, 0.36, 0.29], plumeScale: 0.05, ribbonScale: 0.1 }),   // mud
  7: Object.freeze({ tint: [0.62, 0.51, 0.40], plumeScale: 0.12, ribbonScale: 0.15 }),  // rock
})

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const lerp = (a, b, t) => a + (b - a) * clamp(t, 0, 1)
const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * Math.max(0, dt)))

/** Read speeder controls from a KeyboardEvent.code Set. */
export function readSpeederInput(keys) {
  if (!keys || typeof keys.has !== 'function') {
    return { throttle: 0, steer: 0, boost: false, drift: false }
  }
  let throttle = 0
  if (keys.has('KeyW') || keys.has('ArrowUp')) throttle += 1
  if (keys.has('KeyS') || keys.has('ArrowDown')) throttle -= 0.75
  let steer = 0
  if (keys.has('KeyD') || keys.has('ArrowRight')) steer += 1
  if (keys.has('KeyA') || keys.has('ArrowLeft')) steer -= 1
  const boost = Boolean((keys.has('ShiftLeft') || keys.has('ShiftRight')) && throttle > 0)
  const drift = Boolean(keys.has('Space'))
  return { throttle, steer, boost, drift }
}

/**
 * Create a live playable hover-speeder controller wired to tatooinePhysicsWorld.
 * @param {{
 *   physicsWorld: { speeder: Function, statics?: { near: Function } },
 *   sampleGround: (x: number, z: number, out?: number[]) => number[],
 *   surfaceAt?: (x: number, z: number) => number,
 *   windAt?: (x: number, y: number, z: number, out?: object) => object,
 *   initial?: { x?: number, z?: number, yaw?: number },
 *   tuning?: Partial<typeof SPEEDER_ULTRA>,
 * }} opts
 */
export function createSpeederController({
  physicsWorld,
  sampleGround,
  surfaceAt = () => 1,
  windAt = null,
  initial = {},
  tuning = {},
}) {
  const cfg = { ...SPEEDER_ULTRA, ...tuning }
  const g4 = [0, 0, 1, 0]
  const wOut = {}
  const x0 = initial.x ?? -192
  const z0 = initial.z ?? 6
  sampleGround(x0, z0, g4)

  const state = {
    mounted: false,
    previousMode: 'walk',
    x: x0,
    y: g4[0] + cfg.hoverHeight,
    z: z0,
    vy: 0,
    yaw: initial.yaw ?? 90,
    v: [0, 0],
    speed: 0,
    forwardSpeed: 0,
    lateralSpeed: 0,
    driftSlip: 0,
    bankRad: 0,
    pitchRad: 0,
    terrainPitchRad: 0,
    terrainRollRad: 0,
    hoverClearance: cfg.hoverHeight,
    airborne: false,
    throttle: 0,
    steer: 0,
    boost: 0,
    boostEnergy: 1,
    drifting: false,
    surface: surfaceAt(x0, z0),
    surfaceName: surfaceOf(surfaceAt(x0, z0)).name,
    slopeDeg: slopeOf(g4[2]),
    climbLimitDeg: 35,
    dust: 0,
    wakeIntensity: 0,
    wakeTint: [...SURFACE_WAKE_STYLE[1].tint],
    heatShimmer: 0.25,
    camX: x0 - 6,
    camY: g4[0] + 3.2,
    camZ: z0,
    camLookX: x0 + 8,
    camLookY: g4[0] + 1.4,
    camLookZ: z0,
    camFov: cfg.baseFov,
    camOrbitYaw: 0,
    camOrbitPitch: 0,
    bobPhase: 0,
  }

  let scriptedInput = null

  function snapCameraBehind() {
    const yawRad = state.yaw * DEG
    const fx = Math.sin(yawRad)
    const fz = -Math.cos(yawRad)
    state.camX = state.x - fx * cfg.chaseDistance
    state.camZ = state.z - fz * cfg.chaseDistance
    sampleGround(state.camX, state.camZ, g4)
    state.camY = Math.max(state.y + cfg.chaseHeight, g4[0] + cfg.chaseMinClearance)
    state.camLookX = state.x + fx * cfg.chaseLookAhead
    state.camLookY = state.y + 0.45
    state.camLookZ = state.z + fz * cfg.chaseLookAhead
    state.camFov = cfg.baseFov
    state.camOrbitYaw = 0
    state.camOrbitPitch = 0
  }

  /** Place or summon speeder at a world position (e.g., beside the player). */
  function place(x, z, yaw = state.yaw) {
    sampleGround(x, z, g4)
    state.x = x
    state.z = z
    state.y = g4[0] + cfg.hoverHeight
    state.vy = 0
    state.yaw = yaw
    state.v[0] = 0
    state.v[1] = 0
    state.speed = 0
    state.forwardSpeed = 0
    state.lateralSpeed = 0
    state.bankRad = 0
    state.pitchRad = 0
    state.hoverClearance = cfg.hoverHeight
    state.airborne = false
    snapCameraBehind()
  }

  /** Mount the speeder cleanly from walk or fly mode. */
  function mount(playerState) {
    if (state.mounted) return state
    state.previousMode = playerState?.mode === 'fly' ? 'fly' : 'walk'
    if (playerState) {
      const dist = Math.hypot(playerState.x - state.x, playerState.z - state.z)
      if (dist > 28) {
        // Summon speeder 3.5 m ahead of player so boarding is always effortless
        const py = (playerState.yaw ?? 0) * DEG
        place(playerState.x + Math.sin(py) * 3.5, playerState.z - Math.cos(py) * 3.5, playerState.yaw ?? state.yaw)
      }
      playerState.mode = 'speeder'
      playerState.onShot = false
    }
    state.mounted = true
    snapCameraBehind()
    return state
  }

  /** Dismount cleanly to the speeder's left flank on solid ground without breaking walk/fly. */
  function dismount(playerState, targetMode = 'walk') {
    if (!state.mounted) return state
    state.mounted = false
    scriptedInput = null
    const yawRad = state.yaw * DEG
    const lx = -Math.cos(yawRad)
    const lz = -Math.sin(yawRad)
    if (playerState) {
      playerState.mode = targetMode === 'fly' ? 'fly' : 'walk'
      playerState.x = state.x + lx * 2.4
      playerState.z = state.z + lz * 2.4
      playerState.yaw = state.yaw
      playerState.pitch = -4
      playerState.lift = 0
      playerState.bob = 0
      if (targetMode === 'fly') {
        playerState.eye = Math.max(playerState.eye ?? 8, 8)
      }
    }
    return state
  }

  /** Toggle mount/dismount cleanly. */
  function toggleMount(playerState) {
    return state.mounted ? dismount(playerState, 'walk') : mount(playerState)
  }

  /** Optional automated/scripted drive override for demos and proof captures. */
  function setScriptedInput(input) {
    scriptedInput = input ? { ...input } : null
  }

  /** Add mouse-look orbit offset while riding; auto-recenters smoothly when driving. */
  function addOrbit(dxDeg, dyDeg) {
    state.camOrbitYaw = clamp(state.camOrbitYaw + dxDeg, -110, 110)
    state.camOrbitPitch = clamp(state.camOrbitPitch + dyDeg, -22, 38)
  }

  /** Step hover physics, banking, terrain suspension, obstacle glancing, wake, and chase camera. */
  function update(dt, keys = null, playerState = null) {
    const h = clamp(dt || 0, 0, 0.05)
    if (h <= 0) return state

    const raw = state.mounted ? (scriptedInput ?? readSpeederInput(keys)) : { throttle: 0, steer: 0, boost: false, drift: false }
    const wantBoost = Boolean(raw.boost && state.boostEnergy > 0.04)
    state.boostEnergy = clamp(
      state.boostEnergy + (wantBoost ? -cfg.boostDrainPerSec : cfg.boostRegenPerSec) * h,
      0,
      1,
    )
    const boostLevel = wantBoost ? 1 : 0
    state.boost = damp(state.boost, boostLevel, 7, h)
    state.throttle = damp(state.throttle, raw.throttle, 9, h)
    state.steer = damp(state.steer, raw.steer, 10, h)
    state.drifting = Boolean(raw.drift && state.speed > 5)

    // Wire directly into Rapier/analytic tatooinePhysicsWorld.speeder()
    const thrust = raw.throttle >= 0
      ? lerp(cfg.baseThrust, cfg.boostThrust, state.boost)
      : cfg.reverseThrust
    const turn = cfg.turnRateDeg * (state.drifting ? cfg.driftTurnMult : 1)

    const physSpec = { x: state.x, z: state.z, yaw: state.yaw, v: state.v }
    const res = physicsWorld.speeder(
      physSpec,
      { throttle: raw.throttle, steer: raw.steer },
      h,
      { mass: cfg.mass, thrust, cdA: cfg.cdA, turn },
    )

    // Low-speed pivot yaw so you can turn in place smoothly when starting from rest
    if (state.mounted && Math.abs(raw.steer) > 0.01 && res.speed < 4) {
      res.yaw += raw.steer * cfg.turnRateDeg * 0.55 * (1 - res.speed / 4) * h
    }

    // Lateral repulsor keel grip (aligns velocity softly with heading unless powersliding)
    const yawRad = res.yaw * DEG
    const fx = Math.sin(yawRad)
    const fz = -Math.cos(yawRad)
    const rx = Math.cos(yawRad)
    const rz = Math.sin(yawRad)
    const fwd = res.v[0] * fx + res.v[1] * fz
    const lat = res.v[0] * rx + res.v[1] * rz
    const keelDamp = state.drifting ? 1.45 : state.mounted ? 4.4 : 6.0
    const latAfter = lat * Math.exp(-keelDamp * h)
    // Extra passive damping when unmanned so parked speeder stays put
    const fwdAfter = state.mounted ? fwd : fwd * Math.exp(-3.5 * h)
    res.v[0] = fx * fwdAfter + rx * latAfter
    res.v[1] = fz * fwdAfter + rz * latAfter

    // Gentle static boulder/building deflection
    const statics = physicsWorld.statics
    if (statics && typeof statics.near === 'function') {
      const hullR = 1.65
      for (const s of statics.near(res.x, res.z, hullR + 4)) {
        if (s.planes || !s.c) continue
        const dx = res.x - s.c[0]
        const dz = res.z - s.c[2]
        const dist = Math.hypot(dx, dz)
        const minD = hullR + (s.r ?? 1)
        if (dist < minD && dist > 1e-4) {
          const nx = dx / dist
          const nz = dz / dist
          res.x = s.c[0] + nx * minD
          res.z = s.c[2] + nz * minD
          const vn = res.v[0] * nx + res.v[1] * nz
          if (vn < 0) {
            res.v[0] -= nx * vn * 1.25
            res.v[1] -= nz * vn * 1.25
          }
        }
      }
    }

    state.x = res.x
    state.z = res.z
    state.yaw = res.yaw
    state.v[0] = res.v[0]
    state.v[1] = res.v[1]
    state.speed = Math.hypot(state.v[0], state.v[1])
    state.forwardSpeed = fwdAfter
    state.lateralSpeed = latAfter
    state.driftSlip = clamp(Math.abs(latAfter) / Math.max(4, state.speed), 0, 1)
    state.surface = res.surface ?? surfaceAt(state.x, state.z)
    const surf = surfaceOf(state.surface)
    state.surfaceName = surf.name
    state.slopeDeg = res.slope ?? 0
    state.climbLimitDeg = res.climbLimit ?? 35

    // 4-corner repulsorlift spring-damper suspension & dune crest airtime
    sampleGround(state.x, state.z, g4)
    const groundY = g4[0]
    const n = [g4[1], g4[2], g4[3]]
    state.bobPhase += h * (2.4 + state.speed * 0.14)
    const cushionThin = surf.loose ? 0.12 * Math.min(1, surf.dust) : 0
    const targetClearance = cfg.hoverHeight - cushionThin + 0.18 * state.boost + Math.sin(state.bobPhase) * 0.045
    const targetY = groundY + targetClearance
    const err = targetY - state.y

    if (err < -0.65) {
      // Airborne cresting a dune ridge: real gravity pulls us back onto the cushion
      state.vy -= 9.81 * h
      state.airborne = true
    } else {
      // Repulsor air-cushion spring + hydraulic damper
      state.vy += (err * cfg.springK - state.vy * cfg.damping) * h
      state.airborne = false
    }
    state.y += state.vy * h
    if (state.y < groundY + 0.32) {
      state.y = groundY + 0.32
      if (state.vy < 0) state.vy *= -0.15
    }
    state.hoverClearance = state.y - groundY

    // Terrain-conformal pitch/roll + smooth turn banking & throttle pitch
    const slopeAlongFwd = -(n[0] * fx + n[2] * fz) / Math.max(0.25, n[1])
    const slopeAlongRight = -(n[0] * rx + n[2] * rz) / Math.max(0.25, n[1])
    state.terrainPitchRad = damp(state.terrainPitchRad, clamp(Math.atan(slopeAlongFwd), -0.5, 0.5), 8, h)
    state.terrainRollRad = damp(state.terrainRollRad, clamp(Math.atan(slopeAlongRight), -0.45, 0.45), 8, h)

    const speedNorm = clamp(state.speed / 28, 0, 1.35)
    const bankTarget = (-state.steer * cfg.maxBankDeg * DEG * clamp(speedNorm + 0.2, 0, 1.15)) - (latAfter * 0.015)
    state.bankRad = damp(state.bankRad, clamp(bankTarget, -cfg.maxBankDeg * DEG, cfg.maxBankDeg * DEG), 7.5, h)

    const accelPitch = (state.throttle * 0.055 + state.boost * 0.065) - (state.airborne ? clamp(state.vy * 0.02, -0.18, 0.14) : 0)
    state.pitchRad = damp(state.pitchRad, clamp(accelPitch, -cfg.maxPitchDeg * DEG, cfg.maxPitchDeg * DEG), 7, h)

    // Surface-scaled dust wake & heat shimmer
    const u10 = windAt ? (windAt(state.x, state.y, state.z, wOut).u10 ?? 0) : 0
    const style = SURFACE_WAKE_STYLE[state.surface] ?? SURFACE_WAKE_STYLE[1]
    const baseKick = kickUp(state.surface, state.speed + (state.mounted ? 1.5 : 0), u10)
    const cushionGroundBoost = clamp(1.3 - state.hoverClearance * 0.35, 0.25, 1.25)
    state.dust = baseKick * cushionGroundBoost * (1 + 0.55 * state.boost + 0.85 * state.driftSlip)
    state.wakeIntensity = clamp(
      style.plumeScale * cushionGroundBoost * (clamp(state.speed / 16, 0, 1.8) + 0.12 * (state.mounted ? 1 : 0) + 0.45 * state.boost + 0.65 * state.driftSlip),
      0,
      2.4,
    )
    for (let i = 0; i < 3; i++) {
      state.wakeTint[i] = damp(state.wakeTint[i], style.tint[i], 5, h)
    }
    state.heatShimmer = clamp(0.22 + 0.35 * Math.abs(state.throttle) + 0.55 * state.boost + 0.15 * speedNorm, 0.18, 1.2)

    // Dynamic chase FOV camera with auto-recenter and terrain floor protection
    if (state.mounted) {
      if (state.speed > 2) {
        state.camOrbitYaw = damp(state.camOrbitYaw, 0, 2.2, h)
        state.camOrbitPitch = damp(state.camOrbitPitch, 0, 2.2, h)
      }
      const camYaw = (state.yaw + state.camOrbitYaw) * DEG
      const cfx = Math.sin(camYaw)
      const cfz = -Math.cos(camYaw)
      const dist = cfg.chaseDistance + state.boost * 1.15 - clamp(state.speed / 60, 0, 0.4)
      const elevOffset = Math.sin(state.camOrbitPitch * DEG) * dist
      const wantCamX = state.x - cfx * dist - rx * (state.bankRad * 1.35)
      const wantCamZ = state.z - cfz * dist - rz * (state.bankRad * 1.35)
      sampleGround(wantCamX, wantCamZ, g4)
      const wantCamY = Math.max(state.y + cfg.chaseHeight + elevOffset, g4[0] + cfg.chaseMinClearance)
      state.camX = damp(state.camX, wantCamX, 11, h)
      state.camY = damp(state.camY, wantCamY, 10, h)
      state.camZ = damp(state.camZ, wantCamZ, 11, h)

      const lookX = state.x + fx * cfg.chaseLookAhead
      const lookY = state.y + 0.45 + state.terrainPitchRad * 2.2
      const lookZ = state.z + fz * cfg.chaseLookAhead
      state.camLookX = damp(state.camLookX, lookX, 14, h)
      state.camLookY = damp(state.camLookY, lookY, 14, h)
      state.camLookZ = damp(state.camLookZ, lookZ, 14, h)

      const wantFov = clamp(
        cfg.baseFov + clamp(state.speed / 36, 0, 1) * (cfg.maxFov - cfg.baseFov - 5) + state.boost * 6.5 + state.driftSlip * 2.5,
        cfg.baseFov,
        cfg.maxFov,
      )
      state.camFov = damp(state.camFov, wantFov, 5.5, h)

      if (playerState) {
        playerState.x = state.x
        playerState.z = state.z
        playerState.yaw = state.yaw
      }
    }

    return state
  }

  /** Apply chase camera pose and dynamic FOV to a three.js PerspectiveCamera. */
  function applyCamera(camera) {
    if (!state.mounted || !camera) return false
    const rumble = state.speed > 12 ? (0.012 + 0.025 * state.boost) * Math.sin(state.bobPhase * 5.7) : 0
    camera.up.set(0, 1, 0)
    camera.position.set(state.camX, state.camY + rumble, state.camZ)
    camera.lookAt(state.camLookX, state.camLookY, state.camLookZ)
    if (Math.abs(camera.fov - state.camFov) > 0.02) {
      camera.fov = state.camFov
      camera.updateProjectionMatrix()
    }
    return true
  }

  return {
    state,
    config: cfg,
    place,
    mount,
    dismount,
    toggleMount,
    setScriptedInput,
    addOrbit,
    update,
    applyCamera,
  }
}
