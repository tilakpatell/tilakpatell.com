// Pure WebGPU TSL physical binary-sun sky dome (+0 raw GLSL):
// - Zero-network Hillaire-inspired Rayleigh + Ozone (Chappuis twilight) + Desert
//   Dust Mie scattering that never collapses grey offline or before port cutover
// - Distinct Tatoo I (5860 K, 0.33 deg) & Tatoo II (3850 K, 0.24 deg) solar
//   discs with wavelength-dependent RGB Eddington limb darkening & Mie aureole
// - Twin moons (Ghomrassen & Guermessa, plus Chenini) with real Lambertian
//   solar phase shading, procedural cratered maria albedo & subtle lunar halo
// - Multi-layer starry night sky + Outer Rim Milky Way dust ribbon turning with
//   Tatooine's 23 h sidereal day, plus seamless altitude fade into deep orbit
// - Haboob storm overcast darkening & horizon dust veil

import { Matrix3, Vector3 } from 'three/webgpu'
import {
  abs,
  acos,
  clamp,
  dot,
  exp,
  float,
  floor,
  Fn,
  fract,
  length,
  max,
  mix,
  mx_noise_float,
  normalize,
  positionWorldDirection,
  pow,
  smoothstep,
  sqrt,
  uniform,
  vec3,
} from 'three/tsl'
import { blackbodyColor } from './spectrum.js'

/** Centralized RTX 5090 Ultra knobs for physical binary-sun sky & orbit blend. */
export const BINARY_SKY_ULTRA = Object.freeze({
  tatoo1TempK: 5860,
  tatoo2TempK: 3850,
  tatoo1RadiusRad: (0.78 * Math.PI) / 180, // unmistakable cinema binary disc scale for 1600x900
  tatoo2RadiusRad: (0.54 * Math.PI) / 180,
  limbDarkeningRGB: Object.freeze([0.48, 0.62, 0.78]),
  mieG: 0.78,
  orbitScaleHeightM: 8500,
  milkyWayGain: 0.12,
  starDensityHigh: 220,
  starDensityMid: 120,
})

const T1_RGB = blackbodyColor(BINARY_SKY_ULTRA.tatoo1TempK)
const T2_RGB = blackbodyColor(BINARY_SKY_ULTRA.tatoo2TempK)

/**
 * Create the pure-TSL physical binary-sun sky node and its live uniform handles.
 * Returns radiance in physical cd/m^2 (caller multiplies by `exposure`).
 */
