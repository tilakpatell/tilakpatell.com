// The Earth's maps, as the site keeps them (public/textures/earth/): the
// Blue Marble's day and the Black Marble's lights at 8,192 × 4,096, the
// clouds, the land's relief (its slopes, east and north in red and green)
// and the seas at 4,096 × 2,048, each with a `-sm` copy at half that for a
// smaller budget. Two worlds draw them: the Earth (components/earth/scene.js)
// and the Doomsday page's incursion (components/avengers/incursion/scene.js),
// so where they live and how they are named is said once, here.
//
//   EARTH_MAPS → the names
//   earthMap(name, small) → its address

export const EARTH_MAPS = Object.freeze(['day', 'night', 'clouds', 'relief', 'water']);
const BASE = '/textures/earth/';

export function earthMap(name, small = false) {
  if (!EARTH_MAPS.includes(name)) throw new Error(`no Earth map ${name}`);
  return `${BASE}${name}${small ? '-sm' : ''}.webp`;
}
