// Relief with no map: a normal bent by a height field worked out in the
// shader (metres, over the surface), by Mikkelsen's surface gradient from
// the height's change across the pixel, in view space. For what the castle
// draws with no scan of its own (the timber's grain, the iron's hammering,
// the lead's dimpled sheets): their colours varied, but every face lit as
// one flat plane, so a door's oak read as paint.
//
//   bent(normal, height, k) → the view-space normal `normal` bent by `height` (a float node, metres) times k

import { dFdx, dFdy, faceDirection, positionView, vec2 } from 'three/tsl';

export function bent(normal, height, k = 1) {
  const dH = vec2(dFdx(height), dFdy(height)).mul(k);
  const sx = dFdx(positionView);
  const sy = dFdy(positionView);
  const r1 = sy.cross(normal);
  const r2 = normal.cross(sx);
  const det = sx.dot(r1).mul(faceDirection);
  const grad = det.sign().mul(dH.x.mul(r1).add(dH.y.mul(r2)));
  return det.abs().mul(normal).sub(grad).normalize();
}
