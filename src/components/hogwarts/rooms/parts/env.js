// What the metal in a room reflects: the gold plates and goblets, the brass
// of the hourglasses, the iron, the glass. A metal with nothing to reflect is
// black; the room’s own light is a few hundred candles and a fire, so the
// reflection is made from a little scene of that (a dark warm box, warm
// spots high up where the candles float, the cold windows down the sides)
// and prefiltered once a room. Worn per material, so the world’s own sky
// reflection outside is never touched. The room and the wearing are
// lib/three/light/wornEnv.js’s, shared with the village’s street.
//
//   roomEnv(renderer, { warm, windows, walls }) → Promise<texture | null>  (its dispose() frees the target it was made in)
//   wearEnv(materials, texture, k) → how many took it

import { PMREMGenerator } from 'three/webgpu';
import { bakeEnv, roomScene, wearEnv } from '../../../../lib/three/light/wornEnv';

export { wearEnv };

export async function roomEnv(renderer, colours = {}) {
  if (!renderer) return null;
  const room = roomScene(colours);
  try {
    return bakeEnv(renderer, room.scene, { PMREMGenerator });
  } finally {
    room.dispose();
  }
}
