// The weather on a generated world, at a place and a second: what falls,
// how far you can see, the wind and its gusts, the storms round you and
// their lightning. Driven by Astra's climate (src/astra/climate.js's
// climateAt, read through src/lib/space/world.js's climateOf once that is on
// main), its fronts and cyclones (src/astra/circulation.js's weatherAt) and
// its volcanoes (src/astra/volcano.js's nearestVolcano). Deterministic from
// the world's address and the clock alone, so every client sees one sky.
// Pure: no page, no renderer; runs in Node and in a worker.
// The spec, with its sources: docs/research/2026-12-15-weather-model.md.
//
//   forecastAt(world, dir, t, climate, { altitude, sun, fronts }) → the weather there (below)
//   strikesBetween(world, dir, t0, t1, climate, { within }) → the lightning flashes in [t0, t1)
//   windAt(world, dir, t, climate, opts) → the wind this instant, gusts included { east, north, up, speed }
//
// t is seconds from J2000 (Astra's dayNumber × 86400); dir a unit direction
// in the world's body frame ([x, y, z] or { x, y, z }); altitude metres over
// the ground. Units: °C, %, m/s, m, mm/h (melted), g/m³, 1/m, flashes a minute.

import { weatherAt } from '../../astra/circulation.js';
import { nearestVolcano } from '../../astra/volcano.js';
import {
  airDensity, soundSpeed, phaseOf, koschmieder, rainExtinction, snowExtinction, fogExtinction,
  dustExtinction, dustThreshold, blowingSnowThreshold, flashRate, gustFactor, hailSize, freezingOf, EARTH,
} from './weatherPhysics.js';
import { KINDS, cellsNear, steering, stages, bell, seedOf, hash, unit, timeNoise, frame } from './weatherCells.js';

