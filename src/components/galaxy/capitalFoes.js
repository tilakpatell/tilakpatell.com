// Who a flown capital ship fights, lent to the scene that fights it (the Star Destroyer's stations,
// src/runtime/imperial/capital/): a side of one of the galaxy's own battles (./battles.js's
// templates: its flagship, its escorts, its fighters) with each kind's true length
// (src/data/hulls.js), and each kind's own model as the galaxy draws it (./models.js's file,
// finished by finishShip), fitted bow to −z and a unit long, so the scene scales it to its metres.
// Nothing is invented here: no kind, no length, no model.
//
//   foeSide(system = 'tatooine', { war = 'gcw', side = 'light' }) → { name, ships: [{ kind, metres, name }], fighters: [{ kind, metres }] }
//     kinds with no model or no length are left out
//   loadFoe(kind) → Promise<Object3D | null>   a copy of its own, bow −z, 1 long

import { Box3, Group, Vector3 } from 'three';
import { HULLS } from '../../data/hulls';
import { cloneScene, loadGLTF } from '../../lib/three/gltfCache';
import { dressShip } from '../../lib/three/shipLook';
import { templateFor } from './battles';
import { finishShip, MODELS } from './models';

const known = (kind) => Boolean(MODELS[kind]?.url && HULLS[kind]?.metres);

export function foeSide(system = 'tatooine', { war = 'gcw', side = 'light' } = {}) {
  const t = templateFor(system, war);
  const line = t[side] ?? {};
  const ships = [line.flagship, ...(line.escorts ?? [])].filter((s) => s && known(s.kind)).map((s) => ({ kind: s.kind, metres: HULLS[s.kind].metres, name: s.name ?? null }));
  const fighters = (t.fighters?.[side] ?? []).filter((f) => known(f.kind)).map((f) => ({ kind: f.kind, metres: HULLS[f.kind].metres }));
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
