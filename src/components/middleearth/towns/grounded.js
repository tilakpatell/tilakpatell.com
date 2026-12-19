// A town of Middle-earth on baked floor light (lib/three/groundwork, after
// Bruno Simon's folio): the town's terrain shaded by the static world over
// it, soft and warm, a bounce off the ground on everything, a blob under
// everyone who walks, and no shadow pass.
//
// groundTown({ renderer, scene, terrain, outdoors, sun, height, people,
//   skip, tier, centre, radius, shade, matcap }) → groundWorld's handle
//
// `terrain` the floor (a mesh, or several: a city's streets with its land);
// `height(x, z)` the floor's height for the blobs (null: as baked);
// `people` [{ object, size }] or [object] (a figure 0.84 m across);
// `centre` [x, z] and `radius` the part of the town that's baked (the play
// space, with room for what shadows its edge; a null radius: the floor's own
// extent, at most 240 m a side); `clip` for one zone of a town shown a zone at
// a time (lib/three/groundwork); `sunFloor` how much of the sun the floor
// keeps where the mask has none (a wood: under the canopy the mask's sun is
// nought, and a floor lit by the sky's term alone goes black).
//
// Given its `stage`, `sky` and `hemi` too, a town is lit by its sun and sky
// (./sunlight.js): the sun's real shadows round the view on High and Ultra
// (the stage asked for them with townStage()), the blobs put away under
// them, and the town's own sky as its environment.
// `update(ms)` then fits the sun before the floor's frame.

import { budget } from '../../../lib/device';
import { groundWorld } from '../../../lib/three/groundworkNodes';
import { createTownLight, townShadows } from './sunlight';

export const FIGURE = 0.84; // a figure's blob, across (the circles it replaces were 0.42 in radius)

// (whether the pointer is a finger: no real shadows by touch)
const coarse = () => typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches ?? false);

// what a town asks its stage for: the sun's shadow pass where ./sunlight.js
// will draw it, and the lit ladder (its shadows shed before its sharpness:
// ../nodes/stage.js; no occlusion yet, the stage's header says why). A town
// under rain cloud or by night (`sun: false`: Bree, Weathertop) keeps the
// bake for its shadows, and takes the sky.
export function townStage({ sun = true } = {}) {
  return { shadows: sun && Boolean(townShadows(budget(), { coarse: coarse() })), lit: true };
}

export function groundTown({ renderer, scene, terrain, outdoors, sun, height, people = [], skip = [], tier = 'mid', centre = [0, 0], radius = 60, shade = 0x2e2620, sunFloor = 0, matcap = [], bounce = {}, clip = false, stage = null, sky = null, hemi = null, sunPass = false }) {
  const movers = people.filter(Boolean).map((p) => (p.object ? { size: [FIGURE, FIGURE], ...p } : { object: p, size: [FIGURE, FIGURE] }));
  const lit = Boolean(stage);
  const ground = groundWorld({
    renderer,
    scene,
    floor: [].concat(terrain),
    area: radius == null ? null : { x0: centre[0] - radius, z0: centre[1] - radius, w: radius * 2, d: radius * 2 },
    sun,
    casters: [outdoors],
    skip,
    movers,
    shade,
    sunFloor,
    bounce,
    height,
    tier,
    matcap,
    auto: true,
    clip,
    // (the sun's own pass kept, where the town draws it: ./sunlight.js stands the bake's sun down under it)
    // (or a chapter drawing its sun's shadows itself, one light over all its zones: ./chapterShadows.js)
    sunPass: sunPass || (lit && Boolean(stage.shadows)),
  });
  if (!lit) return ground;
  const light = createTownLight({ renderer, scene, camera: stage.camera, stage, sun, hemi, sky, ground, outdoors, floor: terrain, movers, skip, height, fit: budget(), coarse: coarse() });
  const update = ground.update;
  const dispose = ground.dispose;
  return Object.assign(ground, {
    light,
    update(ms) {
      light.frame(ms);
      return update();
    },
    dispose() {
      light.dispose();
      return dispose();
    },
  });
}