const { min, max, exp, hypot, atan2, sin, cos, log, sqrt, PI } = Math;
const sat = (x) => min(1, max(0, x));
const ramp = (a, b, x) => {
  const v = sat((x - a) / (b - a));
  return v * v * (3 - 2 * v);
};
const asArray = (d) => (Array.isArray(d) ? d : [d.x, d.y, d.z]);
const unitDir = (d) => {
  const v = asArray(d);
  const l = hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

// Which weather a world has, by Astra's kind (src/astra/worlds.js) and its air.
export function regimeOf(world) {
  if (!world || !(world.pressure > 0) || !world.air) return 'none';
  if (world.k === 3 || world.k === 4) return 'giant';
  if (world.k === 5) return 'veiled';
  const w = world.world ?? {};
  if (world.k === 2 && ((world.eq || world.temp) > 1100 || /volcan|molten/i.test(w.regime ?? ''))) return 'lava';
  if (world.k === 6) return 'icy';
  if (world.k === 1) return (world.temp ?? 288) < 262 ? 'icy' : 'wet';
  return 'dry';
}

const empty = (regime, t) => ({
  regime, t, temperature: 0, rh: 0, pressure: 0, density: 0, soundSpeed: 0,
  wind: { east: 0, north: 0, speed: 0, gust: 0, heading: 0, turbulence: 0 },
  cover: 0, cloudBase: Infinity, cloudTop: 0,
  precip: { rate: 0, rain: 0, snow: 0, sleet: 0, freezing: 0, hail: 0, hailSize: 0, condensate: 'None' },
  fog: { kind: null, extinction: 0 }, dust: { load: 0, lifting: false }, ash: { load: 0, fall: 0 },
  blowing: 0, extinction: 0, visibility: Infinity, storms: [], lightning: 0, conditions: [],
});

// The scale height ratio to Earth's (8.4 km): a world's clouds and storms
// stand as tall as its air's scale height, H = RT/(Mg), allows.
function heightScale(world, kelvin, molarMass) {
  const H = (8.314 * kelvin) / ((molarMass / 1000) * (world.g || EARTH.gravity));
  return min(3, max(0.3, H / 8400));
}

// The cells' share of lattice sites by regime and climate. Convection needs
// warm, moist, unstable air (CAPE): warmth over 8 °C, humidity, and lift
// from a front or the afternoon sun.
function convectiveChance(regime, c, front, noon, column) {
  if (regime === 'wet' || regime === 'icy') {
    const warm = ramp(6, 24, c.temp);
    const moist = ramp(0.45, 0.85, c.humidity ?? 0);
    const lift = 0.35 + 0.45 * front + 0.35 * ramp(0, 0.7, noon);
    return sat(0.3 * warm * moist * lift * min(1, column));
  }
  if (regime === 'dry') return 0.35 * ramp(10, 40, c.temp) * ramp(0, 0.6, noon) * ramp(0.05, 0.2, column);
  return 0;
}

// Everything at one place and second. The storms' list is what a renderer
// and the ship read: each with its kind, where it is (m east and north of
// the sample), how big, how far through its life, how strong, its charge.
export function forecastAt(world, dirIn, t, climate, opts = {}) {
  const regime = regimeOf(world);
  const out = empty(regime, t);
  if (regime === 'none' || regime === 'giant' || !climate) return out;
  const dir = unitDir(dirIn);
  const n = { x: dir[0], y: dir[1], z: dir[2] };
  const w = world.world ?? {};
  const seed = seedOf(world.id);
  const R = (world.r || 6371) * 1000;
  const g = world.g || EARTH.gravity;
  const M = w.molarMass || 29;
  const altitude = max(0, opts.altitude ?? 0);
  const column = regime === 'wet' ? sat(w.column ?? 1) : regime === 'icy' ? sat((w.column ?? 0) * 12) : sat(w.column ?? 0);
  const condensate = w.condensate ?? 'None';
  const hasRain = !/^none$/i.test(condensate) && column > 0.001;
  const sun = opts.sun ? unitDir(opts.sun) : null;
  const noon = sun ? dir[0] * sun[0] + dir[1] * sun[1] + dir[2] * sun[2] : 0.3;

  // Air at the ground, then lapsed to the altitude asked (6.5 K/km scaled by g).
  const ground = climate.temp ?? (world.temp ?? 288) - 273.15;
  const scale = heightScale(world, ground + 273.15, M);
  const lapse = 6.5e-3 * (g / EARTH.gravity);
  let temperature = ground - lapse * altitude;
  const pressure = (world.pressure ?? 1) * exp(-altitude / (scale * 8400));
  const density = airDensity(pressure, temperature + 273.15, M);
  out.pressure = pressure;
  out.density = density;
  out.soundSpeed = soundSpeed(temperature + 273.15, M);

  // Astra's fronts and cyclones (wet worlds); the bands' wind elsewhere.
  const day = t / 86400;
  // (a caller whose climate already holds the fronts, the flight's, says fronts: false)
  const fronts = regime === 'wet' && world.k === 1 && opts.fronts !== false ? weatherAt(world, day, n, undefined, t) : null;
  const front = fronts?.front ?? 0;
  let windSpeed = max(climate.wind ?? 0, fronts?.wind ?? 0);
  // Venus: under 1 m/s at the ground, ~100 m/s super-rotation at the cloud tops (Pioneer Venus probes)
  if (regime === 'veiled') windSpeed = 0.6 + 99.4 * ramp(0, 65e3, altitude);
  let heading;
  const steer = steering(world, dir, 1.4 * max(4, windSpeed), t, seed);
  if (fronts && fronts.wind > 0) heading = fronts.heading;
  else heading = atan2(steer.east, steer.north);
  let east = sin(heading) * windSpeed,
    north = cos(heading) * windSpeed;
  let precipitation = max(climate.precipitation ?? 0, fronts?.precipitation ?? 0) * (hasRain ? 1 : 0);
  let cover = max(climate.cloud ?? 0, fronts?.cloud ?? 0);
  let humidity = max(climate.humidity ?? 0, fronts?.humidity ?? 0);
  temperature += fronts ? max(-8, min(5, fronts.temperatureDelta)) : 0;
  if (fronts?.storm) {
    out.storms.push({
      kind: 'cyclone', id: `cyclone:${fronts.storm.name}`, name: fronts.storm.name, distance: fronts.distance * 1000,
      radius: fronts.storm.radius * 1000, strength: fronts.strength, eye: fronts.eye, eyewall: fronts.eyewall,
      peakWind: fronts.storm.peakWind, pressure: fronts.pressure,
    });
  }
  if (regime === 'veiled') {
    cover = 1;
    humidity = 0.2;
  }
  let rh = 100 * sat(0.15 + 0.85 * humidity);
  let turbulence = climate.water ? 0.1 : 0.2;

  // Convection: thunderstorms, and on dry worlds the dry cells that make haboobs.
  const chance = convectiveChance(regime, { ...climate, temp: ground, humidity }, front, noon, column);
  const cells = chance > 0 ? cellsNear(world, dir, t, KINDS.thunder, chance, steer, opts.reach ?? 40e3) : [];
  // Astra's precipitation is a potential, 0..1: the top tenth or so of it rains (above 0.8), from
  // drizzle to a steady 7 mm/h under a front (stratiform rain's range).
  let rate = precipitation > 0.8 ? (0.3 + 7 * ramp(0.8, 1, precipitation) ** 2) * column : 0;
  let hail = 0,
    hailStone = 0,
    lightning = 0,
    dustWall = 0;
  const dryCells = regime === 'dry' || humidity < 0.35;
  for (const c of cells) {
    const s = stages(c.phase);
    const strength = c.vigor * (0.6 + 0.4 * ramp(0, 0.2, chance));
    const top = (5 + 9 * strength) * scale; // km
    const core = bell(c.distance, c.core);
    const anvil = bell(c.distance, c.core * 3.2);
    const charge = s.mature * ramp(0.3, 0.6, strength) * (hasRain || regime === 'dry' ? 1 : 0);
    const flashes = flashRate(top, !!climate.water) * charge;
    // the downdraft's outflow spreads as a gust front at ~10 m/s from maturity
    const outflowAge = max(0, c.age - 0.3 * c.life);
    const frontRadius = c.core + 9 * outflowAge;
    const ring = s.mature + s.decay > 0 ? exp(-(((c.distance - frontRadius) / (0.35 * c.core)) ** 2)) : 0;
    const gust = (8 + 20 * strength) * (s.mature + 0.5 * s.decay) * max(ring, core * 0.6);
    if (c.distance > 1) {
      east += (gust * c.east) / c.distance;
      north += (gust * c.north) / c.distance;
    }
    if (dryCells) dustWall = max(dustWall, ring * (s.mature + 0.6 * s.decay) * strength);
    cover = max(cover, s.cloud * max(core, 0.85 * anvil));
    if (hasRain && !dryCells) {
      const cellRate = (8 + 90 * strength * strength) * (s.mature + 0.15 * s.decay) * core * column;
      rate = max(rate, cellRate);
      const updraft = (12 + 40 * strength) * s.mature;
      const stone = hailSize(updraft, g, density * 0.6);
      const freezingLevel = (ground - freezingOf(condensate)) / (lapse * 1000);
      if (stone > 0.005 && freezingLevel < 4.8) {
        hailStone = max(hailStone, stone * core);
        hail = max(hail, 0.45 * ramp(0.005, 0.025, stone) * core * s.mature);
      }
    }
    lightning += flashes * (c.distance < 20e3 ? 1 : 0);
    turbulence = max(turbulence, 0.2 + 0.25 * strength * max(core, anvil) * (s.mature + s.growth * 0.5));
    if (core > 0.02 || anvil > 0.2 || ring > 0.2) {
      out.storms.push({
        kind: dryCells ? 'dry cell' : 'thunderstorm', id: c.id, east: c.east, north: c.north, distance: c.distance,
        radius: c.core, anvil: c.core * 3.2, top: top * 1000, phase: c.phase, stage: s, strength, charge,
        flashRate: flashes, gustFront: frontRadius, drift: c.drift, born: c.born, life: c.life,
      });
    }
  }

  // Regional storms: dust on dry ground, blizzards on frozen ground.
  const uLift = dustThreshold(density, g);
  const dusty = regime === 'dry' || regime === 'lava' || (climate.desert ?? 0) > 0.3 || /dust/i.test(w.regime ?? '');
  const frozen = regime === 'icy' || (climate.snow ?? 0) > 0.3;
  let dustLoad = 0,
    blowing = 0;
  const regional = [];
  if (dusty) regional.push([KINDS.dust, 0.22 * (0.5 + 0.5 * (w.haze ?? 0.5))]);
  if (frozen) regional.push([KINDS.blizzard, 0.3]);
  for (const [kind, share] of regional) {
    const slow = steering(world, dir, 9, t, seed ^ 7);
    for (const c of cellsNear(world, dir, t, kind, share, slow, 0)) {
      const s = stages(c.phase);
      const life = s.growth * (1 - ramp(0.8, 1, c.phase));
      const core = bell(c.distance, c.core) * life;
      if (core < 0.01) continue;
      // a storm's winds: the lifting threshold and beyond, by its vigour
      const lift = kind === KINDS.dust ? uLift : blowingSnowThreshold(ground, density, g);
      const peak = min(Number.isFinite(lift) ? lift * (0.8 + 0.9 * c.vigor) : 0, 60);
      const boost = peak * core;
      // a cyclonic swirl round the centre plus the drift
      const r = max(1, c.distance);
      east += boost * (0.6 * (-c.north / r) + 0.4 * sin(heading));
      north += boost * (0.6 * (c.east / r) + 0.4 * cos(heading));
      turbulence = max(turbulence, 0.25 + 0.15 * core);
      if (kind === KINDS.blizzard && hasRain) rate = max(rate, (0.5 + 2.5 * c.vigor) * core * max(column, 0.3));
      cover = max(cover, 0.95 * core);
      out.storms.push({
        kind: kind === KINDS.dust ? 'dust storm' : 'blizzard', id: c.id, east: c.east, north: c.north,
        distance: c.distance, radius: c.core, phase: c.phase, strength: core, peakWind: peak, drift: c.drift,
        born: c.born, life: c.life,
      });
    }
  }
  const speed = hypot(east, north);
  if (dusty && Number.isFinite(uLift) && speed > uLift) {
    // saltation goes as u*³ (Bagnold 1941): the load grows with (U/Ut)³ − 1
    dustLoad = min(3, 0.02 * ((speed / uLift) ** 3 - 1));
  }
  dustLoad = max(dustLoad, 0.9 * dustWall * (dusty ? 1 : 0.3));
  const uSnow = blowingSnowThreshold(ground, density, g);
  if (frozen && Number.isFinite(uSnow) && speed > uSnow) blowing = min(0.05, 0.0055 * ((speed / uSnow) ** 3 - 1));

  // Ash and volcanic lightning downwind of Astra's own volcanoes.
  let ashLoad = 0,
    ashFall = 0;
  if (regime === 'lava') {
    const vent = nearestVolcano(world, n);
    if (vent) {
      const epoch = Math.floor(t / KINDS.plume.epoch);
      const h = hash(seed, seedOf(vent.id), epoch);
      const active = unit(h) < 0.55;
      const life = KINDS.plume.life[0] + (KINDS.plume.life[1] - KINDS.plume.life[0]) * unit(hash(h, 1));
      const born = epoch * KINDS.plume.epoch + (KINDS.plume.epoch - life) * unit(hash(h, 2));
      const phase = (t - born) / life;
      if (active && phase >= 0 && phase <= 1) {
        const power = (0.4 + 0.6 * unit(hash(h, 3))) * sin(PI * phase) ** 0.5 * (0.75 + 0.25 * timeNoise(h, t, 90));
        const vf = frame(dir);
        const vd = [vent.normal.x - dir[0], vent.normal.y - dir[1], vent.normal.z - dir[2]];
        const ve = -(vd[0] * vf.east[0] + vd[1] * vf.east[1] + vd[2] * vf.east[2]) * R;
        const vn = -(vd[0] * vf.north[0] + vd[1] * vf.north[1] + vd[2] * vf.north[2]) * R;
        // a Gaussian plume (the Briggs spread): downwind x, crosswind y, σy grows with x
        const u = max(1, speed);
        const x = (ve * east + vn * north) / u;
        const y = (ve * north - vn * east) / u;
        const sigma = 2500 + 0.12 * max(0, x);
        const along = x > -3000 ? exp(-max(0, x) / 250e3) : exp(-((x / 3000) ** 2));
        ashLoad = 1.2 * power * along * exp(-0.5 * (y / sigma) ** 2) * (2500 / sigma);
        ashFall = 6 * ashLoad;
        const near = exp(-(((vent.distanceKm * 1000) / 9000) ** 2));
        // Volcanic plumes flash tens to hundreds of times a minute when vigorous
        // (Redoubt 2009: Behnke et al. 2013, JVGR 259, 214–234).
        const flashes = 60 * power * power;
        lightning += flashes * (vent.distanceKm < 20 ? 1 : 0);
        out.storms.push({
          kind: 'eruption', id: `plume:${vent.id}:${epoch}`, east: -ve, north: -vn, distance: vent.distanceKm * 1000,
          radius: sigma, top: (8 + 14 * power) * scale * 1000, phase, strength: power, charge: power * near,
          flashRate: flashes, vent: vent.id, born, life,
        });
      }
    }
  }

  // What falls, and as what.
  const phase = phaseOf(condensate, temperature, rh, fronts ? ramp(0.3, 0.8, front) * ramp(-6, 0, temperature) : 0);
  if (rate > 0) rh = max(rh, 92);
  const below = altitude < (rate > 0 ? 3000 * scale : 0);
  // (under 0.1 mm/h is a trace, not reported: WMO-No. 8's resolution of a gauge)
  const precipRate = below && rate >= 0.1 ? rate : 0;
  out.precip = {
    rate: precipRate, rain: phase.rain * (1 - hail), snow: phase.snow * (1 - hail), sleet: phase.sleet * (1 - hail),
    freezing: phase.freezing * (1 - hail), hail, hailSize: hailStone, condensate,
  };

  // Fog and mist: saturated, light winds; radiation fog at night, advection fog by the sea.
  const spread = (100 - rh) / 5; // °C between air and dew point (Lawrence 2005: ≈ (100 − RH)/5)
  const base = max(0, 125 * spread * scale); // m, Espy's lifted condensation level
  const patch = 0.5 + 0.5 * timeNoise(seed ^ 0xf06, t + 3600 * (dir[0] * 97 + dir[2] * 89), 3 * 3600);
  const calm = ramp(7, 2, speed);
  const night = ramp(0.1, -0.2, noon);
  let lwc = 0;
  if (hasRain && rh > 95) lwc = 0.12 * ramp(95, 99.5, rh) * calm * (0.35 + 0.65 * max(night, climate.water ? 0.8 : 0)) * patch;
  const iceFog = temperature < -30 && rh > 75 && /water/i.test(condensate);
  if (iceFog) lwc = max(lwc, 0.03 * ramp(75, 95, rh) * calm);
  const fogTop = 250 * scale;
  const fogHere = altitude < fogTop ? fogExtinction(lwc) : 0;
  out.fog = {
    kind: !(fogHere > 0) || koschmieder(fogHere) > 5000 ? null : iceFog ? 'ice fog' : koschmieder(fogHere) < 1000 ? 'fog' : 'mist',
    extinction: fogHere, top: fogTop,
  };

  // Clean air and the world's haze (Astra's haze, its column).
  const rayleigh = (0.012e-3 * density) / 1.2;
  const haze = (w.haze ?? 0) * (regime === 'veiled' ? 0.25e-3 : 0.08e-3);
  const liquid = precipRate * (phase.rain + phase.freezing + 0.5 * phase.sleet);
  const solid = precipRate * (phase.snow + 0.5 * phase.sleet);
  const blowingHere = altitude < 300 ? blowing : 0;
  const dustHere = altitude < 1500 * scale ? dustLoad : 0;
  const extinction =
    rayleigh + haze + rainExtinction(liquid) + snowExtinction(solid) + fogHere + blowingHere +
    dustExtinction(dustHere) + dustExtinction(ashLoad * 2);
  out.extinction = extinction;
  out.visibility = koschmieder(extinction);
  out.dust = { load: dustHere, lifting: dustLoad > 0.01, threshold: uLift, wall: dustWall };
  out.ash = { load: ashLoad, fall: ashFall };
  out.blowing = blowingHere;

  out.temperature = temperature;
  out.rh = rh;
  out.cover = sat(cover);
  out.cloudBase = regime === 'veiled' ? 48e3 : rate > 0 ? min(base, 1500 * scale) : base;
  out.cloudTop = out.storms.reduce((m, s) => max(m, s.top ?? 0), cover > 0.05 ? out.cloudBase + 1500 * scale : 0);
  out.wind = {
    east, north, speed, heading: atan2(east, north), turbulence,
    gust: speed * gustFactor(turbulence, 3),
  };
  out.lightning = lightning;

  // The words: what an observer would report (the WMO's present weather).
  const words = out.conditions;
  const v = out.visibility;
  if (out.storms.some((s) => s.kind === 'thunderstorm' && s.charge > 0.05 && s.distance < 20e3)) words.push('thunderstorm');
  if (blowingHere > 0 && speed >= 15.6 && v < 400) words.push('blizzard');
  else if (blowingHere > 0) words.push('blowing snow');
  if (dustHere > 0.01) words.push(v < 200 ? 'severe dust storm' : v < 1000 ? 'dust storm' : 'blowing dust');
  if (ashLoad > 0.005) words.push('ash fall');
  if (lightning > 0 && regime === 'lava') words.push('volcanic lightning');
  if (precipRate > 0) {
    const p = out.precip;
    const top = [['hail', p.hail], ['freezing rain', p.freezing], ['sleet', p.sleet], ['snow', p.snow], ['rain', p.rain]]
      .sort((a, b) => b[1] - a[1])[0][0];
    const heavy = top === 'snow' ? (precipRate > 2.5 ? 'heavy ' : precipRate < 1 ? 'light ' : '') :
      precipRate > 7.6 ? 'heavy ' : precipRate < 2.5 ? 'light ' : '';
    words.push(top === 'rain' && precipRate < 0.5 && !cells.length ? 'drizzle' : heavy + top);
  }
  if (out.fog.kind) words.push(out.fog.kind);
  if (!words.length && cover > 0.85) words.push('overcast');
  return out;
}

// The lightning in [t0, t1): each flash's second, where it is (m east and
// north of dir), its kind and, for a ground stroke, its peak current. Each
// storm's flashes are a Poisson process at its rate, drawn in half-second
// slots from its hash, so every client sees the same flash at the same
// instant. About a quarter to a third of flashes reach the ground over
// land, fewer over the sea; first strokes' peak currents are log-normal
// with a median of 30 kA (Berger, Anderson and Kröninger 1975).
export function strikesBetween(world, dirIn, t0, t1, climate, opts = {}) {
  const within = opts.within ?? 30e3;
  const span = min(t1 - t0, 600);
  if (!(span > 0)) return [];
  const f = forecastAt(world, dirIn, t0 + span / 2, climate, { ...opts, reach: within });
  const out = [];
  const slot = 0.5;
  for (const s of f.storms) {
    if (!(s.flashRate > 0) || s.distance > within + (s.radius ?? 0) * 2) continue;
    const h0 = typeof s.id === 'string' ? seedOf(s.id) : 0;
    const p = (s.flashRate / 60) * slot;
    const cg = s.kind === 'eruption' ? 0.15 : climate?.water ? 0.18 : 0.3;
    for (let k = Math.ceil(t0 / slot); k * slot < t0 + span; k++) {
      const h = hash(h0, k);
      if (unit(h) >= p) continue;
      const tt = k * slot + slot * unit(hash(h, 1));
      const radius = s.kind === 'eruption' ? 2500 : (s.radius ?? 4000) * 1.3;
      // a point in the charged core (Box–Muller), carried with the storm's drift
      const r = radius * sqrt(-2 * log(max(1e-9, unit(hash(h, 2))))) * 0.6;
      const a = 2 * PI * unit(hash(h, 3));
      const dt = tt - (t0 + span / 2);
      const e = s.east + r * cos(a) + (s.drift?.east ?? 0) * dt;
      const nn = s.north + r * sin(a) + (s.drift?.north ?? 0) * dt;
      const ground = unit(hash(h, 4)) < cg;
      const z = sqrt(-2 * log(max(1e-9, unit(hash(h, 5))))) * cos(2 * PI * unit(hash(h, 6)));
      out.push({
        t: tt, east: e, north: nn, distance: hypot(e, nn), storm: s.id,
        kind: s.kind === 'eruption' ? (ground ? 'volcanic ground' : 'volcanic') : ground ? 'cloud to ground' : 'in cloud',
        current: ground ? 30e3 * exp(0.7 * z) : 0,
      });
    }
  }
  out.sort((a, b) => a.t - b.t);
  return out;
}

// The wind this instant: the forecast's mean plus gusts, a smooth series in
// time whose 3 s peaks reach the gust factor's, and the updrafts and
// downdrafts of the storm round you. For the ship and the walker.
export function windAt(world, dirIn, t, climate, opts = {}) {
  const f = opts.forecast ?? forecastAt(world, dirIn, t, climate, opts);
  const { east, north, turbulence, speed } = f.wind;
  const seed = seedOf(world?.id) ^ 0x6a5;
  const sigma = turbulence * max(speed, 0.5);
  const along = 1.2 * timeNoise(seed, t, 4) + 0.5 * timeNoise(seed ^ 1, t, 1.3);
  const across = 0.8 * timeNoise(seed ^ 2, t, 3.1) + 0.35 * timeNoise(seed ^ 3, t, 0.9);
  const heading = atan2(east, north);
  const ue = east + sigma * (along * sin(heading) + across * cos(heading));
  const un = north + sigma * (along * cos(heading) - across * sin(heading));
  let up = 0.5 * sigma * timeNoise(seed ^ 4, t, 2.2);
  for (const s of f.storms) {
    if (s.kind !== 'thunderstorm' && s.kind !== 'dry cell') continue;
    const core = bell(s.distance, s.radius);
    // the mature cell's downdraft under its core, the growing cell's updraft
    up += core * (s.stage.growth * (1 - s.stage.mature) * 8 * s.strength - s.stage.mature * 12 * s.strength);
  }
  return { east: ue, north: un, up, speed: hypot(ue, un), mean: speed };
}

export const _test = { convectiveChance, heightScale };
