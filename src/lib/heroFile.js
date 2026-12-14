// Both sizes face +z and carry the same paint. The fleet shares the smaller
// file with the pilot. Its distant copy has the colours baked into one mesh.
export const FULL = '/models/universe/arrivals/falcon.glb';
export const SMALL = '/models/universe/arrivals/falcon-sm.glb';
export const FLEET_FALCON = SMALL;
export const FAR_FALCON = '/models/galaxy/lod/falcon.glb';

export function heroFile(kind, file, level) {
  if (kind !== 'falcon') return file;
  return level === 'high' || level === 'ultra' ? FULL : SMALL;
}
