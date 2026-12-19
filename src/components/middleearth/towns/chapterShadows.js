// The sun's shadows in a dark chapter (Moria's gate, Mordor, Isengard, the
// Morgul vale, the Marshes): ./sunlight.js's texel-stable pass, one light over
// every zone that stands under the sky, without its sky bake (each chapter's
// own moods light it). High and Ultra only, never by touch.
//
//   chapterSunPass(stage) → whether the floor bakes must keep the sun's pass
//     (../towns/grounded.js's `sunPass`; asked before the first of them)
//   chapterShadows({ renderer, scene, stage, sun, zones, floor, movers, skip, grounds })
//     → createTownLight's handle: frame(ms) once the sun is placed, dispose()

import { budget } from '../../../lib/device';
import { createTownLight, townShadows } from './sunlight';

const coarse = () => typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches ?? false);

export const chapterSunPass = (stage) => Boolean(townShadows(budget(), { coarse: coarse() }) && stage.shadows);

export function chapterShadows({ renderer, scene, stage, sun, zones, floor = [], movers = [], skip = [], grounds = [] }) {
  // (every floor's blobs put away, and brought back, as one)
  const blobs = grounds.map((g) => g?.blobs?.mesh).filter(Boolean);
  const mesh = {
    set visible(v) {
      for (const b of blobs) b.visible = v;
    },
  };
  return createTownLight({ renderer, scene, camera: stage.camera, stage, sun, ground: { blobs: { mesh } }, outdoors: zones, floor, movers: movers.map((m) => m?.object ?? m), skip, fit: budget(), coarse: coarse() });
}
