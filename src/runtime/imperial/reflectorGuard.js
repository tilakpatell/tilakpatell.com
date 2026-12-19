// What a mirror floor costs, held to what is seen. Three's Reflector (the bridge's, the passage's and
// the hangar's decks) and the deck's own mirror aboard (components/universe/aboard/floorMirror.js)
// draw the whole room again, from under the floor, every time the floor is drawn. So a reflection
// is taken only when it can be seen and only when it would differ:
//   - never for a pass that draws the room in one material (its normals, its depth: scene.overrideMaterial),
//     whose floor reads no reflection;
//   - never with the eye under the floor's plane, nor with every ray of the eye's frustum looking up
//     from it (the floor is not in sight), nor with none of the floor's meshes in the frustum;
//   - with the eye where it was (within REFLECT's epsilons, the same lens), once in `idleEvery`
//     draws, so the crew, the lamps and the screens still move in it while the eye stands still,
//     and every draw while it moves.
// And a mirror's picture is held to REFLECT_SIZE: the floor's reflection is read blurred, through a
// scuffed or roughened finish, so a target the size of the screen at 4K was spent on nothing.
//
//   REFLECT: { posEps (m), quatEps (a quaternion's component), idleEvery (draws) }
//   REFLECT_SIZE: { bridge, corridor, hangar }   each room's mirror target at most, [w, h]
//   capSize(width, height, [maxW, maxH]) → [w, h]   that aspect, no larger than the cap, 16 at least (pure)
//   horizonSees(camera, floorY) → bool   the eye over the floor's plane and some ray of its frustum going down
//   inFrustum(meshes, camera) → bool     any mesh's world box in the camera's frustum
//   isReflectorVisible(meshes, camera, floorY) → bool   both (pure three maths)
//   poseOf(camera, out?) → pose; hasPoseChanged(prev, camera, { posEps, quatEps }) → bool
//   createPoseCache({ posEps, quatEps, idleEvery }) → { due(camera) → bool, reset() }
//   guardReflector(reflector, { floorY?, idleEvery?, size?, around? }) → { cache, unguard() }
//     wraps the reflector's onBeforeRender; size: [w, h] or (renderer, camera) → [w, h], the target held
//     to it; around(draw): what is hidden round the reflection's draw (the bridge's bow)

import * as T from 'three';

export const REFLECT = Object.freeze({ posEps: 1e-3, quatEps: 1e-5, idleEvery: 4 });
export const REFLECT_SIZE = Object.freeze({
  bridge: Object.freeze([640, 384]),
  corridor: Object.freeze([768, 448]),
  hangar: Object.freeze([768, 432]),
});

export function capSize(width, height, [maxW, maxH]) {
  const w = Math.max(1, width), h = Math.max(1, height);
  const s = Math.min(1, maxW / w, maxH / h);
  return [Math.max(16, Math.round(w * s)), Math.max(16, Math.round(h * s))];
}

const _eye = new T.Vector3();
const _ray = new T.Vector3();
const _pv = new T.Matrix4();
const _frustum = new T.Frustum();
const _box = new T.Box3();
const CORNERS = [[-1, -1], [1, -1], [-1, 1], [1, 1]];

// The rays of a frustum span its far plane's corners, and how far a ray falls is linear across that
// plane: one corner falling is enough, none falling and the floor below is out of sight.
export function horizonSees(camera, floorY = 0) {
  _eye.setFromMatrixPosition(camera.matrixWorld);
  if (!(_eye.y > floorY)) return false;
  for (const [x, y] of CORNERS) {
    _ray.set(x, y, 1).unproject(camera);
    if (_ray.y < _eye.y) return true;
  }
  return false;
}

export function inFrustum(meshes, camera) {
  _pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  _frustum.setFromProjectionMatrix(_pv);
  for (const mesh of meshes) {
    const geometry = mesh?.geometry;
    if (!geometry) continue;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    if (_frustum.intersectsBox(_box.copy(geometry.boundingBox).applyMatrix4(mesh.matrixWorld))) return true;
  }
  return false;
}

export const isReflectorVisible = (meshes, camera, floorY = 0) => horizonSees(camera, floorY) && inFrustum([meshes].flat(), camera);

const _p = new T.Vector3();
const _q = new T.Quaternion();
const _s = new T.Vector3();

export function poseOf(camera, out = { pos: new T.Vector3(), quat: new T.Quaternion(), proj: new Float64Array(16), camera: null }) {
  camera.matrixWorld.decompose(out.pos, out.quat, _s);
  out.proj.set(camera.projectionMatrix.elements);
  out.fov = camera.fov;
  out.aspect = camera.aspect;
  out.zoom = camera.zoom;
  out.camera = camera;
  return out;
}

export function hasPoseChanged(prev, camera, { posEps = REFLECT.posEps, quatEps = REFLECT.quatEps } = {}) {
  if (!prev?.camera || prev.camera !== camera) return true;
  camera.matrixWorld.decompose(_p, _q, _s);
  if (_p.distanceToSquared(prev.pos) > posEps * posEps) return true;
  // (q and −q are one turn: compared on the same side)
  const sign = _q.dot(prev.quat) < 0 ? -1 : 1;
  const { x, y, z, w } = prev.quat;
  if (Math.max(Math.abs(_q.x - sign * x), Math.abs(_q.y - sign * y), Math.abs(_q.z - sign * z), Math.abs(_q.w - sign * w)) > quatEps) return true;
  if (camera.fov !== prev.fov || camera.aspect !== prev.aspect || camera.zoom !== prev.zoom) return true;
  // (the lens as drawn: near, far and a tile's view offset with them)
  const e = camera.projectionMatrix.elements;
  for (let i = 0; i < 16; i++) if (e[i] !== prev.proj[i]) return true;
  return false;
}

export function createPoseCache({ posEps = REFLECT.posEps, quatEps = REFLECT.quatEps, idleEvery = REFLECT.idleEvery } = {}) {
  const prev = { pos: new T.Vector3(), quat: new T.Quaternion(), proj: new Float64Array(16), camera: null };
  let still = 0;
  return {
    due(camera) {
      if (hasPoseChanged(prev, camera, { posEps, quatEps })) {
        poseOf(camera, prev);
        still = 0;
        return true;
      }
      still += 1;
      return idleEvery > 0 && still % idleEvery === 0;
    },
    reset() {
      prev.camera = null;
      still = 0;
    },
  };
}

export function guardReflector(mesh, { floorY, idleEvery = REFLECT.idleEvery, size = null, around = null } = {}) {
  const inner = mesh.onBeforeRender;
  const cache = createPoseCache({ idleEvery });
  const target = mesh.getRenderTarget?.() ?? null;
  mesh.onBeforeRender = function guarded(renderer, scene, camera, ...rest) {
    if (scene?.overrideMaterial) return;
    if (!isReflectorVisible(mesh, camera, floorY ?? mesh.matrixWorld.elements[13])) return;
    if (size && target) {
      const [w, h] = typeof size === 'function' ? size(renderer, camera) : size;
      if (target.width !== w || target.height !== h) {
        target.setSize(w, h);
        cache.reset();
      }
    }
    if (mesh.forceUpdate) cache.reset();
    if (!cache.due(camera)) return;
    const draw = () => inner.call(this, renderer, scene, camera, ...rest);
    if (around) around(draw);
    else draw();
  };
  return {
    cache,
    unguard() {
      mesh.onBeforeRender = inner;
    },
  };
}
