// Local weather on generated planets. The sky and particles share one
// climate sample. Only the current fall is drawn, using the galaxy's
// weather box. Authored worlds keep their own skies.
//
// An event's fall still reads its weather by the planet's type
// (eventTables.js's `weatherOf`), its own draw over this one while it plays.
//
//   FALL → each fall's count and size (or streak length) over the flight's box
//   FALLS → the fall each kind of a description's weather is
//   weatherOf(spec) → { kind, box, count, size?, len? } | null (none, or an authored planet)
//   fallColour(kind, day) → '#rrggbb' | null: what falls, in the light of the hour (day 0…1,
//     ./skyLook.js's): snow under the moons is not the white it is at noon. null by day, and
//     for what glows of itself (spores), which keep the galaxy's own colour
//   createPlanetWeather(root, spec, { small, level, epoch }) → { update(t, camera, ground, height, origin, lights) → climate,
//     precip, dispose() } | null. On a generated planet the sample is the forecast's (./forecastLocal.js:
//     what falls and as what, visibility, the storms round the ship) and what falls is ./precip.js's,
//     lit by `lights` ({ sun, hemi }, the scene's). `epoch`: J2000 seconds at the flight clock's
//     zero, the wall clock's by default, so pilots over the same ground share the storm.
//   skyOf(spec) → null | { clouds: { cover, colour, drift }, rings: { tilt (the latitude
//     they're seen from), yaw (the way north), colour } | null, moons: [{ dir, size, colour }] }

import { climateAt } from '../../../lib/land/flight/astraClimate';
import { chartOf } from '../../../lib/land/flight/sphere';
import { sphereField } from '../../../lib/land/flight/sphereField';
import { createWeather } from '../../galaxy/shared/weather';
import { noonOf, skyLookOf } from './skyLook';
import { starOf } from './star';
import { epochOf, localForecast, localStrikes, sampleOf, worldOf } from './forecastLocal';
import { createLightning } from './lightning';
import { createDustWall } from './dustWall';
import { createPrecip } from './precip';
import { mixOf } from './precipRules';

// (what hangs in the sky is the sky's own file now, with the hour: ./skyLook.js)
export { skyOf } from './skyLook';

export const FALL = { snow: { count: 4200, size: 0.22 }, sand: { count: 2600, size: 0.12 }, rain: { count: 3200, len: 0.05 }, ash: { count: 2600, size: 0.18 }, motes: { count: 1200, size: 0.12 }, spray: { count: 2000, size: 0.14 } };
export const FALLS = { rain: 'rain', snow: 'snow', dust: 'sand', ash: 'ash', spores: 'motes' };
const BOX = [220, 110, 220]; // m round the camera, as an event's fall

export function weatherOf(spec) {
  const w = spec?.weather;
  const kind = w && FALLS[w.kind];
  if (!kind) return null;
  const amount = Math.max(0, Math.min(1, Number(w.amount) || 0));
  const f = FALL[kind];
  return { kind, box: [...BOX], ...f, count: Math.round(f.count * (0.4 + 0.6 * amount)) };
}

// each fall's colour by day (the galaxy's own, surface/weather.js), for the night to dim
const LIT = { snow: '#ffffff', sand: '#f0dcb0', rain: '#b8cde6', ash: '#5a5450', spray: '#e6f2ff' };
const NIGHT_FALL = [0.2, 0.24, 0.34]; // what the moons leave of it

export function fallColour(kind, day = 1) {
  const lit = LIT[kind];
  if (!lit || day >= 1) return null;
  const k = Math.max(0, day);
  return `#${[1, 3, 5].map((i, c) => Math.round(parseInt(lit.slice(i, i + 2), 16) * (NIGHT_FALL[c] + (1 - NIGHT_FALL[c]) * k)).toString(16).padStart(2, '0')).join('')}`;
}

