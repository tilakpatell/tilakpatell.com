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
//   loadFoe(kind) → Promise<Object3D | null>   a copy of its own, bow −z, 1 long; where its model has its
//     guns, `userData.turrets`: [{ mount (stands at the gun's foot, its y the ship's up), pivot (in the mount:
//     turn it about its y), rest (the way it points as modelled, in the mount's frame), gun (which of
//     gunsOf(kind) it is) }] (splitTurrets)

import { Box3, BufferGeometry, Float32BufferAttribute, Group, Mesh, Quaternion, Vector3 } from 'three';
import { baseOf, piecesOf, restOf } from '../../lib/capital/pieces';
import { HULLS } from '../../data/hulls';
import { partsOf } from '../../lib/combat/shipParts';
import { cloneScene, loadGLTF } from '../../lib/three/gltfCache';
import { dressShip } from '../../lib/three/shipLook';
import { templateFor } from './battles';
import { gunsOf } from './capitalHardpoints';
import { KIT_MOUNTS } from './capitalKitMounts';
import { HARDPOINTS as DESTROYER_HARDPOINTS, TURRET as DESTROYER_TURRET, gunOf, loadTurrets, turretAt } from '../../lib/three/destroyerTurrets';
import { finishShip, MODELS } from './models';

// a kind's true length: the hull table's (src/data/hulls.js, the one table)
export const metresOf = (kind) => HULLS[kind]?.metres ?? null;
// whose fire a kind's is, for its bolts' colour
export const FIRE = Object.freeze({ venator: 'republic', acclamator: 'republic', lucrehulk: 'separatist', munificent: 'separatist', providence: 'separatist', destroyer: 'empire', lightcruiser: 'empire', gozanti: 'empire', interdictor: 'empire' });
export const fireOf = (kind) => FIRE[kind] ?? 'rebel';

const known = (kind) => Boolean(MODELS[kind]?.url && metresOf(kind));
// layLine lays every capital ship by its true beam from shipParts; skip hulls (like executor) with no body row yet
const hasBody = (kind) => Boolean(partsOf(kind)?.parts?.some((p) => p.kind === 'body'));

export function foeSide(system = 'tatooine', { war = 'gcw', side = 'light' } = {}) {
  const t = templateFor(system, war);
  const line = t[side] ?? {};
  const ships = [line.flagship, ...(line.escorts ?? [])].filter((s) => s && known(s.kind) && hasBody(s.kind)).map((s) => ({ kind: s.kind, metres: metresOf(s.kind), name: s.name ?? null, guns: gunsOf(s.kind), fire: fireOf(s.kind) }));
  const fighters = (t.fighters?.[side] ?? []).filter((f) => known(f.kind)).map((f) => ({ kind: f.kind, metres: metresOf(f.kind), fire: line.flagship ? fireOf(line.flagship.kind) : 'rebel' }));
  return { name: t.name, ships, fighters };
}

// A part whose material names a gun, as scripts/capital-hardpoints.mjs reads it.
export const GUN_PART = /turret|cannon|gun(?!ship)|laser|turbo/i;
// the share of a ship's length within which two pieces are one (the script's)
export const JOIN = 0.004;
// the gun parts that turn: a turret, a cannon (a gun's base does not)
export const TURNING = /Turret_|Cannon[A-Z]?_/;

