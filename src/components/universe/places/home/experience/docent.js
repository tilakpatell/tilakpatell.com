// The hall of roles’ docent: an astromech droid on its round (tour.js says
// where it goes and when it stops), its dome’s lamp on what it is showing.
// The model is the galaxy’s, by its address (a world’s code is never
// imported, only its models: docs/health/RULES.md); till it is in, and where
// it never comes, only its lamp is seen.
//
//   buildDocent(ctx) → update(t, dt, me) → the alcove it is showing you, or −1 (tour.js’s shownTo)
//   ctx the scene’s ({ M, keep, inRoom, load, solid, light })

import * as THREE from 'three';
import { WARM, ball, cone, lifted, stood } from './kit';
import { shownTo, startTour, stepTour, tourOf } from './tour';

const URL = '/models/galaxy/surface/r2d2.glb';
const TALL = 1.1;

export function buildDocent(ctx) {
  const stops = tourOf(ctx.M);
  const state = startTour(stops);
  const root = new THREE.Group();
  root.name = 'exp-docent';
  const body = new THREE.Group();
  root.add(body);
  ctx.load(URL)
    .then((gltf) => {
      const m = stood(gltf, { h: TALL });
      if (!m) return;
      for (const part of m.parts) (ctx.keep(part.geometry), ctx.keep(lifted(part.material, 0.4)));
      body.add(m.group);
    })
    .catch(() => null);
  // its eye, and the beam it shows a diorama with
  const eye = new THREE.Mesh(ctx.keep(ball(0.045, 12)), ctx.solid(WARM, 2.4));
  eye.position.set(0, TALL * 0.86, 0.2);
  body.add(eye);
  const beam = new THREE.Mesh(ctx.keep(cone(0.9, 0.03, 5.5, 20).rotateX(Math.PI / 2)), ctx.light(WARM, 0.05));
  beam.position.copy(eye.position);
  beam.rotation.x = -0.12;
  body.add(beam);
  ctx.inRoom('hall', root);
  let lean = 0;
  return (t, dt, me) => {
    const here = me && me.room === 'hall' ? me : null;
    stepTour(state, dt, stops, here);
    root.position.set(state.x, 0, state.z);
    root.rotation.y = state.yaw;
    // (it leans into its roll, and bobs a little as it stands)
    lean += ((state.moving ? 0.07 : 0) - lean) * Math.min(1, dt * 4);
    body.rotation.x = lean;
    body.position.y = state.moving ? 0 : Math.sin(t * 2.2) * 0.008;
    beam.visible = state.phase === 'wait';
    eye.scale.setScalar(state.phase === 'greet' ? 1.3 + Math.sin(t * 8) * 0.3 : 1);
    return shownTo(state, stops, here);
  };
}
