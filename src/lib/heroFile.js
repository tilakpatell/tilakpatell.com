// Both sizes face +z and carry the same paint. The fleet shares the smaller
// file with the pilot. Its distant copy has the colours baked into one mesh.
export const FULL = '/models/universe/arrivals/falcon.glb';
export const SMALL = '/models/universe/arrivals/falcon-sm.glb';
export const FLEET_FALCON = SMALL;
export const FAR_FALCON = '/models/galaxy/lod/falcon.glb';

// The RV's finest level, <name>.hq.glb beside <name>.glb: the same model with every map as it
// was painted (8,192), for ultra alone; high takes the plain file (4,096) and the shared loader
// gives mid and low its lighter cut (1,024). docs/assets/rv.md has what each costs on the card.
export const finest = (file, level) => (level === 'ultra' && file ? file.replace(/\.glb$/, '.hq.glb') : file);

// The X-wing's the same way (scripts/xwing-layers.mjs): xwing.hq.glb has its baked normal, occlusion
// and metal-rough maps at 4,096 for ultra, xwing.glb the same at 2,048 for high; mid and low fetch
// its light cut (lib/three/lighter.js), which has none.
export function heroFile(kind, file, level) {
  if (kind === 'rv' || kind === 'xwing') return finest(file, level);
  if (kind !== 'falcon') return file;
  return level === 'high' || level === 'ultra' ? FULL : SMALL;
}
