// Each view is in map space, just like the chase. The track is the tangent
// to the glide, even on a vertical entry. Keep the eye on its starboard
// side across the cuts and frame by ship length in the narrower dimension.
import { Matrix4, Quaternion, Vector3 } from 'three';

export function entryView({ shot, lens, k }, { ship, up, forward, size, aspect, radius, altitude }) {
  const wide = shot === 'wide';
  const site = shot === 'site';
  // The push finishes at the ground flight's 62° chase lens. The wide
  // looks just down to the limb, the cloud pass up under the keel.
  const angle = 2 * Math.atan(12 / lens);
  const fov = site ? angle + (62 * Math.PI / 180 - angle) * k : angle;
  const tan = Math.tan(fov / 2);
  const half = (wide ? 1.62 - 0.27 * k : site ? 1.38 - 0.24 * k : 1.03 + 0.12 * k) * size / Math.min(1, aspect);
  const range = half / tan;
  const yaw = wide ? 1.52 - 0.42 * k : site ? 0.62 * (1 - k) : 1.02 - 0.58 * k;
  const limb = Math.sqrt(Math.max(0, 1 - (radius / (radius + altitude)) ** 2));
  const pitch = wide ? Math.min(0.8, limb + 0.015) : site ? 0.49 - 0.23 * k : Math.max(-0.31 + 0.2 * k, -0.6 * altitude / range);
  const side = new Vector3().crossVectors(forward, up).normalize();
  const eye = side.clone().multiplyScalar(Math.sin(yaw)).addScaledVector(forward, -Math.cos(yaw));
  eye.multiplyScalar(Math.sqrt(1 - pitch * pitch)).addScaledVector(up, pitch);
  const right = new Vector3().crossVectors(up, eye).normalize();
  // There is lead room ahead of the nose until the shot comes in behind it.
  const target = ship.clone().addScaledVector(right, half * 0.2 * Math.min(1, aspect) * (site ? 1 - k : 1));
  eye.multiplyScalar(range).add(ship);
  const quat = new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(eye, target, up));
  return { target, quat, dist: eye.distanceTo(target), fov: fov * 180 / Math.PI };
}
