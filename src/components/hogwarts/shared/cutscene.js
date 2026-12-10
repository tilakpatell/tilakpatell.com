// Hogwarts’ face for its entry cutscene (docs/superpowers/specs/2026-12-10-entry-cutscenes-design.md
// §8): where the film’s ship may fly and where each of its two endings must leave the camera, read
// from the world’s own files so the film and the world cannot drift apart. The first visit ends on
// the arrival’s first shot; a later one on the lawn, in the behind-view every world opens in. Pure.
//
//   ANCHORS_C, SPAWN: the arrival’s places and the lawn you open on (rules/anchors.js)
//   SAVE, migrate(old), landsInArrival(save): the world’s save, the save at its version (fields the
//     blank fills, as the world reads it), and whether a visit with it opens on the arrival
//   groundAt(x, z) → the land’s height there (the lake’s water is at 0)
//   stationAt() → [x, y, z]: Hogsmeade’s platform, up the lake’s arm
//   openingPose() → { at, look, fov }: the camera as a later visit’s first frame has it: the
//     walker’s eye on the lawn, seen from behind (rules/behind.js’s foot, as play/you.js draws it)
//   arrivalShot() → { at, look, fov }: the arrival’s first shot, `shotFor('station', 0)`, in the
//     station set’s own frame

import { BEHIND, behindOf } from '../rules/behind';
import { SAVE, landsInArrival, migrate } from '../rules/save';
import { WALK } from '../rules/walk';
import { ANCHORS_C, SPAWN } from '../rules/anchors';
import { placeById } from '../rules/places';
import { heightAt } from '../world/terrain';
import { shotFor } from '../world/arrival/shots';

export { ANCHORS_C, SAVE, SPAWN, landsInArrival, migrate };
export const groundAt = heightAt;

// the camera of module.js’s PerspectiveCamera(55, …)
const FOV = 55;

export function stationAt() {
  const [x, z] = placeById('station').at;
  return [x, heightAt(x, z), z];
}

export function openingPose() {
  const [x, z] = SPAWN.at;
  const eye = [x, heightAt(x, z) + WALK.eye, z];
  const f = [-Math.sin(SPAWN.yaw), 0, -Math.cos(SPAWN.yaw)];
  const v = behindOf(eye, f, [0, 1, 0], { floorAt: heightAt }, BEHIND.foot);
  return { at: v.pos, look: v.look, fov: FOV };
}

export const arrivalShot = () => shotFor('station', 0);
