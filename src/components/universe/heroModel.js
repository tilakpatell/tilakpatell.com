// When a Falcon cannot be fetched or decoded, step down to the next smaller
// file. The fleet’s single-mesh distant copy is the last one to try.
// The cutscene worker takes its detail from the map that sent it.
import { detailLevel } from '../../lib/detail';
import { FAR_FALCON, FULL, SMALL, heroFile as fileAt } from '../../lib/heroFile';
import { cloneScene, loadGLTF } from '../../lib/three/gltfCache';

export function heroFile(kind, file, level) {
  return fileAt(kind, file, level ?? (kind === 'falcon' ? detailLevel() : undefined));
}

// Each caller gets its own paint, with the geometry and maps shared as usual.
export async function loadHeroModel(file) {
  let model = await loadGLTF(file);
  if (!model && file === FULL) model = await loadGLTF(SMALL);
  if (!model && (file === FULL || file === SMALL)) model = await loadGLTF(FAR_FALCON);
  return model && cloneScene(model);
}
