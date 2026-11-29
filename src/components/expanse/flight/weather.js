// A generated planet's standing weather and what's in its sky, from its
// description (lib/space/variety.js's `weather` and `sky`): its rain, snow,
// dust, ash or spores falling round the camera all the while, through the
// galaxy's own weather (one box of points or streaks riding with the camera,
// as an event's fall is: ./eventPlays.js), and the clouds, rings and moons
// the sky dome draws (./scene.js's skyDome). The fifty roster planets have
// neither field, so they get no weather and keep the sky they had.
//
// An event's fall still reads its weather by the planet's type
// (eventTables.js's `weatherOf`), its own draw over this one while it plays.
//
//   FALL → each fall's count and size (or streak length) over the flight's box
//   FALLS → the fall each kind of a description's weather is
//   weatherOf(spec) → { kind, box, count, size?, len? } | null (none, or the fifty)
//   createPlanetWeather(root, spec, { small }) → { update(t, camera, ground, height), dispose() } | null
//   skyOf(spec) → null | { clouds: { cover, colour, drift }, rings: { tilt (the latitude
//     they're seen from), yaw (the way north), colour } | null, moons: [{ dir, size, colour }] }

import { seeded } from '../../../lib/seeded';
import { createWeather } from '../../galaxy/shared/weather';

export const FALL = { snow: { count: 4200, size: 0.22 }, sand: { count: 2600, size: 0.12 }, rain: { count: 3200, len: 0.05 }, ash: { count: 2600, size: 0.18 }, motes: { count: 1200, size: 0.12 }, spray: { count: 2000, size: 0.14 } };
export const FALLS = { rain: 'rain', snow: 'snow', dust: 'sand', ash: 'ash', spores: 'motes' };
const BOX = [220, 110, 220]; // m round the camera, as an event's fall
const SKY_SALT = 0x5ca1ab1e; // the sky's own stream of the planet's seed
const DEG = Math.PI / 180;

export function weatherOf(spec) {
  const w = spec?.weather;
  const kind = w && FALLS[w.kind];
  if (!kind) return null;
  const amount = Math.max(0, Math.min(1, Number(w.amount) || 0));
  const f = FALL[kind];
  return { kind, box: [...BOX], ...f, count: Math.round(f.count * (0.4 + 0.6 * amount)) };
}

export function createPlanetWeather(root, spec, { small = false } = {}) {
  const fall = weatherOf(spec);
  if (!fall) return null;
  const w = createWeather({ weather: [fall] }, { small });
  root.add(w.group);
  return {
    update: (t, camera, ground, height) => w.update(t, camera, ground, height),
    dispose() {
      w.group.removeFromParent();
      w.dispose();
    },
  };
}

export function skyOf(spec) {
  const sky = spec?.sky;
  if (!sky) return null;
  const rnd = seeded((spec.seed ?? 0) ^ SKY_SALT);
  const between = (a, b) => a + (b - a) * rnd();
  // (drawn in this order whatever the sky has, so a moon's place never moves with its rings)
  const ring = { tilt: between(0.25, 0.6), yaw: between(0, Math.PI * 2) };
  const moons = Array.from({ length: Math.max(0, Math.min(3, sky.moons ?? 0)) }, () => {
    const up = between(15, 60) * DEG;
    const round = between(0, Math.PI * 2);
    return { dir: [Math.cos(up) * Math.cos(round), Math.sin(up), Math.cos(up) * Math.sin(round)], size: between(0.03, 0.07), colour: spec.palette.rock };
  });
  return {
    clouds: { cover: sky.clouds, colour: sky.cloudColour, drift: 0.004 },
    rings: sky.rings ? { ...ring, colour: spec.palette.high } : null,
    moons,
  };
}
