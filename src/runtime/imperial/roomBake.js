// The Star Destroyer's walked rooms take their baked light (src/lib/three/roomLightLoad.js), published under
// `ship-light/rooms/` (`<room>-light.json` and its maps) by the light-bake builder from the rooms' export (scripts/imperial-room-export.mjs).
// The six rooms the export takes; the training room is the saber lane's and the map's deck is the map's. Until
// a room's sheet is published, or when it was baked from the room as it no longer is, the room draws as before.
import { assetUrl } from '../../lib/assetBase';
import { bakeRoom } from '../../lib/three/roomLightLoad';

export const BAKED = Object.freeze(['bridge', 'corridor', 'hangar', 'gunnery', 'control', 'lift']);
export const FOLDER = 'ship-light/rooms';

export function bakeTourRoom(id, root, level, { invalidate = () => {}, bake = bakeRoom } = {}) {
  if (!BAKED.includes(id) || !root) return Promise.resolve(null);
  return bake({ room: id, folder: FOLDER, root, level, url: (p) => assetUrl(p) })
    .then((got) => {
      // (in development, what the room took, for scripts/imperial-room-export.mjs --check to read)
      if (import.meta.env?.DEV) (globalThis.__roomLight ??= {})[id] = got && { size: got.size, meshes: got.meshes, refused: got.refused };
      if (got?.meshes) invalidate();
      return got;
    })
    .catch(() => null);
}
