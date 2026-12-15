// Who a flown capital ship fights, lent to the scene that fights it (the Star Destroyer's stations,
// src/runtime/imperial/capital/): a side of one of the galaxy's own battles (./battles.js's
// templates: its flagship, its escorts, its fighters) with each kind's true length
// (src/data/hulls.js), and each kind's own model as the galaxy draws it (./models.js's file,
// finished by finishShip), fitted bow to −z and a unit long, so the scene scales it to its metres.
// Nothing is invented here: no kind, no length, no model.
//
//   foeSide(system = 'tatooine', { war = 'gcw', side = 'light' }) → { name, ships: [{ kind, metres, name, guns, fire }], fighters: [{ kind, metres, fire }] }
//     kinds with no model or no length are left out; `guns`: the ship's own mounts where its model
//     has its guns (./capitalHardpoints.js), `fire`: whose its bolts are ('rebel', 'empire', 'republic', 'separatist')
//   loadFoe(kind) → Promise<Object3D | null>   a copy of its own, bow −z, 1 long

import { Box3, Group, Vector3 } from 'three';
import { HULLS } from '../../data/hulls';
import { cloneScene, loadGLTF } from '../../lib/three/gltfCache';
import { dressShip } from '../../lib/three/shipLook';
import { templateFor } from './battles';
import { gunsOf } from './capitalHardpoints';
import { finishShip, MODELS } from './models';

// a kind's true length: the hull table's, or the battles' own where that table has none
// (./battles.js's SIZE, in metres as written there)
export const BATTLE_METRES = Object.freeze({ venator: 1137, acclamator: 752, munificent: 825, providence: 1088, lucrehulk: 3170, interdictor: 600, hammerhead: 315 });
export const metresOf = (kind) => HULLS[kind]?.metres ?? BATTLE_METRES[kind] ?? null;
// whose fire a kind's is, for its bolts' colour
export const FIRE = Object.freeze({ venator: 'republic', acclamator: 'republic', lucrehulk: 'separatist', munificent: 'separatist', providence: 'separatist', destroyer: 'empire', lightcruiser: 'empire', gozanti: 'empire', interdictor: 'empire' });
export const fireOf = (kind) => FIRE[kind] ?? 'rebel';

const known = (kind) => Boolean(MODELS[kind]?.url && metresOf(kind));

export function foeSide(system = 'tatooine', { war = 'gcw', side = 'light' } = {}) {
  const t = templateFor(system, war);
  const line = t[side] ?? {};
  const ships = [line.flagship, ...(line.escorts ?? [])].filter((s) => s && known(s.kind)).map((s) => ({ kind: s.kind, metres: metresOf(s.kind), name: s.name ?? null, guns: gunsOf(s.kind), fire: fireOf(s.kind) }));
  const fighters = (t.fighters?.[side] ?? []).filter((f) => known(f.kind)).map((f) => ({ kind: f.kind, metres: metresOf(f.kind), fire: line.flagship ? fireOf(line.flagship.kind) : 'rebel' }));
  return { name: t.name, ships, fighters };
}

export async function loadFoe(kind) {
  const def = MODELS[kind];
  if (!def?.url) return null;
  const file = await loadGLTF(def.url);
  if (!file) return null;
  const model = dressShip(cloneScene(file));
  await finishShip(kind, model);
  // the file's bow to +z as the galaxy's table says, then about to −z, the capital scene's bow
  model.rotation.y = (def.nose ?? 0) + Math.PI;
  const holder = new Group();
  holder.add(model);
  holder.updateMatrixWorld(true);
  const box = new Box3().setFromObject(holder);
  const size = box.getSize(new Vector3());
  const k = 1 / Math.max(1e-6, size.z);
  model.position.sub(box.getCenter(new Vector3()));
  const fitted = new Group();
  fitted.add(holder);
  holder.scale.setScalar(k);
  return fitted;
}
