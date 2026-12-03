// Albuquerque from the driver's seat (V, lib/viewMode): where Walt's eyes
// are in the Aztek, and the blend that takes the camera there from the
// chase and back. Kept out of ./scene.js, which is at its size; it knows no
// three.js, only that a camera has a position and looks at a point.
//
// The car's own frame is the scene's: its nose down +z at yaw 0 (the way
// lib/viewMode's forwardOf looks), so its left, the driver's side, is +x
// turned by the yaw. The look is level with the car, nose up a dune and
// down the other side (`slope`), and a touch down at the road.
//
//   SEAT: where the eyes are, in the car's metres
//   seatPose(car, gy, slope) → { pos, look }: car { x, z, yaw }, gy the ground under it
//   createSeat() → { k (the blend, 0 the chase and 1 the seat),
//     place(camera, look, car, gy, slope, first, dt) → whether the Aztek is out of sight }:
//     `camera` already stands where the chase puts it, looking at `look`

import { easeView, eyesPose, hidden, mixPose } from '../../../lib/viewMode';

// (hand: left of the middle, 1.3 m off the road, just behind the windscreen)
export const SEAT = { left: 0.38, up: 1.3, ahead: 0.25, pitch: -0.05, reach: 14 };

export function seatPose(car, gy, slope = 0) {
  const sn = Math.sin(car.yaw);
  const cs = Math.cos(car.yaw);
  const head = [car.x + cs * SEAT.left + sn * SEAT.ahead, gy + SEAT.up, car.z - sn * SEAT.left + cs * SEAT.ahead];
  return eyesPose(head, car.yaw, slope + SEAT.pitch, { reach: SEAT.reach });
}

export function createSeat() {
  let k = 0;
  return {
    get k() {
      return k;
    },
    place(camera, look, car, gy, slope, first, dt) {
      k = easeView(k, Boolean(first), dt);
      if (k > 0) {
        const to = mixPose({ pos: camera.position.toArray(), look: look.toArray() }, seatPose(car, gy, slope), k);
        camera.position.fromArray(to.pos);
        camera.lookAt(to.look[0], to.look[1], to.look[2]);
      }
      return hidden(k);
    },
  };
}
