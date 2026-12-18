// Which way a generated body faces. A generator keeps the camera of the picture
// it was given, so a body made from a three-quarter view comes out turned. Its
// footprint's long axis says how much: an animal is longer than it is wide, a
// person in an A-pose is wider (arm to arm) than deep. (pure: tested)
//
//   mainAxisDeg(points)    the long axis of [[x, z], …], degrees from +X toward +Z, in (-90, 90]
//   yawFor(points, kind)   the turn about +Y, in degrees as three.js turns (+X toward −Z),
//                          that lays an animal's length along Z and a person's arms along X;
//                          the smallest such turn. Which end is the front stays for a person
//                          to check: a turn of 180 more is the other answer.

export function mainAxisDeg(points) {
  let mx = 0;
  let mz = 0;
  for (const [x, z] of points) {
    mx += x;
    mz += z;
  }
  mx /= points.length;
  mz /= points.length;
  let xx = 0;
  let zz = 0;
  let xz = 0;
  for (const [x, z] of points) {
    const dx = x - mx;
    const dz = z - mz;
    xx += dx * dx;
    zz += dz * dz;
    xz += dx * dz;
  }
  // the covariance's main eigenvector is at half the angle of (xx − zz, 2xz)
  let deg = (Math.atan2(2 * xz, xx - zz) / 2) * (180 / Math.PI);
  if (deg <= -90) deg += 180;
  return deg;
}

export function yawFor(points, kind) {
  const phi = mainAxisDeg(points);
  if (kind === 'creature') return phi >= 0 ? phi - 90 : phi + 90;
  return phi;
}