export function createBinarySkyNodes() {
  const uSunDir0 = uniform(new Vector3(0.4, 0.7, 0.3).normalize())
  const uSunDir1 = uniform(new Vector3(0.43, 0.67, 0.32).normalize())
  const uSunRad0 = uniform(new Vector3(1, 0.95, 0.88)) // disc mean radiance (cd/m^2)
  const uSunRad1 = uniform(new Vector3(1, 0.62, 0.28))
  const uSunIllum0 = uniform(new Vector3(95000, 88000, 78000)) // ground-filtered lux
  const uSunIllum1 = uniform(new Vector3(26000, 15000, 7500))
  const uSunElev0 = uniform(0.7) // sin(elevation)

  const uMoonDir0 = uniform(new Vector3(-0.35, 0.42, -0.84).normalize())
  const uMoonDir1 = uniform(new Vector3(-0.18, 0.31, -0.93).normalize())
  const uMoonDir2 = uniform(new Vector3(0.55, 0.22, -0.80).normalize())
  const uMoonRad0 = uniform(0.018) // angular radius (rad)
  const uMoonRad1 = uniform(0.011)
  const uMoonRad2 = uniform(0.006)
  const uMoonLit0 = uniform(new Vector3(3.2, 3.0, 2.7))
  const uMoonLit1 = uniform(new Vector3(2.8, 2.7, 2.6))
  const uMoonLit2 = uniform(new Vector3(2.2, 2.1, 2.0))

  const uSkyRot = uniform(new Matrix3())
  const uAod = uniform(0.18) // desert dust optical depth
  const uStorm = uniform(0.0) // 0 clear -> 1 full haboob overcast
  const uNight = uniform(0.0) // 0 day -> 1 deep night
  const uStarVis = uniform(0.0) // 0 day -> 1 crisp night/orbit stars
  const uAltitude = uniform(1.7) // camera altitude above ground (m)
  const uGroundRadiance = uniform(new Vector3(4200, 3200, 2100))

  const view = positionWorldDirection

  // Hash helper for crisp pinpoint stars on cube-projected celestial sphere
  const starHash = Fn(([p]) => {
    const q = fract(p.mul(vec3(0.1031, 0.1030, 0.0973)))
    const d = dot(q, q.yzx.add(33.33))
    return fract(q.x.add(q.y).mul(q.z.add(d)))
  })

  // Crisp procedural multi-temperature star layer
  const starLayer = Fn(([cDir, scale, thresh, boost]) => {
    const cell = floor(cDir.mul(scale))
    const f = fract(cDir.mul(scale)).sub(0.5)
    const h = starHash(cell)
    const h2 = starHash(cell.add(vec3(17.1, 31.7, 53.3)))
    const h3 = starHash(cell.add(vec3(41.9, 11.3, 79.1)))
    const jitter = vec3(h.sub(0.5), h2.sub(0.5), h3.sub(0.5)).mul(0.55)
    const dist = length(f.sub(jitter))
    const on = smoothstep(thresh, 1.0, h)
    const sharp = exp(dist.mul(dist).negate().mul(95.0))
    const mag = pow(max(h2, 0.01), 2.4).mul(boost)
    // Realistic star blackbody tint: warm K-orange -> white G/F -> crisp blue-white B/A
    const warmStar = vec3(1.0, 0.76, 0.54)
    const coolStar = vec3(0.72, 0.86, 1.0)
    const tint = mix(warmStar, coolStar, h3)
    return tint.mul(on.mul(sharp).mul(mag))
  })

  // Henyey-Greenstein phase function
  const hg = Fn(([mu, g]) => {
    const g2 = g.mul(g)
    return float(1).sub(g2).div(pow(max(float(1).add(g2).sub(g.mul(2).mul(mu)), 0.002), 1.5).mul(4 * Math.PI))
  })

  // Physical Hillaire-style analytic sky scattering (Rayleigh + Ozone + Desert Mie)
  const skyScatterNode = Fn(() => {
    const dir = normalize(view)
    const up = clamp(dir.y, -1, 1)
    const upPos = max(up, 0.0)

    // Thin atmosphere exponentially as camera rises to orbit (> 8.5 km)
    const atmoDensity = exp(max(uAltitude, 0).negate().div(BINARY_SKY_ULTRA.orbitScaleHeightM))
    // Optical airmass along view ray (Kasten-Young horizon curve)
    const airmass = float(1).div(upPos.add(float(0.065).mul(pow(upPos.add(0.11), -0.68)))).mul(atmoDensity)
    const zenithWeight = smoothstep(0.0, 0.58, upPos)
    const horizonBand = exp(abs(up).negate().mul(7.5)).mul(atmoDensity)

    // Sun elevation factors: noon (>0.4), golden sunset (-0.04..0.24), deep twilight (-0.25..0.04)
    const dayFactor = smoothstep(-0.08, 0.22, uSunElev0)
    const sunsetFactor = smoothstep(-0.10, 0.04, uSunElev0).mul(float(1).sub(smoothstep(0.08, 0.42, uSunElev0)))
    const twilightFactor = smoothstep(-0.24, -0.02, uSunElev0).mul(float(1).sub(smoothstep(-0.02, 0.14, uSunElev0)))

    // Physical daylight & twilight zenith / horizon palettes (scaled to realistic cd/m^2)
    const noonZenith = vec3(1950, 4150, 8900)
    const noonHorizon = vec3(14500, 12600, 9800)

    const sunsetZenith = vec3(190, 260, 780)
    const sunsetHorizon = vec3(3100, 1180, 390)

    const twiZenith = vec3(18, 34, 92)
    const twiHorizon = vec3(520, 185, 115)

    // Velvety desert night sky with faint moonlight Rayleigh glow & horizon airglow
    const nightZenith = vec3(0.0016, 0.0032, 0.0085)
    const nightHorizon = vec3(0.0055, 0.0095, 0.0185)

    // Blend regimes smoothly by sun elevation
    const baseZenith = mix(
      mix(nightZenith, twiZenith, twilightFactor),
      mix(sunsetZenith, noonZenith, smoothstep(0.06, 0.48, uSunElev0)),
      dayFactor,
    )
    const baseHorizon = mix(
      mix(nightHorizon, twiHorizon, twilightFactor),
      mix(sunsetHorizon, noonHorizon, smoothstep(0.06, 0.48, uSunElev0)),
      dayFactor,
    )

    // Rayleigh vertical gradient + warm desert dust horizon veil
    const dustThick = clamp(float(0.28).add(uAod.mul(0.55)), 0.18, 1.35)
    const skyGrad = mix(baseHorizon, baseZenith, pow(zenithWeight, mix(float(0.52), float(0.74), sunsetFactor)))
    const dustScatter = baseHorizon.mul(horizonBand.mul(dustThick).mul(0.42))

    // Circumsolar Mie forward scattering & golden horizon glow around Tatoo I & II
    const mu0 = dot(dir, uSunDir0)
    const mu1 = dot(dir, uSunDir1)
    const mie0 = hg(mu0, float(BINARY_SKY_ULTRA.mieG))
    const mie1 = hg(mu1, float(BINARY_SKY_ULTRA.mieG))
    const glow0 = exp(max(float(1).sub(mu0), 0).negate().mul(14.0))
    const glow1 = exp(max(float(1).sub(mu1), 0).negate().mul(18.0))

    // Chappuis/Mie reddening at low elevation gives dramatic golden-copper binary sunset glow
    const sunVis0 = smoothstep(-0.07, 0.03, uSunDir0.y)
    const sunVis1 = smoothstep(-0.07, 0.03, uSunDir1.y)
    const mieColor0 = mix(vec3(1.0, 0.42, 0.12), vec3(1.0, 0.90, 0.74), smoothstep(0.0, 0.35, uSunDir0.y))
    const mieColor1 = mix(vec3(1.0, 0.28, 0.06), vec3(1.0, 0.62, 0.28), smoothstep(0.0, 0.35, uSunDir1.y))
    const mieScale = mix(float(0.55), float(1.45), sunsetFactor).mul(dustThick).mul(atmoDensity)
    const sunHalo = mieColor0.mul(uSunIllum0.length().mul(0.018)).mul(mie0.mul(0.85).add(glow0.mul(0.22))).mul(sunVis0)
      .add(mieColor1.mul(uSunIllum1.length().mul(0.022)).mul(mie1.mul(0.95).add(glow1.mul(0.26))).mul(sunVis1))
      .mul(mieScale)

    // Belt of Venus / anti-solar twilight pink-amber band opposite setting suns
    const antiSolar = pow(max(float(0), dot(dir, uSunDir0.negate())), 2.0)
    const venusBelt = vec3(1450, 620, 720).mul(antiSolar).mul(horizonBand).mul(sunsetFactor.add(twilightFactor.mul(0.5)))

    // Combine clear atmosphere & fade smoothly into deep space with altitude
    const clearSky = skyGrad.mul(atmoDensity).add(dustScatter).add(sunHalo).add(venusBelt)
    // Thin orbital limb glow visible from stratosphere/orbit
    const orbitLimb = vec3(1800, 3400, 6800).mul(exp(abs(up.add(0.04)).negate().mul(26.0))).mul(float(1).sub(atmoDensity)).mul(dayFactor)

    // Storm / Haboob dust overcast: moody warm amber-ochre (#b87c4a to #d8a36c) dome — NEVER white blowout!
    const stormLum = max(uGroundRadiance.x.mul(1.05), float(0.04))
    const stormZenith = vec3(0.42, 0.21, 0.085).mul(stormLum)
    const stormHoriz = vec3(0.68, 0.36, 0.145).mul(stormLum)
    const stormBase = mix(stormHoriz, stormZenith, pow(zenithWeight, 0.62))
    const stormMix = smoothstep(0.06, 0.62, uStorm)
    const stormSky = mix(clearSky.add(orbitLimb), stormBase, stormMix)

    // Below horizon: smooth blend into desert far-ground radiance (zero seam with terrain)
    const belowFade = smoothstep(0.02, -0.06, up)
    const groundCol = mix(uGroundRadiance, stormBase.mul(0.65), clamp(uStorm.mul(0.88), 0, 0.9))
    const atmoCol = mix(stormSky, groundCol, belowFade).toVar()

    // ---- Binary Sun Discs with RGB Eddington Limb Darkening ----
    const stormClear = float(1).sub(clamp(uStorm.mul(1.25), 0, 0.98))
    const drawSun = (sDir, sRad, sRadL, baseTint) => {
      const cosA = clamp(dot(dir, sDir), -1, 1)
      const ang = acos(cosA)
      const d = ang.div(max(sRad, 1e-4))
      const edge = smoothstep(1.03, 0.91, d).mul(smoothstep(-0.015, 0.008, dir.y))
      const muDisc = sqrt(max(float(0), float(1).sub(clamp(d, 0, 1).mul(clamp(d, 0, 1)))))
      // Wavelength-dependent RGB limb darkening: red limb stays hotter, blue darkens faster
      const uLimb = vec3(...BINARY_SKY_ULTRA.limbDarkeningRGB)
      const limbRGB = vec3(1).sub(uLimb.mul(float(1).sub(muDisc))).div(vec3(1).sub(uLimb.mul(0.333)))
      const corona = exp(d.negate().mul(1.85)).mul(0.065).mul(smoothstep(-0.02, 0.04, dir.y))
      return sRadL.mul(baseTint).mul(limbRGB.mul(edge).add(corona)).mul(stormClear)
    }

    const t1Tint = vec3(T1_RGB[0], T1_RGB[1], T1_RGB[2])
    const t2Tint = vec3(T2_RGB[0], T2_RGB[1], T2_RGB[2])
    atmoCol.addAssign(drawSun(uSunDir0, float(BINARY_SKY_ULTRA.tatoo1RadiusRad), uSunRad0, t1Tint))
    atmoCol.addAssign(drawSun(uSunDir1, float(BINARY_SKY_ULTRA.tatoo2RadiusRad), uSunRad1, t2Tint))

    // ---- Twin Moons (Ghomrassen & Guermessa + Chenini) with Lambert Phase & Crater Maria ----
    const drawMoon = (mDir, mRad, mLit, seedOff) => {
      const cosA = clamp(dot(dir, mDir), -1, 1)
      const ang = acos(cosA)
      const d = ang.div(max(mRad, 1e-4))
      const discMask = smoothstep(1.02, 0.93, d).mul(smoothstep(-0.01, 0.02, dir.y))
      const across = dir.sub(mDir.mul(cosA)).div(max(mRad, 1e-4))
      const zSurf = sqrt(max(float(0), float(1).sub(clamp(d.mul(d), 0, 1))))
      const nMoon = normalize(mDir.negate().mul(zSurf).add(across))
      // Crisp Lambertian solar phase + subtle earthshine/sandshine on unlit crescent
      const phase = max(dot(nMoon, uSunDir0), float(0))
      const maria = mx_noise_float(nMoon.mul(4.5).add(vec3(seedOff, seedOff.mul(1.7), 2.3))).mul(0.5).add(0.5)
      const craters = mx_noise_float(nMoon.mul(13.0).add(vec3(seedOff.mul(2.1), 5.4, 1.1))).mul(0.5).add(0.5)
      const albedoVar = mix(float(0.68), float(1.16), maria.mul(0.7).add(craters.mul(0.3)))
      const litFace = phase.mul(0.95).add(uNight.mul(0.035))
      const halo = exp(d.negate().mul(1.6)).mul(0.045).mul(uNight).mul(smoothstep(0.0, 0.08, dir.y))
      return mLit.mul(albedoVar.mul(litFace).mul(discMask).add(halo)).mul(stormClear)
    }

    atmoCol.addAssign(drawMoon(uMoonDir0, uMoonRad0, uMoonLit0, float(1.3)))
    atmoCol.addAssign(drawMoon(uMoonDir1, uMoonRad1, uMoonLit1, float(7.9)))
    atmoCol.addAssign(drawMoon(uMoonDir2, uMoonRad2, uMoonLit2, float(14.5)))

    // ---- Starry Night Sky & Outer Rim Galactic Dust Band ----
    const starVis = clamp(max(uStarVis, float(1).sub(atmoDensity)), 0, 1).mul(stormClear)
    const aboveHorizon = smoothstep(-0.01, 0.08, up)
    const cDir = normalize(uSkyRot.mul(dir))
    const s1 = starLayer(cDir, float(BINARY_SKY_ULTRA.starDensityHigh), float(0.946), float(1.65))
    const s2 = starLayer(cDir.add(vec3(0.37, 0.71, 0.19)), float(BINARY_SKY_ULTRA.starDensityMid), float(0.968), float(4.2))
    // Outer Rim Milky Way ribbon tilted across the desert sky
    const galPlane = exp(pow(dot(cDir, normalize(vec3(0.32, 0.78, -0.54))), 2).negate().mul(16.0))
    const galCloud = mx_noise_float(cDir.mul(5.2)).mul(0.5).add(0.5)
    const galRift = smoothstep(0.35, 0.75, mx_noise_float(cDir.mul(11.5).add(vec3(4.2, 1.8, 9.1))).mul(0.5).add(0.5))
    const milkyWay = vec3(0.015, 0.021, 0.038).mul(galPlane).mul(galCloud).mul(float(0.45).add(galRift.mul(0.55))).mul(BINARY_SKY_ULTRA.milkyWayGain * 15)

    // Atmospheric extinction dims stars near the dusty horizon
    const starExt = exp(airmass.mul(0.12).negate())
    atmoCol.addAssign(s1.add(s2).add(milkyWay).mul(starVis).mul(aboveHorizon).mul(starExt))

    return atmoCol
  })

  return {
    node: skyScatterNode,
    uniforms: {
      uSunDir0,
      uSunDir1,
      uSunRad0,
      uSunRad1,
      uSunIllum0,
      uSunIllum1,
      uSunElev0,
      uMoonDir0,
      uMoonDir1,
      uMoonDir2,
      uMoonRad0,
      uMoonRad1,
      uMoonRad2,
      uMoonLit0,
      uMoonLit1,
      uMoonLit2,
      uSkyRot,
      uAod,
      uStorm,
      uNight,
      uStarVis,
      uAltitude,
      uGroundRadiance,
    },
  }
}
