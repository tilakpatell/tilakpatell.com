// A warm light's colour toned toward white: a room lit by lamps reads as
// lamplight on stone, not as orange, once nothing greys it by the hour.
//
//   warmToward(hex, k) → THREE.Color: a warm colour (its hue orange to yellow) k of the way to the grey of its own
//     brightness, so it lights no dimmer; a coloured light (a cauldron's green, a dome's blue) as it is

import * as THREE from 'three';

export function warmToward(hex, k = 0) {
  const c = new THREE.Color(hex);
  if (!k) return c;
  const hsl = c.getHSL({});
  if (hsl.h > 0.17 && hsl.h < 0.95) return c;
  const y = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  return c.lerp(new THREE.Color(y, y, y), k);
}