// The model's own turrets made to turn: a mesh that holds several guns as one is drawn instead as
// its separate pieces, the same triangles and the same material, each on a pivot at its own foot that
// turns about the ship's up. The owner's mesh is kept (hidden), nothing of it changed.
// → [{ mount, pivot, rest: [x, 0, z] }]
export function splitTurrets(model, kind) {
  if (!gunsOf(kind)) return [];
  const out = [];
  const meshes = [];
  const scale = new Vector3(), v = new Vector3();
  const world = new Quaternion(), up = new Quaternion(), down = new Quaternion();
  model.updateWorldMatrix(true, true);
  model.traverse((o) => {
    // (the turrets and the cannon themselves, not the bases some files name beside them)
    if (o.isMesh && !Array.isArray(o.material) && TURNING.test(o.material?.name ?? '')) meshes.push(o);
  });
  for (const mesh of meshes) {
    // the ship's up in the mesh's own frame (a file's part may lie any way round): the pieces are told
    // apart, measured and turned in a frame whose y is that up
    mesh.getWorldQuaternion(world);
    v.set(0, 1, 0).applyQuaternion(world.invert()).normalize();
    up.setFromUnitVectors(new Vector3(0, 1, 0), v);
    down.copy(up).invert();
    const pos = mesh.geometry.getAttribute('position');
    const flat = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyQuaternion(down);
      flat.set([v.x, v.y, v.z], i * 3);
    }
    const index = mesh.geometry.index ? Array.from(mesh.geometry.index.array) : null;
    // (the fitted ship is one unit long: its length in the mesh's own units is one over the mesh's scale in the world)
    const pieces = piecesOf(flat, index, JOIN / (mesh.getWorldScale(scale).x || 1));
    if (pieces.length < 2) continue;
    const holder = new Group();
    holder.name = `${mesh.name || 'guns'} (turning)`;
    holder.position.copy(mesh.position);
    holder.quaternion.copy(mesh.quaternion);
    holder.scale.copy(mesh.scale);
    const names = Object.keys(mesh.geometry.attributes);
    for (const piece of pieces) {
      const base = baseOf(piece);
      const own = new Map(piece.vertices.map((id, i) => [id, i]));
      const g = new BufferGeometry();
      for (const name of names) {
        const a = mesh.geometry.getAttribute(name);
        const arr = new Float32Array(piece.vertices.length * a.itemSize);
        const turned = name === 'position' || name === 'normal' || name === 'tangent';
        piece.vertices.forEach((id, i) => {
          if (turned) {
            // (into the up frame; a position about the piece's own foot)
            v.set(a.getX(id), a.getY(id), a.getZ(id)).applyQuaternion(down);
            if (name === 'position') v.set(v.x - base[0], v.y - base[1], v.z - base[2]);
            arr.set([v.x, v.y, v.z], i * a.itemSize);
            if (a.itemSize === 4) arr[i * 4 + 3] = a.getW(id);
          } else for (let k = 0; k < a.itemSize; k++) arr[i * a.itemSize + k] = a.getComponent(id, k);
        });
        g.setAttribute(name, new Float32BufferAttribute(arr, a.itemSize));
      }
      const tris = [];
      const count = index ? index.length : pos.count;
      for (let i = 0; i + 2 < count; i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => (index ? index[i + k] : i + k));
        if (own.has(a) && own.has(b) && own.has(c)) tris.push(own.get(a), own.get(b), own.get(c));
      }
      g.setIndex(tris);
      // the mount stands at the piece's foot, its y the ship's up; the pivot in it turns about that y
      const mount = new Group();
      mount.position.fromArray(base).applyQuaternion(up);
      mount.quaternion.copy(up);
      const pivot = new Group();
      const part = new Mesh(g, mesh.material);
      part.castShadow = mesh.castShadow;
      part.receiveShadow = mesh.receiveShadow;
      pivot.add(part);
      mount.add(pivot);
      holder.add(mount);
      out.push({ mount, pivot, rest: restOf({ min: piece.min.map((x, k) => x - base[k]), max: piece.max.map((x, k) => x - base[k]), centroid: piece.centroid.map((x, k) => x - base[k]) }) });
    }
    mesh.parent.add(holder);
    mesh.visible = false;
  }
  return out;
}

// The site's gun kit (public/models/gen3d/gun-kit-*.glb, its own designs): its gun house's width in its
// file's units (metres, 10 m wide), where its barrels rest (+z), how far they lift (radians, as the
// Destroyer's own: lib/capital/destroyerHardpoints.js's TURRET.pitch), and where its files are
export const KIT = Object.freeze({ width: 10, rest: Object.freeze([0, 0, 1]), pitch: Object.freeze([-0.09, 1.05]), url: (gun) => `/models/gen3d/gun-kit-${gun}.glb` });

// each of a kind's kit mounts with its gun stood on it: { mount, pivot (the gun's `Turret`, turned about y),
// barrels (its `Barrels`, lifted about x), pitch (their limits), rest (its barrels' way, +z), gun (its index in gunsOf(kind)) }
export async function kitTurrets(fitted, kind, load = loadGLTF) {
  const out = [];
  const files = new Map();
  for (const [i, m] of KIT_MOUNTS[kind].entries()) {
    if (!files.has(m.gun)) files.set(m.gun, await load(KIT.url(m.gun)));
    const file = files.get(m.gun);
    if (!file) continue;
    const gun = cloneScene(file);
    gun.scale.setScalar(m.size / KIT.width);
    const mount = new Group();
    mount.name = `kit ${m.gun} ${i}`;
    mount.position.fromArray(m.at);
    mount.add(gun);
    fitted.add(mount);
    out.push({ mount, pivot: gun.getObjectByName('Turret') ?? gun, barrels: gun.getObjectByName('Barrels'), pitch: [...KIT.pitch], rest: [...KIT.rest], gun: i });
  }
  return out;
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
  // its own turrets, turning: each told which of the kind's mounts it is (./capitalHardpoints.js), by nearness
  fitted.updateMatrixWorld(true);
  if (kind === 'destroyer') {
    await loadTurrets(model);
    fitted.updateMatrixWorld(true);
    const out = [];
    Object.keys(DESTROYER_HARDPOINTS).forEach((id, i) => {
      const mount = turretAt(model, id);
      const gun = gunOf(mount);
      if (gun) out.push({ mount, pivot: gun.yaw, barrels: gun.pitch, pitch: [...DESTROYER_TURRET.pitch], rest: [0, 0, -1], gun: i, house: true });
    });
    fitted.userData.turrets = out;
    return fitted;
  }
  const turrets = splitTurrets(model, kind);
  const guns = gunsOf(kind) ?? [];
  fitted.updateMatrixWorld(true);
  const at = new Vector3();
  // a kind whose model names no gun: the site's gun kit stood at its places, each turret turning as the model's own do
  if (!turrets.length && KIT_MOUNTS[kind]) {
    fitted.userData.turrets = await kitTurrets(fitted, kind);
    return fitted;
  }
  fitted.userData.turrets = turrets.map((t) => {
    t.mount.getWorldPosition(at);
    let best = -1, least = Infinity;
    guns.forEach((g, i) => {
      const d = Math.hypot(at.x - g[0], at.z - g[2]);
      if (d < least) least = d, best = i;
    });
    return { ...t, gun: best };
  });
  return fitted;
}
