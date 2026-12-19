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
import { isDestroyer, loadDestroyer } from '../../lib/three/destroyer';
import { dressShip } from '../../lib/three/shipLook';

export const AGAIN = [1500, 6000]; // ms before the second and the third try

export function heroFile(kind, file, level) {
  // The fleet’s key. For a close view loadDestroyer tries the textured cut before Low’s silhouette.
  if (kind === 'destroyer') return imperialHull(kind, 'near', level ?? detailLevel()).url;
  if (kind === 'tieadvanced' || kind === 'tie' || kind === 'interceptor') return imperialHull(kind, 'near', level ?? detailLevel())?.url ?? null;
  return fileAt(kind, file, level ?? (kind === 'falcon' || kind === 'rv' ? detailLevel() : undefined));
}

const pause = (ms) => new Promise((done) => setTimeout(done, ms));

async function falcon(file) {
  let model = await loadGLTF(file);
  if (!model && file === FULL) model = await loadGLTF(SMALL);
  return model ?? loadGLTF(FAR_FALCON);
}

// Each caller gets its own paint, with the geometry and maps shared as usual.
// `plate`: the Star Destroyer's paint layer (lib/three/hullSurface.js's plateHull), handed in by a scene on the
// classic renderer; this file is reached by node scenes, which may reach no GLSL.
export async function loadHeroModel(file, { wait = pause, plate = null, turrets = false, white = null } = {}) {
  if (isDestroyer(file)) return loadDestroyer(file, { plate, turrets, white });
  if (file !== FULL && file !== SMALL) {
    const model = await loadGLTF(file);
    return model && dressShip(cloneScene(model));
  }
  let model = await falcon(file);
  for (const ms of AGAIN) {
    if (model) break;
    await wait(ms);
    model = await falcon(file);
  }
  return model && dressShip(cloneScene(model));
}
