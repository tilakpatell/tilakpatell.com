// When a Falcon cannot be fetched or decoded, step down to the next smaller
// file. The fleet’s single-mesh distant copy is the last one to try, and a
// Falcon none of them brought is asked for again after each of AGAIN’s
// pauses, so the hull built in code (hulls.js) stands in for as long as the
// loading takes and no longer: only a device that stays offline keeps it.
// The cutscene worker takes its detail from the map that sent it.
import { detailLevel } from '../../lib/detail';
import { FAR_FALCON, FULL, SMALL, heroFile as fileAt } from '../../lib/heroFile';
import { cloneScene, loadGLTF } from '../../lib/three/gltfCache';
import { imperialHull } from '../../lib/three/imperial';
import { dressShip } from '../../lib/three/shipLook';

export const AGAIN = [1500, 6000]; // ms before the second and the third try

// The player needs the ventral bay, even on Low. The loader can cap
// textures with the identical mesh in .lo.glb. The fleet's distant cut
// has no maps or hangar and is never a substitute for the player's hull.
const DESTROYER = imperialHull('destroyer', 'near', 'high').url;

export function heroFile(kind, file, level) {
  if (kind === 'destroyer') return DESTROYER;
  return fileAt(kind, file, level ?? (kind === 'falcon' || kind === 'rv' ? detailLevel() : undefined));
}

const pause = (ms) => new Promise((done) => setTimeout(done, ms));

async function falcon(file) {
  let model = await loadGLTF(file);
  if (!model && file === FULL) model = await loadGLTF(SMALL);
  return model ?? loadGLTF(FAR_FALCON);
}

// Each caller gets its own paint, with the geometry and maps shared as usual.
export async function loadHeroModel(file, { wait = pause } = {}) {
  const isFalcon = file === FULL || file === SMALL;
  const fetchModel = isFalcon ? falcon : loadGLTF;
  let model = await fetchModel(file);
  if (isFalcon || file === DESTROYER) {
    for (const ms of AGAIN) {
      if (model) break;
      await wait(ms);
      model = await fetchModel(file);
    }
  }
  return model && dressShip(cloneScene(model));
}