export function createPlanetWeather(root, spec, { small = false, level = small ? 'low' : 'high', epoch = epochOf(Date.now()) } = {}) {
  if (spec.astra?.air === 0) return null;
  const fall = weatherOf(spec);
  const chart = spec.astra && spec.round && chartOf(spec.round.at, spec.round.radius);
  if (!fall && !chart) return null;
  const star = starOf(spec);
  const sun = star && noonOf(spec);
  const day = skyLookOf(spec, { star })?.hour.day ?? 1;
  const field = chart && sphereField(spec);
  const sea = spec.water?.level ?? -Infinity;
  const seaAt = (n) => field.heightAt(n) < sea;
  const layers = new Map();
  function layer(kind) {
    if (layers.has(kind)) return layers.get(kind);
    const color = fallColour(kind, day);
    const row = !chart ? fall : { kind, box: BOX, ...FALL[kind] };
    const w = createWeather({ weather: [color ? { ...row, color } : row] }, { small });
    root.add(w.group);
    layers.set(kind, w);
    return w;
  }
  let active = fall && layer(fall.kind);
  // what falls on a generated planet with air, from the forecast: ./precip.js
  const world = chart && worldOf(spec);
  const precip = world && createPrecip(root, { level, density: 1.225 * (spec.astra.pressure ?? 1), gravity: spec.astra.gravity ?? 9.81 });
  const lightning = world && createLightning(root);
  const walls = world && createDustWall(root);
  // the flashes the forecast strikes, fetched two seconds ahead, kept where they struck (chart metres)
  let flashes = [], ahead = -Infinity, flashAt = [0, 0], flashDir = null, flashOpts = null;
  let forced = null, called = [], haboob = null;
  let sample, sampled = -Infinity, last = 0, dx = 0, dz = 0;
  return {
    update(t, camera, ground, height, origin = [0, 0, 0], lights = {}) {
      if (!chart) return active.update(t, camera, ground, height);
      // Sample the actual sphere rather than a streamed tile whose level
      // changes as the ship approaches. The camera is relative to origin.
      if (t < sampled || t - sampled >= .125) {
        const p = camera.position;
        const n = chart.toDir(p.x + origin[0], p.z + origin[2]);
        const { h, moist } = field.groundAt(n);
        const local = chartOf(n, spec.round.radius);
        const upwind = spec.round.radius * (Math.abs(n[1]) < .49 ? 1 : -1);
        const ridge = Math.max(0, field.heightAt(local.toDir(.009 * upwind, 0)), field.heightAt(local.toDir(.026 * upwind, 0)));
        const altitude = p.y + origin[1] - Math.max(h, sea);
        sample = climateAt(spec.astra, n, { time: t, sun, h, altitude, moist, water: h < sea, ridge, weather: spec.weather, seaAt });
        // (a world's spores keep their own draw; every other fall, dust and ash too, is the forecast's)
        const own = spec.weather?.kind === 'spores' && sample?.kind === 'spores';
        // (the checks' pictures set the climate the forecast is made from: `force`, below)
        if (sample && forced) sample = { ...sample, ...forced };
        if (world && sample && !own) sample = sampleOf(localForecast(spec, n, epoch + t, sample, { world, altitude, sun, water: h < sea, moist }), sample);
        sampled = t;
        flashDir = n;
        flashOpts = { world, altitude, water: h < sea };
        flashAt = [p.x + origin[0], p.z + origin[2]];
        if (active) active.group.visible = false;
        const kind = FALLS[sample?.kind];
        active = kind && (!precip || own) ? layer(kind) : null;
      }
      const dt = Math.max(0, t - last);
      last = t;
      if (!sample) return null;
      if (lightning && sample.forecast) {
        const T = epoch + t;
        if (T < ahead - 4) ahead = -Infinity; // (the clock went back: the shots' hold)
        if (T >= ahead - 0.5) {
          const from = Math.max(T, ahead);
          flashes = flashes.filter((f) => f.t > T - 1 && !f.called)
            .concat(called.filter((f) => f.t > T - 1), localStrikes(spec, flashDir, from, from + 2, sample, flashOpts).map((f) => ({ ...f, x: flashAt[0] + f.east, z: flashAt[1] - f.north })));
          ahead = from + 2;
        }
        const place = (east, north) => {
          const f = flashes.find((q) => q.east === east && q.north === north);
          const x = (f ? f.x : flashAt[0] + east) - origin[0], z = (f ? f.z : flashAt[1] - north) - origin[2];
          return [x, ground ? ground(x, z) : 0, z];
        };
        const cloudBase = Math.min(3000, Math.max(400, sample.forecast.cloudBase || 1500));
        const pixel = (2 * Math.tan(((camera.fov ?? 60) * Math.PI) / 360)) / height;
        sample.flash = lightning.update(T, flashes, { place, cloudBase, pixel, sun: lights.sun?.intensity ?? 3 });
      }
      if (walls) {
        const place = (east, north) => {
          const x = flashAt[0] + east - origin[0], z = flashAt[1] - north - origin[2];
          return [x, ground ? ground(x, z) : 0, z];
        };
        const storms = (sample.storms ?? []).concat(haboob ? [{ ...haboob, gustFront: haboob.gustFront + 9 * (t - haboob.t) }] : []);
        walls.update(storms, { place, sun: lights.sun, hemi: lights.hemi, dt });
      }
      precip?.update(sample.forecast ? mixOf(sample) : null, {
        dt, camera, origin, viewportH: height, sun: lights.sun, hemi: lights.hemi, flash: sample.flash ?? 0,
        wind: [sample.wind * Math.sin(sample.heading), sample.wind * Math.cos(sample.heading)],
      });
      // The shared particle shader multiplies uDrop by elapsed seconds.
      // Integrate the wind before dividing by time so gusts never move
      // particles retroactively by the whole duration of the flight.
      dx += dt * .71 * sample.wind * Math.sin(sample.heading);
      dz -= dt * .71 * sample.wind * Math.cos(sample.heading);
      if (active) {
        active.group.visible = sample.strength > .002;
        active.gust = sample.strength;
        const drop = active.group.children[0].material.uniforms.uDrop.value;
        drop.x = dx / Math.max(.001, t);
        drop.z = dz / Math.max(.001, t);
        active.update(t, camera, ground, height);
      }
      return sample;
    },
    precip,
    lightning,
    // (for the checks: the climate the forecast is made from, pinned — { temp, precipitation,
    // humidity, cloud, wind, heading }, null to let go — and a ground flash called now at
    // metres east and north of the camera)
    force(climate) {
      forced = climate ? { ...climate } : null;
      sampled = -Infinity;
    },
    // (and a haboob's wall, its gust front's centre at metres east and north, spreading from `radius`)
    haboob(east = 0, north = 4000, radius = 2500) {
      haboob = east == null ? null : { kind: 'dry cell', id: 'called', east, north, gustFront: radius, t: last, strength: 0.9, stage: { growth: 1, mature: 1, decay: 0 } };
    },
    strike(east = 1500, north = 800) {
      const T = epoch + last;
      called = called.filter((f) => f.t > T - 1).concat({ t: T + 0.05, east, north, distance: Math.hypot(east, north), kind: 'cloud to ground', current: 3e4, called: true, x: flashAt[0] + east, z: flashAt[1] - north });
      ahead = -Infinity;
    },
    dispose() {
      precip?.dispose();
      lightning?.dispose();
      walls?.dispose();
      for (const w of layers.values()) {
        w.group.removeFromParent();
        w.dispose();
      }
      layers.clear();
    },
  };
}
