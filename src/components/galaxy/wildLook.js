// Resolve only the bodies being drawn. The atlas keeps a system id, type
// and optional moon index. Numeric suffixes give siblings distinct colour
// slots and the parent id keeps them the same age in Astra.
import { hash64 } from '../../lib/space/hash64.js';
import { planetLook } from '../../lib/space/planetLook.js';

export function wildLook({ wild, type, moon }) {
  const host = `${wild.toLowerCase()}:0`;
  const parent = moon === undefined ? null : host;
  const id = parent ? `${host}:${moon}` : host;
  const seed = String(hash64('galaxy', id));
  const look = planetLook({ id, seed, parent, type: type === 'city' ? 'forest' : type });
  if (type !== 'city') return look;

  // A world-city has its own illuminated street shader. Give it the rock,
  // sky, weather and relief of the temperate planet under the city.
  const { pal, p, clouds, atmo } = look;
  return {
    ...look,
    family: 'city', flags: [], bump: 0.01, swatch: pal.rock,
    pal: { steel: pal.rock, brown: pal.beach, dark: pal.deep, plaza: pal.snow, warm: atmo.sunset, white: clouds.color },
    p: { lights: 1.4 + p.mountains, grid: p.scale / 2.5, districts: 0.6 + p.mountains * 0.4, plazas: 0.5 + p.forest * 0.4 },
  };
}
