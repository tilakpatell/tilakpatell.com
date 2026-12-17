// How hot the sand and the air are, from the suns and the wind, and how much
// the air shimmers over the ground. Pure; no three.js.
//
// Sand under a high desert sun runs 25 to 30 °C above the air in still air
// (the Namib and the Sahara: surface 60 to 75 °C under air of 35 to 45 °C);
// wind mixes the layer and halves the excess near 8 m/s. Mirages and shimmer
// come from that excess: none at night or under a storm's overcast.

/** The air's temperature, °C, at 2 m, by the time of day (warmest mid-afternoon). */
export function airTemperature(dayFraction) {
  return 31 + 12 * Math.cos(2 * Math.PI * (dayFraction - 0.62))
}

/**
 * The sand's surface temperature and the shimmer over it.
 * @param {{ time: { dayFraction: number }, illuminance: { direct: number, sky: number },
 *   weather: { windSpeed: number } }} sky from tatooineSky
 * @returns {{ airC: number, sandC: number, excessC: number, shimmer: number }}
 *   shimmer: 0 (none) to 1 (strong, a mirage on the flats)
 */
export function heatAt(sky) {
  const airC = airTemperature(sky.time.dayFraction)
  // absorbed sunlight, W/m², from illuminance (about 105 lm/W for sunlight) and the sand's 0.6 absorptance
  const absorbed = ((sky.illuminance.direct + sky.illuminance.sky) / 105) * 0.6
  const mixing = 1 / (1 + (sky.weather.windSpeed / 8) ** 1.5)
  const excessC = 0.045 * absorbed * mixing
  const sandC = airC + excessC
  const shimmer = Math.min(1, Math.max(0, (excessC - 4) / 22))
  return { airC, sandC, excessC, shimmer }
}
