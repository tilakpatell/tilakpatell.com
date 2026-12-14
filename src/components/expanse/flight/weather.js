// A generated planet's standing weather and what's in its sky, from its
// description (lib/space/variety.js's `weather` and `sky`): its rain, snow,
// dust, ash or spores falling round the camera all the while, through the
// galaxy's own weather (one box of points or streaks riding with the camera,
// as an event's fall is: ./eventPlays.js), and the clouds, rings and moons
// the sky dome draws (./skyLook.js's skyOf, drawn by ./sky.js). The fifty roster planets have
// neither field, so they get no weather and keep the sky they had.
//
// An event's fall still reads its weather by the planet's type
// (eventTables.js's `weatherOf`), its own draw over this one while it plays.
//
//   FALL → each fall's count and size (or streak length) over the flight's box
//   FALLS → the fall each kind of a description's weather is
//   weatherOf(spec) → { kind, box, count, size?, len? } | null (none, or the fifty)
//   fallColour(kind, day) → '#rrggbb' | null: what falls, in the light of the hour (day 0…1,
//     ./skyLook.js's): snow under the moons is not the white it is at noon. null by day, and
//     for what glows of itself (spores), which keep the galaxy's own colour
//   createPlanetWeather(root, spec, { small }) → { update(t, camera, ground, height), dispose() } | null
//   skyOf(spec) → null | { clouds: { cover, colour, drift }, rings: { tilt (the latitude
//     they're seen from), yaw (the way north), colour } | null, moons: [{ dir, size, colour }] }

import { createWeather } from '../../galaxy/shared/weather';
import { skyLookOf } from './skyLook';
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
  if (!fall) return null;
  // (in the light of the spot's hour, as the sky is: ./scene.js reads the same look)
  const color = fallColour(fall.kind, skyLookOf(spec, { star: starOf(spec) })?.hour.day ?? 1);
  const w = createWeather({ weather: [color ? { ...fall, color } : fall] }, { small });
  root.add(w.group);
  return {
    update: (t, camera, ground, height) => w.update(t, camera, ground, height),
    dispose() {
      w.group.removeFromParent();
      w.dispose();
    },
  };
}
