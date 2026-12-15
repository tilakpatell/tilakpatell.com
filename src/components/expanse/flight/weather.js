// Local weather on generated planets. The sky and particles share one
// climate sample. Only the current fall is drawn, using the galaxy's
// weather box. Authored worlds keep their own skies. The wind in the sample
// is Astra's own (lib/space/world.js's windOf, on the planet at its real
// size, at the eye's height): the site's own climate gives only the fall.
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
//   createPlanetWeather(root, spec, { small }) → { update(t, camera, ground, height, origin) → climate, dispose() } | null
//   skyOf(spec) → null | { clouds: { cover, colour, drift }, rings: { tilt (the latitude
//     they're seen from), yaw (the way north), colour } | null, moons: [{ dir, size, colour }] }

import { climateAt } from '../../../lib/land/flight/astraClimate';
import { profileWorld, windOf } from '../../../lib/space/world';
import { chartOf } from '../../../lib/land/flight/sphere';
import { sphereField } from '../../../lib/land/flight/sphereField';
import { createWeather } from '../../galaxy/shared/weather';
import { noonOf, skyLookOf } from './skyLook';
import { starOf } from './star';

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

export function createPlanetWeather(root, spec, { small = false } = {}) {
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
  let sample, sampled = -Infinity, last = 0, dx = 0, dz = 0;
  const world = profileWorld(spec.astra);
  return {
    update(t, camera, ground, height, origin = [0, 0, 0]) {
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
        // (the wind is Astra's own, at the planet's real size and at the camera's height over the ground:
        // lib/space/world.js's windOf; the fall's kind and strength are this weather's until the switch)
        if (sample && world) sample = { ...sample, wind: windOf(world, n, { height: Math.max(10, altitude), dayNumber: t / 86400 }).speed };
        sampled = t;
        if (active) active.group.visible = false;
        const kind = FALLS[sample?.kind];
        active = kind && layer(kind);
      }
      const dt = Math.max(0, t - last);
      last = t;
      if (!sample) return null;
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
    dispose() {
      for (const w of layers.values()) {
        w.group.removeFromParent();
        w.dispose();
      }
      layers.clear();
    },
  };
}
