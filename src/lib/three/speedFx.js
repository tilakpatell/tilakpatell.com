// How fast feels, drawn: what both maps a ship flies (the galaxy's systems
// and the universe map) ride with the camera at speed, from one look
// (lib/flight/speedFeel.js): the long lines of super speed
// (./speedStreaks.js's createWarpLines), one group the caller adds to its
// camera. The boost draws no streaks of its own (the owner, 2026-12-09:
// lines on the glass read as lines, not speed). The engines and dust show
// the boost, with an optional blur at the edges (rushFrom, below).
//
// createSpeedFx({ small }) → { group (the camera's child), lines,
//   heading (the way the ship is going, in the camera's space: a Vector3),
//   update(dt, look, { shown, velocity, space, camera }), busy, dispose() }
//   shown: false where the scene's own picture is over it (the map view,
//   a jump's tunnel): everything eases off as the look does, at once
//   velocity: optional direction of travel in the map’s space; straight ahead by default
// vanishAt([x, y, z], camera) → [u, v]: where a direction in the camera's
//   space meets the canvas (0…1, y up), never further than a quarter past an
//   edge (turned hard, the pour still comes from that side); the middle for
//   one not ahead of the camera
// rushFrom(post, k, { seat, ship, camera, heading, least }): the post's rush
//   (k, 0…1): still round `seat` (the pilot's view's middle: [x, y], 0…1 up
//   the canvas, or true for the canvas's own) at 0.8 of it, else round
//   `ship` (an Object3D) as `camera` draws it, and poured back toward where
//   `heading` (the camera's space) meets the canvas (vanishAt), or toward
//   that middle without one; none with neither, or at 0; `least`: never
//   under it (a scene's own rush, the change of seat's). Round a ship, the
//   disc it covers (shipDisc) is held still: its hull never smeared
// shipDisc(ship, camera) → the radius of the ship's bounding sphere on the canvas, a share of its height
// hazeFrom(post, plume, { camera, space, t, shown }): the post's heat haze
//   behind boosting engines (universe/rush.js) from the exhaust's `plume`
//   ({ from, to, radius, k } in `space`: universe/shipExhaust.js), laid on
//   the canvas as `camera` draws it; a flame running past the camera is cut
//   short of it; none unboosted, not `shown`, or with the stern behind the
//   eye (the pilot's seat)

import * as THREE from 'three';
import { createWarpLines } from './speedStreaks';

const NONE = { stretch: 0, speed: 0 };
// (how far past an edge the vanishing point may go, as a share of the canvas)
const REACH = 0.25;

export function createSpeedFx({ small = false } = {}) {
  const group = new THREE.Group();
  group.name = 'speed';
  const lines = createWarpLines({ small });
  const flight = new THREE.Vector3(0, 0, -1);
  group.add(lines.group);
  return {
    group,
    lines,
    heading: flight,
    update(dt, look, { shown = true, velocity = null, space = null, camera = null } = {}) {
      if (shown && (look.rush > 0.01 || look.lines.stretch > 0.001)) {
        if (!velocity || !space || !camera) flight.set(0, 0, -1);
        else if (velocity[0] || velocity[1] || velocity[2]) {
          // Both the map and the chase camera turn. Only directions pass
          // through these matrices, so a jump's large coordinates cancel.
          space.updateWorldMatrix(true, false);
          camera.updateWorldMatrix(true, false);
          flight.fromArray(velocity).transformDirection(space.matrixWorld).transformDirection(camera.matrixWorldInverse);
        }
      }
      lines.set(shown ? look.lines : NONE);
      lines.update(dt, flight);
    },
    get busy() {
      return lines.busy;
    },
    dispose() {
      lines.dispose();
      group.removeFromParent();
    },
  };
}

const clampTo = (v) => Math.max(-REACH, Math.min(1 + REACH, v));

export function vanishAt([x, y, z], camera) {
  // (nearly side on, a point ahead is anywhere: the middle, as behind)
  if (!(z < -1e-6)) return [0.5, 0.5];
  const p = camera.projectionMatrix.elements;
  return [clampTo(0.5 + (p[0] * x) / (-z * 2)), clampTo(0.5 + (p[5] * y) / (-z * 2))];
}

const sternAt = new THREE.Vector3();
const flameEnd = new THREE.Vector3();
// (how near in front of the camera the band may come, as a share of its near plane: past it, cut)
const NEAR = 2;
export function hazeFrom(post, plume, { camera, space, t = 0, shown = true } = {}) {
  if (!shown || !plume || !(plume.k > 0.01) || !camera || !space) return post.haze(0);
  const near = camera.near * NEAR;
  sternAt.copy(plume.from).applyMatrix4(space.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
  if (sternAt.z > -near) return post.haze(0);
  flameEnd.copy(plume.to).applyMatrix4(space.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
  if (flameEnd.z > -near) flameEnd.lerpVectors(sternAt, flameEnd, (sternAt.z + near) / (sternAt.z - flameEnd.z));
  const width = (plume.radius * space.matrixWorld.getMaxScaleOnAxis()) / (-sternAt.z * 2 * Math.tan((camera.fov * Math.PI) / 360));
  sternAt.applyMatrix4(camera.projectionMatrix);
  flameEnd.applyMatrix4(camera.projectionMatrix);
  post.haze(plume.k, [(sternAt.x + 1) / 2, (sternAt.y + 1) / 2], [(flameEnd.x + 1) / 2, (flameEnd.y + 1) / 2], width, t);
}

const shipAt = new THREE.Vector3();
const shipView = new THREE.Vector3();
const shipBox = new THREE.Box3();
const shipScale = new THREE.Vector3();
// a ship's bounding sphere, in its own units (its world scale divided out), measured again now and then
// (its own model mounted over its stand-in changes it)
const sizes = new WeakMap();
function radiusOf(ship) {
  let s = sizes.get(ship);
  if (!s || ++s.uses > 120) {
    shipBox.setFromObject(ship);
    const scale = ship.getWorldScale(shipScale).x || 1;
    s = { r: shipBox.isEmpty() ? 0 : shipBox.getSize(shipScale).length() / 2 / scale, uses: 0 };
    sizes.set(ship, s);
  }
  return s.r * (ship.getWorldScale(shipScale).x || 1);
}
// the ship's disc on the canvas: its radius as a share of the height (0 behind the camera or none)
export function shipDisc(ship, camera) {
  const r = radiusOf(ship);
  ship.getWorldPosition(shipView).applyMatrix4(camera.matrixWorldInverse);
  if (!(r > 0) || shipView.z >= -camera.near) return 0;
  return (r * camera.projectionMatrix.elements[5]) / (-shipView.z * 2);
}
export function rushFrom(post, k, { seat = null, ship = null, camera = null, heading = null, least = 0 } = {}) {
  let level = Math.max(k, least);
  let x;
  let y;
  if (!(level > 0.001)) level = 0;
  else if (seat) {
    level = Math.max(k * 0.8, least);
    [x, y] = seat === true ? [0.5, 0.5] : seat;
  } else if (ship && camera) {
    ship.getWorldPosition(shipAt).project(camera);
    [x, y] = [(shipAt.x + 1) / 2, (shipAt.y + 1) / 2];
  } else level = 0;
  if (!level) return post.rush(0);
  const [vx, vy] = heading && camera ? vanishAt([heading.x, heading.y, heading.z], camera) : [x, y];
  // (the ship's own disc held still: ./rush.js's uShip; none from the seat, where the ship is not seen)
  post.rush(level, x, y, vx, vy, !seat && ship && camera ? shipDisc(ship, camera) : 0);
}
