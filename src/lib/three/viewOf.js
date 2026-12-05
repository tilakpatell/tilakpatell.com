// The camera's view in an object's own space, the shape lib/ai/population.js's
// `seen` takes: { at, dir (unit), tan (of half the vertical field of view, over
// the zoom), aspect, px (the view's height in pixels) }. A world whose things
// live inside a turned or moved group (the universe's map yaws under the
// camera) asks what the camera sees from inside that group. Null for a camera
// that isn't a perspective one, or with no pixels to count.
//
//   viewOf(camera, space, px, out?) → out | null (out written in place: once a frame, no garbage)

import * as THREE from 'three';

const at = new THREE.Vector3();
const dir = new THREE.Vector3();
const turn = new THREE.Quaternion();

export function viewOf(camera, space, px, out = { at: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 1 }, tan: 1, aspect: 1, px: 1 }) {
  if (!camera?.isPerspectiveCamera || !(px > 0)) return null;
  camera.getWorldPosition(at);
  camera.getWorldDirection(dir);
  if (space) {
    space.worldToLocal(at);
    dir.applyQuaternion(space.getWorldQuaternion(turn).invert());
  }
  out.at.x = at.x;
  out.at.y = at.y;
  out.at.z = at.z;
  out.dir.x = dir.x;
  out.dir.y = dir.y;
  out.dir.z = dir.z;
  out.tan = Math.tan((camera.fov * Math.PI) / 360) / (camera.zoom || 1);
  out.aspect = camera.aspect;
  out.px = px;
  return out;
}
