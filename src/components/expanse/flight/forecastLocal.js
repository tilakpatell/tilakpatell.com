// The flight's weather, read from the forecast (src/lib/space/forecast.js):
// the climate sample the flight already makes (src/lib/land/flight/
// astraClimate.js: its fronts, monsoons and cyclones) is the forecast's
// climate, and the forecast adds what falls and as what, the air's
// visibility, the storms round the ship and their lightning. Pure.
//
// One scale: the world's radius is the sphere the flight draws
// (spec.round.radius), so a storm a few km across covers a few km of the
// ground the ship flies over, and drifts over it at the wind's own speed.
// The clock is shared: seconds from J2000 by the wall clock, so two pilots
// over the same ground see the same storm (`epochOf`).
//
//   worldOf(spec) → the forecast's world from the flight's spec (null without air)
//   epochOf(nowMs) → seconds from J2000 at that wall-clock time
//   localForecast(spec, dir, t, sample, { altitude, sun, water, moist, snow, world }) → the forecast
//   localStrikes(spec, dir, t0, t1, sample, opts) → the flashes round the ship (strikesBetween)
//   sampleOf(forecast, sample) → the flight's sample, now the forecast's: kind, strength,
//     precipitation and the rest as the flight read them, with the forecast's own beside them
//     (visibility, precip, storms, conditions) and the sea's names (windMs, gust, storm, cyclone)

import { forecastAt, strikesBetween } from '../../../lib/space/forecast';

const J2000_MS = Date.UTC(2000, 0, 1, 12);
const sat = (x) => Math.min(1, Math.max(0, x));

export const epochOf = (nowMs) => (nowMs - J2000_MS) / 1000;

export function worldOf(spec) {
  const a = spec?.astra;
  if (!a || !a.air || !(a.pressure > 0)) return null;
  const r = (spec.round?.radius ?? (a.radiusKm ?? 6371) * 1000) / 1000;
  return {
    id: String(spec.id ?? a.seed),
    k: a.k, r, g: a.gravity ?? 9.81, pressure: a.pressure, temp: a.temp, eq: a.eq, air: a.air,
    spin: a.spin ?? 1, seed: a.seed ?? 0, cloud: a.cloud ?? 0,
    world: {
      regime: a.regime, condensate: a.condensate ?? (a.k === 1 ? 'Water and ice' : 'None'), haze: a.haze ?? 0,
      column: a.column ?? (a.k === 1 ? 1 : 0), jet: a.jet ?? 1, molarMass: a.molarMass ?? 29,
    },
  };
}

export function localForecast(spec, dir, t, sample, opts = {}) {
  const world = opts.world ?? worldOf(spec);
  if (!world || !sample) return null;
  const moist = opts.moist ?? 0.5;
  const climate = {
    temp: sample.temp, humidity: sample.humidity ?? 0, precipitation: sample.precipitation ?? 0,
    cloud: sample.cloud ?? 0, wind: sample.wind ?? 0, water: !!opts.water,
    desert: opts.water ? 0 : sat((0.35 - moist) / 0.3), snow: opts.snow ?? 0,
  };
  return forecastAt(world, dir, t, climate, { altitude: opts.altitude ?? 0, sun: opts.sun, fronts: false });
}

// What the flight drew by: one kind of fall and its strength 0..1.
function fallOf(f) {
  const p = f.precip;
  if (f.ash.load > 0.005) return ['ash', sat(f.ash.load / 0.4)];
  if (f.dust.load > 0.01) return ['dust', sat(f.dust.load / 0.3)];
  if (f.blowing > 0) return ['snow', sat(f.blowing / 0.02)];
  if (!(p.rate > 0)) return ['none', 0];
  const strength = sat(Math.log1p(p.rate) / Math.log1p(40));
  const frozen = p.snow + 0.5 * p.sleet + p.hail;
  return [frozen > 0.5 ? 'snow' : 'rain', strength];
}

export function sampleOf(f, sample) {
  if (!f) return sample;
  const [kind, strength] = fallOf(f);
  const storm = f.storms.reduce((m, s) => {
    const near = s.distance != null && s.radius ? Math.exp(-((s.distance / (2 * s.radius)) ** 2)) : 0;
    return Math.max(m, (s.strength ?? 0) * near);
  }, 0);
  const cyclone = f.storms.find((s) => s.kind === 'cyclone')?.strength ?? 0;
  return {
    ...sample,
    kind, strength,
    precipitation: kind === 'rain' || kind === 'snow' ? strength : 0,
    cloud: Math.max(sample.cloud ?? 0, f.cover),
    humidity: f.rh / 100,
    temp: f.temperature,
    wind: f.wind.speed,
    heading: f.wind.heading,
    // the sea's names (its lane's hook): the 10 m wind and gust in m/s, the way it blows
    windMs: f.wind.speed, gust: f.wind.gust, storm, cyclone,
    visibility: f.visibility, extinction: f.extinction, precip: f.precip, fog: f.fog,
    dust: f.dust, ash: f.ash, blowing: f.blowing, storms: f.storms, conditions: f.conditions,
    lightning: f.lightning, forecast: f,
  };
}

// The lightning round the ship in [t0, t1) (J2000 seconds), from the same
// forecast: each flash's second, where (m east and north of dir) and kind.
export function localStrikes(spec, dir, t0, t1, sample, opts = {}) {
  const world = opts.world ?? worldOf(spec);
  const f = sample?.forecast;
  if (!world || !f || !(f.lightning > 0 || f.storms.some((s) => s.flashRate > 0))) return [];
  const climate = { temp: sample.temp, humidity: sample.humidity, precipitation: 0, cloud: sample.cloud, wind: sample.wind, water: !!opts.water };
  return strikesBetween(world, dir, t0, t1, climate, { fronts: false, within: opts.within ?? 25e3, altitude: opts.altitude ?? 0 });
}
