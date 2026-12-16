// Both the orbital chart and the flight map see Astra's sea at the datum.
// Its height field returns the surface there, so zero is water too.
// Paint the lowlands and peaks with the world's own palette, over kilometres
// on a planet and proportionately less on a small moon (terrain.js).
import { byteOf, linearOf } from '../../colour.js';

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// A wet world's tint belongs to its ocean. Take the forest, savanna and
// alpine rock colours from Astra's terrain shader, averaged over the grain.
function landOf(spec) {
  const { k, seed, climate } = spec.hosted;
  if (k !== 1) return { low: linearOf(spec.palette.low), high: linearOf(spec.palette.high) };
  const season = seed * 1.037;
  const t = climate > 0 ? Math.min(1, Math.max(0, (climate - 182) / 145)) : 0.5;
  const low = spec.flora
    ? mix([0.014, 0.067, 0.043], [0.054, 0.112, 0.027], season - Math.floor(season))
    : mix([0.074, 0.139, 0.059], [0.197, 0.151, 0.049], t * t * (3 - 2 * t));
  return { low, high: [0.237, 0.194, 0.142] };
}

const colours = new WeakMap();
export function hostedMapColour(spec, h) {
  let look = colours.get(spec);
  if (!look) {
    const range = Math.min(2500, 0.01 * spec.round.radius);
    look = {
      ...landOf(spec),
      sea: spec.water && linearOf(spec.water.colour ?? spec.palette.deep ?? spec.palette.low).map(byteOf),
      base: spec.water ? spec.water.level : -range,
      range: spec.water ? range : range * 2,
    };
    colours.set(spec, look);
  }
  if (look.sea && h <= look.base) return { rgb: look.sea, water: true };
  const t = Math.max(0, Math.min(1, (h - look.base) / look.range));
  return { rgb: look.low.map((v, i) => byteOf(v + t * (look.high[i] - v))), water: false };
}
