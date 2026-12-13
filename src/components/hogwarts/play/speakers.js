import { Raycaster, Vector3 } from 'three';

const actors = new WeakMap();
let sequence = 0;

// Registration lasts exactly as long as the room, actor or occupied seat.
export function registerSpeaker(rt, group, person, offset) {
  if (!rt) return () => {};
  if (!actors.has(rt)) actors.set(rt, new Set());
  const actor = { group, person, offset, instance: ++sequence };
  const entries = actors.get(rt);
  entries.add(actor);
  return () => entries.delete(actor);
}

const point = new Vector3();
const delta = new Vector3();
const facing = new Vector3();
const ray = new Raycaster();
const hits = [];
const visibleIn = (group, root) => {
  for (let node = group; node; node = node.parent) {
    if (!node.visible) return false;
    if (node === root) return true;
  }
  return false;
};

// Check opaque room geometry along the actual sightline (a desk can be
// spoken across, a bookshelf cannot). Actors and their clothes aren't walls.
function clearView(root, camera, actor, distance) {
  if (!root) return true;
  ray.set(camera.position, delta.normalize());
  ray.near = 0.04;
  ray.far = Math.max(0, distance - 0.35);
  hits.length = 0;
  const visit = (node) => {
    if (!node.visible || (node === actor.group && node !== root) || node.isSkinnedMesh || hits.length) return;
    if (node.isMesh && !node.material?.transparent && node.material?.visible !== false) {
      node.raycast(ray, hits);
    }
    for (const child of node.children) visit(child);
  };
  visit(root);
  return hits.length === 0;
}

export function findSpeaker(rt, scene, camera, room, retained) {
  camera.getWorldDirection(facing);
  let best = null;
  let score = -Infinity;
  for (const actor of actors.get(rt) ?? []) {
    const person = typeof actor.person === 'function' ? actor.person() : actor.person;
    if (!person || !visibleIn(actor.group, scene)) continue;
    const token = `${actor.instance}:${person.id}`;
    if (retained && retained !== token) continue;
    actor.group.localToWorld(point.fromArray(actor.offset));
    delta.subVectors(point, camera.position);
    const distance = delta.length();
    if (distance < 0.04 || distance > 4.5) continue;
    const dot = delta.dot(facing) / distance;
    const rank = dot - 0.04 * distance;
    if (dot < 0.72 || rank <= score || !clearView(room, camera, actor, distance)) continue;
    best = { token, person };
    score = rank;
  }
  return best;
}
